import fs from 'node:fs/promises';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import {
  FILE_KIND,
  SCAN_MODE,
  SCAN_PHASE,
  SCAN_STATUS,
  SCAN_ERROR_STAGE,
  SEVERITY,
  SCAN_IO_CONCURRENCY,
  SCAN_PROGRESS_THROTTLE_MS,
  SCAN_RUNS_KEPT,
  COVER_SRC_KIND,
  COVER_SUBDIR_RE,
} from '../shared/constants/index.js';
import { dirOfRel, toRelKey, joinLibPath } from '../shared/pathUtil.js';
import { escapeLike } from '../shared/textNormalize.js';
import { setDataDir, assertInsideDataDir } from '../main/fsGuard.js';
import { walk } from './walker.js';
import { readTags } from './tagReader.js';
import { detect, decodeWith } from './encodingDetect.js';
import { buildTracks } from './trackBuilder.js';
import { coverCandidates } from './coverPicker.js';
import { makeThumbs, hashBuffer, imageSize } from './thumbnailer.js';
import { createDbWriter, collectOrphanCovers } from './dbWriter.js';

async function mapLimit(items, limit, fn) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
}

function emptyFileRow(libraryId, w, now) {
  return {
    library_id: libraryId,
    rel_path: w.relPath,
    rel_key: toRelKey(w.relPath),
    dir_key: toRelKey(dirOfRel(w.relPath)),
    kind: w.kind,
    ext: w.ext,
    size: w.size,
    mtime_ms: w.mtimeMs,
    parse_status: 'ok',
    t_title: null, t_artist: null, t_album: null, t_album_artist: null, t_track_no: null, t_track_total: null,
    t_disc_no: null, t_disc_total: null, t_year: null, t_genre: null, t_compilation: null,
    duration_sec: null, codec: null, container: null, sample_rate: null, bit_depth: null, channels: null, bitrate: null,
    has_embedded_cover: null, embedded_cue: null, cue_text: null, cue_enc_detected: null, cue_enc_used: null,
    error_message: null, scanned_at: now,
  };
}

/**
 * Run a scan over the given libraries. Usable from the utilityProcess and directly from tests/CLI.
 * @param {object} o
 * @param {import('better-sqlite3').Database} o.db
 * @param {string} o.dataDir
 * @param {string|null} o.mpvConsolePath
 * @param {{id:number, root:string}[]} o.libraries
 * @param {string} o.mode SCAN_MODE
 * @param {string[]|null} o.onlyDirs dir keys to force-reparse (single-dir rescans)
 * @param {(p:object)=>void} o.onProgress
 * @param {(level:string, msg:string)=>void} o.onLog
 * @param {()=>boolean} o.isCancelled
 */
