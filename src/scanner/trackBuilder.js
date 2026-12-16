import {
  SCAN_ERROR_STAGE,
  SEVERITY,
  CUE_STATUS,
  DISC_DIR_RE,
  SORT_DISC_PAD,
  SORT_TRACK_PAD,
  SORT_SUB_PAD,
  SORT_NO_TRACK_NO,
} from '../shared/constants/index.js';
import { naturalKey } from '../shared/naturalSort.js';
import { baseOfRel, dirOfRel } from '../shared/pathUtil.js';
import { parseCue, cueTrackCount } from './cueParser.js';
import { resolveFileRef, chooseCue } from './cueResolver.js';
import { mojibakeScore } from './encodingDetect.js';
import { inferFallback, applyCompilationRule, unitKeyFor, groupKey } from './albumGrouper.js';

const DISC_NUMBER_RE = /(\d{1,2})/;

function yearOf(s) {
  if (s == null) return null;
  const m = /(\d{4})/.exec(String(s));
  return m ? Number(m[1]) : null;
}

export function makeSortKey(discNo, trackNo, fileName, subIndex) {
  return (
    String(discNo || 1).padStart(SORT_DISC_PAD, '0') +
    String(trackNo ?? SORT_NO_TRACK_NO).padStart(SORT_TRACK_PAD, '0') +
    naturalKey(fileName) +
    String(subIndex).padStart(SORT_SUB_PAD, '0')
  );
}

// Disc number from a disc folder name (CD2, Disc 3...) when tags lack it (FR-38).
export function discFromDirName(name) {
  if (!name || !DISC_DIR_RE.test(name)) return null;
  const m = DISC_NUMBER_RE.exec(name);
  return m ? Number(m[1]) : null;
}

function buildDirContexts(audioFiles, cueFiles, rootName) {
  const dirs = new Map();
  const ensure = (dirKey, dirRel) => {
    if (!dirs.has(dirKey)) {
      // The library root is named after the root folder (used when R1 makes it an album dir).
      const name = dirRel ? baseOfRel(dirRel) : rootName || '';
      const parentRel = dirRel ? dirOfRel(dirRel) : null;
      dirs.set(dirKey, {
        dirKey,
        name,
        isRoot: dirRel === '',
        parentName: parentRel ? baseOfRel(parentRel) : null,
        parentIsRoot: parentRel === '',
        hasCue: false,
        audio: [],
      });
    }
    return dirs.get(dirKey);
  };
  for (const a of audioFiles) {
    ensure(a.dirKey, dirOfRel(a.relPath)).audio.push({ fileName: baseOfRel(a.relPath), trackNo: a.tags.trackNo });
  }
  for (const c of cueFiles) ensure(c.dirKey, dirOfRel(c.relPath)).hasCue = true;
  return dirs;
}

function buildLookup(audioFiles) {
  const byKey = new Map();
  const byDir = new Map();
  for (const a of audioFiles) {
    byKey.set(a.relKey, a);
    const d = dirOfRel(a.relPath).normalize('NFC').toLowerCase();
    if (!byDir.has(d)) byDir.set(d, []);
    byDir.get(d).push(a);
  }
  return {
    byKey,
    audioInDir: (dirRel) => byDir.get(String(dirRel).normalize('NFC').toLowerCase()) || [],
  };
}