export async function runScan(o) {
  const { db, dataDir, libraries, mode, onlyDirs = null } = o;
  const onProgress = o.onProgress || (() => {});
  const onLog = o.onLog || (() => {});
  const isCancelled = o.isCancelled || (() => false);
  const writer = createDbWriter(db);
  setDataDir(dataDir);
  const summary = [];

  for (const lib of libraries) {
    const t0 = Date.now();
    const timings = {};
    const mark = (phase, since) => {
      timings[phase] = Date.now() - since;
    };
    const runId = db
      .prepare('INSERT INTO scan_runs (library_id, mode, started_at, status) VALUES (?,?,?,?)')
      .run(lib.id, mode, t0, SCAN_STATUS.RUNNING).lastInsertRowid;
    const errors = [];
    const addError = (relPath, stage, message, severity = SEVERITY.ERROR) => errors.push({ relPath, stage, message, severity });

    let lastEmit = 0;
    const progress = (phase, done, total, currentDir, force = false) => {
      const now = Date.now();
      if (!force && now - lastEmit < SCAN_PROGRESS_THROTTLE_MS) return;
      lastEmit = now;
      onProgress({ runId, libraryId: lib.id, phase, done, total, currentDir });
    };

    // ---- walk
    let ts = Date.now();
    const excludes = new Set(
      db.prepare('SELECT rel_key FROM library_exclusions WHERE library_id = ?').all(lib.id).map((r) => r.rel_key),
    );
    const walked = [];
    const failedDirs = [];
    let walkComplete = true;
    for await (const w of walk(lib.root, excludes, (e) => {
      failedDirs.push(toRelKey(e.relPath));
      addError(e.relPath, SCAN_ERROR_STAGE.WALK, e.message);
    }, isCancelled)) {
      walked.push(w);
      progress(SCAN_PHASE.WALK, walked.length, 0, dirOfRel(w.relPath));
    }
    if (isCancelled()) walkComplete = false;
    mark('walk', ts);

    // ---- diff
    ts = Date.now();
    const existing = new Map(
      db.prepare('SELECT id, rel_key, size, mtime_ms, kind, parse_status FROM files WHERE library_id = ?').all(lib.id).map((r) => [r.rel_key, r]),
    );
    const forceDirs = new Set(onlyDirs || []);
    const toParse = [];
    const walkedKeys = new Set();
    for (const w of walked) {
      const key = toRelKey(w.relPath);
      walkedKeys.add(key);
      const ex = existing.get(key);
      const dirKey = toRelKey(dirOfRel(w.relPath));
      // Files that failed to read last time are retried (transient USB I/O errors).
      const changed = !ex || ex.size !== w.size || ex.mtime_ms !== w.mtimeMs || ex.kind !== w.kind || ex.parse_status === 'error';
      const forced = (mode === SCAN_MODE.FULL && w.kind !== FILE_KIND.IMAGE) || (forceDirs.has(dirKey) && w.kind === FILE_KIND.CUE);
      if (changed || forced) toParse.push(w);
    }
    const removedIds = [];
    if (walkComplete) {
      for (const [key, ex] of existing) {
        if (walkedKeys.has(key)) continue;
        if (failedDirs.some((d) => key === d || key.startsWith(d + '/') || d === '.')) continue;
        removedIds.push(ex.id);
      }
    }
    mark('diff', ts);
    progress(SCAN_PHASE.DIFF, toParse.length, toParse.length, '', true);

    // ---- parse (grouped by directory for locality, one transaction per directory)
    ts = Date.now();
    const overrides = new Map(
      db.prepare('SELECT cue_rel_key, encoding FROM cue_encoding_overrides WHERE library_id = ?').all(lib.id).map((r) => [r.cue_rel_key, r.encoding]),
    );
    const byDir = new Map();
    for (const w of toParse) {
      const d = dirOfRel(w.relPath);
      if (!byDir.has(d)) byDir.set(d, []);
      byDir.get(d).push(w);
    }
    let parsed = 0;
    const now = Date.now();
    for (const [dirRel, list] of [...byDir.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      if (isCancelled()) break;
      const rows = [];
      await mapLimit(list, SCAN_IO_CONCURRENCY, async (w) => {
        const row = emptyFileRow(lib.id, w, now);
        const abs = joinLibPath(lib.root, w.relPath);
        try {
          if (w.kind === FILE_KIND.AUDIO) {
            const r = await readTags(abs, w.ext, { mpvConsolePath: o.mpvConsolePath });
            Object.assign(row, {
              t_title: r.tags.title, t_artist: r.tags.artist, t_album: r.tags.album, t_album_artist: r.tags.albumArtist,
              t_track_no: r.tags.trackNo, t_track_total: r.tags.trackTotal, t_disc_no: r.tags.discNo,
              t_disc_total: r.tags.discTotal, t_year: r.tags.year, t_genre: r.tags.genre, t_compilation: r.tags.compilation,
              duration_sec: r.durationSec, codec: r.codec, container: r.container, sample_rate: r.sampleRate,
              bit_depth: r.bitDepth, channels: r.channels, bitrate: r.bitrate,
              has_embedded_cover: r.hasEmbeddedCover == null ? null : r.hasEmbeddedCover ? 1 : 0,
              embedded_cue: r.embeddedCue,
            });
          } else if (w.kind === FILE_KIND.CUE) {
            const buf = await fs.readFile(abs);
            const det = detect(buf);
            const ov = overrides.get(row.rel_key);
            row.cue_enc_detected = det.encoding;
            row.cue_enc_used = ov || det.encoding;
            row.cue_text = ov ? decodeWith(buf, ov) : det.text;
          }
        } catch (e) {
          row.parse_status = 'error';
          row.error_message = String(e.message || e);
          addError(w.relPath, SCAN_ERROR_STAGE.TAGS, row.error_message);
        }
        rows.push(row);
        parsed++;
        progress(SCAN_PHASE.PARSE, parsed, toParse.length, dirRel);
      });
      writer.commitDir(rows);
    }
    const cancelled = isCancelled();
    mark('parse', ts);

    // ---- remove
    ts = Date.now();
    if (!cancelled && removedIds.length) writer.removeFiles(removedIds);
    progress(SCAN_PHASE.REMOVE, removedIds.length, removedIds.length, '', true);
    mark('remove', ts);

    // ---- build tracks + group (always, so albums/search match committed data)
    ts = Date.now();
    progress(SCAN_PHASE.GROUP, 0, 1, '', true);
    const audioRows = db
      .prepare(
        `SELECT id, rel_path, rel_key, dir_key, duration_sec, embedded_cue, t_title, t_artist, t_album, t_album_artist,
                t_track_no, t_disc_no, t_year, t_genre
         FROM files WHERE library_id = ? AND kind = 'audio' AND parse_status = 'ok'`,
      )
      .all(lib.id)
      .map((r) => ({
        id: r.id, relPath: r.rel_path, relKey: r.rel_key, dirKey: r.dir_key, durationSec: r.duration_sec,
        embeddedCue: r.embedded_cue,
        tags: {
          title: r.t_title, artist: r.t_artist, album: r.t_album, albumArtist: r.t_album_artist,
          trackNo: r.t_track_no, discNo: r.t_disc_no, year: r.t_year, genre: r.t_genre,
        },
      }));
    const cueRows = db
      .prepare(`SELECT id, rel_path, rel_key, dir_key, cue_text, cue_enc_detected, cue_enc_used FROM files WHERE library_id = ? AND kind = 'cue'`)
      .all(lib.id)
      .map((r) => ({
        id: r.id, relPath: r.rel_path, relKey: r.rel_key, dirKey: r.dir_key, text: r.cue_text,
        encodingDetected: r.cue_enc_detected, encodingUsed: r.cue_enc_used,
      }));
    const built = buildTracks(audioRows, cueRows, { rootName: path.basename(lib.root) });
    for (const e of built.errors) addError(e.relPath, e.stage, e.message, e.severity);
    writer.writeTracks(lib.id, built);
    writer.regroup(lib.id, Date.now());
    // Albums whose directory changed (e.g. a cover.jpg was added) re-run cover selection.
    const dirtyDirs = new Set(toParse.map((w) => toRelKey(dirOfRel(w.relPath))));
    if (!cancelled) {
      const removedSet = new Set(removedIds);
      for (const ex of existing.values()) if (removedSet.has(ex.id)) dirtyDirs.add(dirOfRel(ex.rel_key));
    }
    // A cover image may live in a parent of a disc folder or in a scans/artwork subfolder.
    for (const d of [...dirtyDirs]) {
      const base = d.slice(d.lastIndexOf('/') + 1);
      if (COVER_SUBDIR_RE.test(base)) dirtyDirs.add(dirOfRel(d));
    }
    const resetCover = db.prepare(
      `UPDATE albums SET cover_checked = 0 WHERE library_id = ?
        AND (primary_dir_key = ? OR (? <> '' AND primary_dir_key LIKE ? ESCAPE '\\'))`,
    );
    db.transaction(() => dirtyDirs.forEach((d) => resetCover.run(lib.id, d, d, escapeLike(d) + '/%')))();
    mark('group', ts);
    progress(SCAN_PHASE.GROUP, 1, 1, '', true);

    // ---- covers
    ts = Date.now();
    if (!cancelled) await coverPhase({ db, dataDir, lib, addError, progress, isCancelled, onLog });
    mark('covers', ts);

    // ---- search
    ts = Date.now();
    progress(SCAN_PHASE.SEARCH, 0, 1, '', true);
    writer.rebuildSearch(lib.id);
    mark('search', ts);

    // ---- finish
    const status = cancelled ? SCAN_STATUS.CANCELLED : SCAN_STATUS.DONE;
    const insErr = db.prepare(
      'INSERT INTO scan_errors (scan_run_id, library_id, rel_path, stage, severity, message) VALUES (?,?,?,?,?,?)',
    );
    db.transaction(() => {
      for (const e of errors) insErr.run(runId, lib.id, e.relPath, e.stage, e.severity, e.message);
      db.prepare(
        `UPDATE scan_runs SET finished_at=?, status=?, files_seen=?, files_parsed=?, files_removed=?, error_count=? WHERE id=?`,
      ).run(Date.now(), status, walked.length, parsed, cancelled ? 0 : removedIds.length,
        errors.filter((e) => e.severity === SEVERITY.ERROR).length, runId);
      db.prepare('UPDATE libraries SET last_scan_at=?, last_scan_status=? WHERE id=?').run(Date.now(), status, lib.id);
      const old = db
        .prepare('SELECT id FROM scan_runs WHERE library_id = ? ORDER BY id DESC LIMIT -1 OFFSET ?')
        .all(lib.id, SCAN_RUNS_KEPT);
      for (const r of old) db.prepare('DELETE FROM scan_runs WHERE id = ?').run(r.id);
    })();
    const added = toParse.filter((w) => !existing.has(toRelKey(w.relPath))).length;
    const s = {
      runId, libraryId: lib.id, status, added, modified: toParse.length - added,
      removed: cancelled ? 0 : removedIds.length, errorCount: errors.filter((e) => e.severity === SEVERITY.ERROR).length,
      filesSeen: walked.length, timings, totalMs: Date.now() - t0,
    };
    onLog('info', `scan library=${lib.id} ${JSON.stringify(s)}`);
    summary.push(s);
    if (cancelled) break;
  }
  return summary;
}

async function coverPhase({ db, dataDir, lib, addError, progress, isCancelled, onLog }) {
  const albums = db
    .prepare(
      `SELECT a.id, a.primary_dir_key,
        (SELECT f.rel_path FROM tracks t JOIN files f ON f.id = t.file_id WHERE t.album_id = a.id ORDER BY t.sort_key LIMIT 1) AS first_rel
       FROM albums a WHERE a.library_id = ? AND a.cover_checked = 0`,
    )
    .all(lib.id);
  if (!albums.length) {
    removeOrphans(db, dataDir, onLog);
    return;
  }
  const images = db.prepare(`SELECT rel_path, dir_key FROM files WHERE library_id = ? AND kind = 'image'`).all(lib.id);
  const imgByDir = new Map();
  for (const im of images) {
    if (!imgByDir.has(im.dir_key)) imgByDir.set(im.dir_key, []);
    imgByDir.get(im.dir_key).push({ relPath: im.rel_path });
  }
  const childDirs = new Map();
  for (const d of new Set(db.prepare('SELECT DISTINCT dir_key FROM files WHERE library_id = ?').all(lib.id).map((r) => r.dir_key))) {
    const parent = dirOfRel(d);
    if (d === '') continue;
    if (!childDirs.has(parent)) childDirs.set(parent, []);
    childDirs.get(parent).push(d);
  }
  const dirRelOf = new Map(
    db.prepare('SELECT dir_key, rel_path FROM files WHERE library_id = ? GROUP BY dir_key').all(lib.id).map((r) => [r.dir_key, dirOfRel(r.rel_path)]),
  );
  const findCover = db.prepare('SELECT id FROM covers WHERE hash = ?');
  const insCover = db.prepare(
    `INSERT INTO covers (hash, thumb320_rel, thumb512_rel, src_kind, src_library_id, src_rel_path, width, height, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
  );
  const setCover = db.prepare('UPDATE albums SET cover_id = ?, cover_checked = 1 WHERE id = ?');
  const imgCache = new Map();

  let done = 0;
  for (const a of albums) {
    if (isCancelled()) break;
    done++;
    progress(SCAN_PHASE.COVERS, done, albums.length, '');
    const primaryRel = dirRelOf.get(a.primary_dir_key) ?? a.primary_dir_key;
    const cands = coverCandidates(
      { primaryDirRel: primaryRel, firstTrackRelPath: a.first_rel },
      (dk) => imgByDir.get(dk) || [],
      (dk) => (childDirs.get(dk) || []).map((c) => dirRelOf.get(c) ?? c),
    );
    let coverId = null;
    // Pre-pick the largest loose image so DIR_IMAGE candidates collapse into one.
    let bestLoose = null;
    for (const c of cands) {
      if (coverId) break;
      try {
        let buf = null;
        let srcRel = c.relPath;
        if (c.kind === COVER_SRC_KIND.FOLDER) {
          buf = await fs.readFile(joinLibPath(lib.root, c.relPath));
        } else if (c.kind === COVER_SRC_KIND.EMBEDDED) {
          const mm = await parseFile(joinLibPath(lib.root, c.relPath), { skipCovers: false, duration: false });
          const pics = mm.common.picture || [];
          const pic = pics.find((p) => /front/i.test(p.type || '')) || pics[0];
          if (pic) buf = Buffer.from(pic.data);
        } else if (c.kind === COVER_SRC_KIND.DIR_IMAGE) {
          if (!bestLoose) {
            const loose = cands.filter((x) => x.kind === COVER_SRC_KIND.DIR_IMAGE);
            let bestArea = -1;
            for (const l of loose) {
              const sz = await imageSize(joinLibPath(lib.root, l.relPath)).catch(() => null);
              if (sz && sz.width * sz.height > bestArea) {
                bestArea = sz.width * sz.height;
                bestLoose = l;
              }
            }
            if (!bestLoose) break;
          }
          if (c !== bestLoose) continue;
          buf = await fs.readFile(joinLibPath(lib.root, c.relPath));
          srcRel = c.relPath;
        }
        if (!buf) continue;
        const hash = hashBuffer(buf);
        if (imgCache.has(hash)) {
          coverId = imgCache.get(hash);
          break;
        }
        const ex = findCover.get(hash);
        if (ex) {
          coverId = ex.id;
        } else {
          const t = await makeThumbs(buf, dataDir, hash);
          coverId = insCover.run(hash, t.thumbs[320], t.thumbs[512], c.kind, lib.id, srcRel, t.width, t.height, Date.now()).lastInsertRowid;
        }
        imgCache.set(hash, coverId);
      } catch (e) {
        addError(c.relPath, SCAN_ERROR_STAGE.COVER, String(e.message || e));
      }
    }
    setCover.run(coverId, a.id);
  }
  removeOrphans(db, dataDir, onLog);
}

function removeOrphans(db, dataDir, onLog) {
  const rels = collectOrphanCovers(db);
  for (const rel of rels) {
    assertInsideDataDir(path.join(dataDir, ...rel.split('/')));
    fs.rm(path.join(dataDir, ...rel.split('/')), { force: true }).catch((e) => onLog('warn', `remove thumb: ${e.message}`));
  }
}