function cueTracksFor(sheet, section, audio, cueSheetKey) {
  const out = [];
  const tags = audio.tags;
  const n = section.tracks.length;
  for (let i = 0; i < n; i++) {
    const t = section.tracks[i];
    const start = t.index01Sec;
    const end = i + 1 < n ? section.tracks[i + 1].index01Sec : null;
    const fileDur = audio.durationSec;
    const duration = end != null ? end - start : fileDur != null ? Math.max(0, fileDur - start) : null;
    out.push({
      fileId: audio.id,
      relKey: audio.relKey,
      relPath: audio.relPath,
      fileName: baseOfRel(audio.relPath),
      dirKey: audio.dirKey,
      subIndex: t.number,
      cueSheetKey,
      startSec: start,
      endSec: end,
      title: t.title || null,
      artist: t.performer || sheet.performer || tags.artist || null,
      album: sheet.title || tags.album || null,
      albumArtist: sheet.performer || tags.albumArtist || null,
      discNo: sheet.discNumber || tags.discNo || null,
      discSubtitle: tags.discSubtitle || null,
      trackNo: t.number,
      year: yearOf(sheet.date) || tags.year || null,
      genre: sheet.genre || tags.genre || null,
      durationSec: duration,
      isSingle: false,
    });
  }
  return out;
}

/**
 * Build all tracks of one library from cached file rows (design §5.3/§5.4).
 * audioFiles: [{id, relPath, relKey, dirKey, durationSec, tags:{...}, embeddedCue}]
 * cueFiles:   [{id, relPath, relKey, dirKey, text, encodingUsed, encodingDetected}]
 * Returns { tracks, cueSheets, errors }.
 */
export function buildTracks(audioFiles, cueFiles, { rootName = '' } = {}) {
  const errors = [];
  const lookup = buildLookup(audioFiles);
  const dirs = buildDirContexts(audioFiles, cueFiles, rootName);

  // 1) Parse and resolve every external CUE.
  const candidates = [];
  for (const c of cueFiles) {
    if (c.text == null) continue;
    const { sheet, errors: perr } = parseCue(c.text);
    for (const e of perr) errors.push({ relPath: c.relPath, stage: SCAN_ERROR_STAGE.CUE_PARSE, severity: SEVERITY.ERROR, message: e });
    const cueDir = dirOfRel(c.relPath);
    const sections = [];
    let allResolved = sheet.files.length > 0;
    for (const f of sheet.files) {
      if (f.tracks.length === 0) continue;
      const last = f.tracks[f.tracks.length - 1].index01Sec;
      const audio = resolveFileRef(cueDir, f.fileName, lookup, last);
      if (!audio) {
        allResolved = false;
        errors.push({
          relPath: c.relPath,
          stage: SCAN_ERROR_STAGE.CUE_FILE_REF,
          severity: SEVERITY.ERROR,
          message: `FILE "${f.fileName}" not found`,
        });
        continue;
      }
      sections.push({ section: f, audio });
    }
    if (sections.length === 0) continue;
    const allText = [sheet.title, sheet.performer, ...sheet.files.flatMap((f) => f.tracks.flatMap((t) => [t.title, t.performer]))]
      .filter(Boolean)
      .join(' ');
    candidates.push({
      cue: c,
      cueRelPath: c.relPath,
      sheet,
      sections,
      mojibake: mojibakeScore(allText),
      allFilesResolved: allResolved,
      trackCount: cueTrackCount(sheet),
    });
  }

  // 2) Resolve conflicts: one CUE per referenced audio file (FR-29).
  const byAudio = new Map();
  for (const cand of candidates) {
    for (const s of cand.sections) {
      if (!byAudio.has(s.audio.relKey)) byAudio.set(s.audio.relKey, []);
      byAudio.get(s.audio.relKey).push(cand);
    }
  }
  const rejected = new Set();
  for (const list of byAudio.values()) {
    const live = list.filter((c) => !rejected.has(c));
    if (live.length < 2) continue;
    const { chosen, rejected: losers } = chooseCue(live);
    for (const l of losers) {
      rejected.add(l);
      errors.push({
        relPath: l.cueRelPath,
        stage: SCAN_ERROR_STAGE.CUE_DUPLICATE,
        severity: SEVERITY.INFO,
        message: `Ignored: "${chosen.cueRelPath}" is used for the same audio file`,
      });
    }
  }

  // 3) Build virtual tracks.
  const tracks = [];
  const cueSheets = [];
  const consumed = new Set();
  for (const cand of candidates) {
    const status = rejected.has(cand) ? CUE_STATUS.REJECTED_DUPLICATE : CUE_STATUS.ACTIVE;
    const key = 'ext:' + cand.cue.relKey;
    cueSheets.push({
      key,
      cueFileId: cand.cue.id,
      hostFileId: null,
      dirKey: cand.cue.dirKey,
      refDirKeys: [...new Set(cand.sections.map((s) => s.audio.dirKey))],
      encodingDetected: cand.cue.encodingDetected,
      encodingUsed: cand.cue.encodingUsed,
      mojibake: cand.mojibake,
      status,
      rejectReason: status === CUE_STATUS.ACTIVE ? null : 'duplicate',
      sheet: cand.sheet,
    });
    if (status !== CUE_STATUS.ACTIVE) continue;
    for (const s of cand.sections) {
      if (consumed.has(s.audio.relKey)) continue;
      consumed.add(s.audio.relKey);
      tracks.push(...cueTracksFor(cand.sheet, s.section, s.audio, key));
    }
  }

  // 4) Remaining audio files: embedded CUE or whole-file track.
  for (const a of audioFiles) {
    if (consumed.has(a.relKey)) continue;
    if (a.embeddedCue) {
      const { sheet } = parseCue(a.embeddedCue);
      const section = { fileName: baseOfRel(a.relPath), tracks: sheet.files.flatMap((f) => f.tracks) };
      if (section.tracks.length > 1) {
        const key = 'emb:' + a.relKey;
        cueSheets.push({
          key,
          cueFileId: null,
          hostFileId: a.id,
          dirKey: a.dirKey,
          refDirKeys: [a.dirKey],
          encodingDetected: null,
          encodingUsed: null,
          mojibake: 0,
          status: CUE_STATUS.ACTIVE,
          rejectReason: null,
          sheet,
        });
        dirs.get(a.dirKey).hasCue = true;
        tracks.push(...cueTracksFor(sheet, section, a, key));
        continue;
      }
    }
    const t = a.tags;
    tracks.push({
      fileId: a.id,
      relKey: a.relKey,
      relPath: a.relPath,
      fileName: baseOfRel(a.relPath),
      dirKey: a.dirKey,
      subIndex: 0,
      cueSheetKey: null,
      startSec: 0,
      endSec: null,
      title: t.title || null,
      artist: t.artist || null,
      album: t.album || null,
      albumArtist: t.albumArtist || null,
      discNo: t.discNo || null,
      discSubtitle: t.discSubtitle || null,
      trackNo: t.trackNo ?? null,
      year: t.year || null,
      genre: t.genre || null,
      durationSec: a.durationSec,
      isSingle: false,
    });
  }

  // 5) Fallbacks (title/artist only), compilation rule, keys.
  for (const t of tracks) {
    // CUE tracks without TITLE must not inherit the image file name (e.g. "CDImage").
    if (!t.title && t.subIndex > 0) t.title = `Track ${String(t.trackNo ?? t.subIndex).padStart(2, '0')}`;
    inferFallback(t);
    if (!t.discNo) t.discNo = discFromDirName(dirs.get(t.dirKey)?.name);
    if (!t.title) t.title = `Track ${String(t.trackNo ?? t.subIndex).padStart(2, '0')}`;
  }
  const units = new Map();
  for (const t of tracks) {
    const k = unitKeyFor(t.dirKey, dirs.get(t.dirKey)?.name);
    if (!units.has(k)) units.set(k, []);
    units.get(k).push(t);
  }
  for (const list of units.values()) applyCompilationRule(list);
  for (const t of tracks) {
    t.groupKey = groupKey(t);
    t.sortKey = makeSortKey(t.discNo, t.trackNo, t.fileName, t.subIndex);
  }
  return { tracks, cueSheets, errors };
}
