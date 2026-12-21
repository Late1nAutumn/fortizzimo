// Library Health check: read-only rules of docs/library-standard.md over scanned data.
// Pure function of plain rows, shared by the Health page (main process) and the CLI.
import {
  HEALTH_CODE as C,
  HEALTH_CODE_INFO,
  HEALTH_ACTION,
  HEALTH_SEVERITY,
  HEALTH_STANDARD_VERSION,
  HEALTH_MAX_LISTED,
  CUE_IMAGE_MIN_SEC,
  MOJIBAKE_MIN_LATIN1_CHARS,
  MOJIBAKE_MIN_LATIN1_RATIO,
  FRONT_SCAN_HINT_RE,
  NOT_FRONT_SCAN_RE,
  COVER_MIN_SIDE,
  COVER_NAME_RE,
  WMP_ART_RE,
  DISC_DIR_RE,
  DISC_WORD_SUFFIX_RE,
  TRACK_PREFIX_RE,
  ALBUM_DIR_MIN_FILES,
  ALBUM_DIR_TRACKNO_RATIO,
  VARIOUS_ARTISTS,
} from '../shared/constants/index.js';
import { baseOfRel, dirOfRel, stemOf } from '../shared/pathUtil.js';
import { normalizeText } from '../shared/textNormalize.js';
import { splitDiscSuffix } from '../scanner/albumGrouper.js';
import { unitRootOf, standardCovers, soleImage } from '../scanner/coverPicker.js';

const UTF8_ENCODINGS = new Set(['utf8', 'utf-8', 'ascii', 'utf16le', 'utf16be', 'utf-16le', 'utf-16be']);
// Invisible format / bidi controls (e.g. U+206E seen in WMA tags) and the replacement character.
const INVISIBLE_RE = /[​-‏‪-‮⁠-⁯﻿�]/;
const DISC_NUMBER_RE = /(\d{1,2})/;

function groupBy(list, keyOf) {
  const m = new Map();
  for (const x of list) {
    const k = keyOf(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
}

const listed = (names) =>
  names.length > HEALTH_MAX_LISTED ? [...names.slice(0, HEALTH_MAX_LISTED), `(+${names.length - HEALTH_MAX_LISTED} more)`] : names;

// Mis-decoded CJK: invisible controls / U+FFFD, or a dense run of Latin-1 supplement characters.
export function looksGarbled(s) {
  if (!s) return false;
  if (INVISIBLE_RE.test(s)) return true;
  let latin1 = 0;
  let letters = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp >= 0xa0 && cp <= 0xff) latin1++;
    if (/\p{L}/u.test(ch)) letters++;
  }
  return latin1 >= MOJIBAKE_MIN_LATIN1_CHARS && latin1 / Math.max(letters, 1) >= MOJIBAKE_MIN_LATIN1_RATIO;
}

export function hasDiscMarker(title) {
  return !!title && (!!splitDiscSuffix(title) || DISC_WORD_SUFFIX_RE.test(title));
}

/**
 * @param {object} data
 * @param {string} data.root            display root (absolute library path)
 * @param {{relPath:string, kind:string, tTitle?:string, tArtist?:string, tAlbum?:string, tDiscNo?:number,
 *          tTrackNo?:number, tYear?:number, tLegacy?:number, durationSec?:number}[]} data.files
 * @param {{albumId:number, relPath:string, subIndex:number, cueSheetId:number|null, title:string, artist:string,
 *          album:string, discNo:number|null, discSubtitle:string|null, trackNo:number|null, year:number|null}[]} data.tracks
 * @param {{id:number, title:string, albumArtist:string, isSingle:boolean, trackCount:number, discCount:number,
 *          coverId:number|null, coverWidth:number|null, coverHeight:number|null}[]} data.albums
 * @param {{relPath:string, encodingUsed:string|null}[]} data.cueFiles   external CUE files in use
 * @param {{relPath:string, message:string}[]} data.cueFileErrors        FILE references that failed
 * @returns {{standardVersion:number, root:string, checkedAt:string, summary:object, findings:object[]}}
 */
export function runHealthCheck(data) {
  const findings = [];
  const add = (code, f) => findings.push({ code, rule: HEALTH_CODE_INFO[code].rule, severity: HEALTH_SEVERITY, ...f });

  const audio = data.files.filter((f) => f.kind === 'audio');
  const images = data.files.filter((f) => f.kind === 'image');
  const fileByRel = new Map(audio.map((f) => [f.relPath, f]));
  const imagesByDir = groupBy(images, (f) => dirOfRel(f.relPath));
  const albumById = new Map(data.albums.map((a) => [a.id, a]));
  const tracksByAlbum = groupBy(data.tracks, (t) => t.albumId);
  const albumName = (a) => `${a.albumArtist} - ${a.title}`;
  // Singles and one-track albums (S-SGL-1): fine in a shared singles folder, no per-album tag checks.
  const isLone = (a) => a.isSingle || a.trackCount === 1;
  const unitOfTrack = (t) => unitRootOf(dirOfRel(t.relPath));
  const albumPath = (a) => {
    const units = [...new Set((tracksByAlbum.get(a.id) || []).map(unitOfTrack))];
    return units.length === 1 ? units[0] : units[0] ?? '';
  };

  // ---- directory structure (S-DIR-1/2)
  const unitAlbums = new Map(); // unit -> Set(albumId)
  for (const t of data.tracks) {
    const u = unitOfTrack(t);
    if (!unitAlbums.has(u)) unitAlbums.set(u, new Set());
    unitAlbums.get(u).add(t.albumId);
  }
  const sharedUnits = new Set();
  for (const [u, ids] of unitAlbums) {
    if (ids.size < 2) continue;
    sharedUnits.add(u);
    const list = [...ids].map((id) => albumById.get(id)).filter(Boolean);
    const multi = list.filter((a) => !isLone(a));
    // A folder of singles / one-track albums is fine (S-DIR-3); a multi-track album mixed with anything else is not.
    if (multi.length === 0) continue;
    add(C.DIR_MULTI_ALBUM, {
      path: u,
      message: `${multi.length} album(s) and ${list.length - multi.length} single track(s) share this folder.`,
      items: listed(list.map((a) => `${albumName(a)} (${a.trackCount} track${a.trackCount === 1 ? '' : 's'})`)),
      suggestion: { action: HEALTH_ACTION.SET_TAG, detail: 'Make ALBUM / ALBUMARTIST identical for tracks of one album, or move other tracks out.' },
    });
  }
  for (const a of data.albums) {
    if (a.isSingle) continue;
    const units = [...new Set((tracksByAlbum.get(a.id) || []).map(unitOfTrack))];
    if (units.length > 1) {
      add(C.ALBUM_SPLIT_DIRS, { path: units[0], album: albumName(a), message: `Tracks are in ${units.length} folders.`, items: listed(units) });
    }
  }

  // ---- discs (S-DISC-*)
  for (const a of data.albums) {
    if (a.isSingle) continue;
    const tracks = tracksByAlbum.get(a.id) || [];
    if (hasDiscMarker(a.title)) {
      add(C.DISC_IN_TITLE, {
        path: albumPath(a),
        album: albumName(a),
        message: 'Album title ends with a disc marker; such albums are not merged.',
        suggestion: { action: HEALTH_ACTION.SET_TAG, detail: 'Remove the disc marker from ALBUM and set DISCNUMBER.' },
      });
    }
    const seen = new Map();
    const dups = [];
    for (const t of tracks) {
      if (t.trackNo == null) continue;
      const k = `${t.discNo || 1}-${t.trackNo}`;
      if (seen.has(k)) dups.push(`Disc ${t.discNo || 1} track ${t.trackNo}`);
      seen.set(k, true);
    }
    if (dups.length) add(C.DISC_TRACK_DUP, { path: albumPath(a), album: albumName(a), message: 'Disc / track numbers repeat.', items: listed([...new Set(dups)]) });
    const mixed = [];
    for (const [disc, list] of groupBy(tracks, (t) => t.discNo || 1)) {
      const subs = new Set(list.map((t) => t.discSubtitle || ''));
      if (subs.size > 1 && [...subs].some(Boolean)) mixed.push(`Disc ${disc}: ${[...subs].map((s) => s || '(none)').join(' / ')}`);
    }
    if (mixed.length) add(C.DISC_SUBTITLE_MIXED, { path: albumPath(a), album: albumName(a), message: 'DISCSUBTITLE differs inside a disc.', items: mixed });
  }
  for (const [dir, list] of groupBy(audio, (f) => dirOfRel(f.relPath))) {
    const name = baseOfRel(dir);
    if (!dir || !DISC_DIR_RE.test(name)) continue;
    const m = DISC_NUMBER_RE.exec(name);
    const want = m ? Number(m[1]) : null;
    const bad = list.filter((f) => f.tDiscNo == null || (want != null && f.tDiscNo !== want));
    if (bad.length) {
      add(C.DISC_DIR_MISMATCH, {
        path: dir,
        message: `${bad.length} file(s) lack DISCNUMBER ${want ?? ''} or disagree with the folder name.`.replace('  ', ' '),
        items: listed(bad.map((f) => `${baseOfRel(f.relPath)}: ${f.tDiscNo ?? 'none'}`)),
        suggestion: { action: HEALTH_ACTION.SET_TAG, detail: `DISCNUMBER=${want}` },
      });
    }
  }

  // ---- tags (§4)
  const wholeFiles = data.tracks.filter((t) => t.subIndex === 0);
  for (const [dir, list] of groupBy(wholeFiles, (t) => dirOfRel(t.relPath))) {
    const files = list.map((t) => fileByRel.get(t.relPath)).filter(Boolean);
    const noAlbum = files.filter((f) => !f.tAlbum);
    const numbered = files.filter((f) => f.tTrackNo != null || TRACK_PREFIX_RE.test(stemOf(baseOfRel(f.relPath))));
    const albumLike = files.length >= ALBUM_DIR_MIN_FILES && numbered.length / files.length >= ALBUM_DIR_TRACKNO_RATIO;
    // An untagged album folder; a few untagged files among tagged ones show up as W-DIR-MULTI-ALBUM.
    if (noAlbum.length && albumLike && noAlbum.length * 2 >= files.length) {
      add(C.NO_ALBUM, {
        path: dir,
        message: `${noAlbum.length} numbered file(s) have no ALBUM and are treated as singles.`,
        items: listed(noAlbum.map((f) => baseOfRel(f.relPath))),
        suggestion: { action: HEALTH_ACTION.SET_TAG, detail: 'Set ALBUM (and ALBUMARTIST) on every track of the album.' },
      });
    }
    const noTitle = files.filter((f) => !f.tTitle);
    if (noTitle.length) add(C.NO_TITLE, { path: dir, message: `${noTitle.length} file(s) have no TITLE.`, items: listed(noTitle.map((f) => baseOfRel(f.relPath))) });
    const noArtist = files.filter((f) => !f.tArtist);
    if (noArtist.length) add(C.NO_ARTIST, { path: dir, message: `${noArtist.length} file(s) have no ARTIST.`, items: listed(noArtist.map((f) => baseOfRel(f.relPath))) });
    const legacy = files.filter((f) => f.tLegacy);
    if (legacy.length) {
      add(C.LEGACY_ENCODING, {
        path: dir,
        message: `${legacy.length} file(s) store non-ASCII text in a legacy (non-Unicode) tag.`,
        items: listed(legacy.map((f) => baseOfRel(f.relPath))),
        suggestion: { action: HEALTH_ACTION.SET_TAG, detail: 'Rewrite tags as ID3v2.4 UTF-8 / ID3v2.3 UTF-16.' },
      });
    }
  }
  for (const c of data.cueFiles) {
    if (c.encodingUsed && !UTF8_ENCODINGS.has(c.encodingUsed.toLowerCase())) {
      add(C.LEGACY_ENCODING, {
        path: c.relPath,
        message: `CUE is encoded as ${c.encodingUsed}.`,
        suggestion: { action: HEALTH_ACTION.MANUAL, detail: 'Save the CUE as UTF-8.' },
      });
    }
  }
  for (const a of data.albums) {
    const tracks = tracksByAlbum.get(a.id) || [];
    if (!isLone(a)) {
      const noNo = tracks.filter((t) => t.trackNo == null);
      if (noNo.length) add(C.NO_TRACKNO, { path: albumPath(a), album: albumName(a), message: `${noNo.length} track(s) have no TRACKNUMBER.`, items: listed(noNo.map((t) => baseOfRel(t.relPath))) });
      const raw = new Set(tracks.map((t) => (t.subIndex === 0 ? fileByRel.get(t.relPath)?.tAlbum : t.album) || '').map((s) => s.trim()));
      // DATE may differ (compilations carry each source's year); only ALBUM spelling counts (S-TAG-1).
      if (raw.size > 1) {
        add(C.ALBUM_FIELD_MIXED, { path: albumPath(a), album: albumName(a), message: 'ALBUM is written in different ways.', items: listed([...raw]) });
      }
    }
    const garbled = tracks.filter((t) => [t.title, t.artist, t.album].some(looksGarbled));
    if (garbled.length || looksGarbled(a.albumArtist === VARIOUS_ARTISTS ? '' : a.albumArtist)) {
      add(C.MOJIBAKE, {
        path: isLone(a) ? tracks[0]?.relPath ?? '' : albumPath(a),
        album: albumName(a),
        message: 'Text looks garbled (wrong encoding or invisible characters).',
        items: listed(garbled.map((t) => `${baseOfRel(t.relPath)}: ${[t.title, t.artist, t.album].map((v) => v || '-').join(' / ')}`)),
        suggestion: { action: HEALTH_ACTION.MANUAL, detail: 'Re-read the tags with the right code page and save them as Unicode.' },
      });
    }
  }

  // ---- covers (§6)
  for (const a of data.albums) {
    const tracks = tracksByAlbum.get(a.id) || [];
    const unit = albumPath(a);
    if (a.coverId == null) {
      // Singles and one-track albums in a shared folder only take embedded / same-name covers (S-COV-7).
      const perTrack = a.isSingle || (a.trackCount === 1 && sharedUnits.has(unit));
      add(C.NO_COVER, {
        path: perTrack ? tracks[0]?.relPath ?? unit : unit,
        album: albumName(a),
        message: perTrack ? 'No embedded or same-name cover for this track.' : 'Album without a cover.',
      });
    } else if (a.coverWidth && a.coverHeight && Math.min(a.coverWidth, a.coverHeight) < COVER_MIN_SIDE) {
      add(C.COVER_SMALL, { path: unit, album: albumName(a), message: `Cover is ${a.coverWidth}x${a.coverHeight}.` });
    }
    if (a.isSingle || sharedUnits.has(unit)) continue;
    const rootImages = imagesByDir.get(unit) || [];
    if (standardCovers(rootImages).length) continue;
    const prefix = unit ? unit + '/' : '';
    const cands = images
      .filter((im) => (unit === '' || im.relPath.startsWith(prefix)) && !WMP_ART_RE.test(baseOfRel(im.relPath)))
      .map((im) => im.relPath.slice(prefix.length))
      .filter((rel) => {
        // Disc folders of this album and other subfolders; not other albums' folders deeper down.
        const d = dirOfRel(rel);
        return d === '' || !unitAlbums.has(prefix + d) || DISC_DIR_RE.test(baseOfRel(d));
      });
    if (!cands.length) continue;
    // S-COV-8 fallback in use (unless an embedded picture comes first): only suggest the rename.
    const sole = soleImage(rootImages)[0];
    if (sole) {
      const name = baseOfRel(sole.relPath);
      add(C.COVER_NAME, {
        path: unit,
        album: albumName(a),
        message: `The only image (${name}) is used as the cover when there is no embedded picture.`,
        suggestion: { action: HEALTH_ACTION.RENAME, from: name, to: `cover.${name.split('.').pop().toLowerCase()}` },
      });
      continue;
    }
    const named = cands.find((rel) => COVER_NAME_RE.test(baseOfRel(rel)));
    const front = named || cands.find((rel) => FRONT_SCAN_HINT_RE.test(stemOf(baseOfRel(rel))) && !NOT_FRONT_SCAN_RE.test(stemOf(baseOfRel(rel))));
    add(C.COVER_NAME, {
      path: unit,
      album: albumName(a),
      message: 'No cover.jpg / folder.jpg / front.jpg in the album folder.',
      candidates: listed(cands),
      suggestion: front
        ? { action: HEALTH_ACTION.COPY, from: front, to: `cover.${front.split('.').pop().toLowerCase()}` }
        : { action: HEALTH_ACTION.MANUAL, detail: 'Pick the front cover and save it as cover.jpg.' },
    });
  }
  for (const [dir, list] of imagesByDir) {
    const wmp = list.filter((im) => WMP_ART_RE.test(baseOfRel(im.relPath)));
    if (!wmp.length) continue;
    const folderJpg = list.find((im) => baseOfRel(im.relPath).toLowerCase() === 'folder.jpg');
    add(C.COVER_WMP, {
      path: dir,
      message: 'Windows Media Player downloaded art; its Folder.jpg is ignored.',
      items: listed([...wmp, ...(folderJpg ? [folderJpg] : [])].map((im) => baseOfRel(im.relPath))),
      suggestion: { action: HEALTH_ACTION.DELETE, detail: 'Move AlbumArt*.jpg, Folder.jpg and desktop.ini (hidden) to the Recycle Bin.' },
    });
  }

  // ---- CUE (§8)
  for (const e of data.cueFileErrors) add(C.CUE_MISSING_FILE, { path: e.relPath, message: e.message });
  // Only what looks like a whole-disc image: the folder's only audio file, titled like the album or untitled.
  // Long single tracks (drama CDs, DJ mixes, ambient BGM) have their own TITLE.
  const audioPerDir = new Map();
  for (const f of audio) audioPerDir.set(dirOfRel(f.relPath), (audioPerDir.get(dirOfRel(f.relPath)) || 0) + 1);
  for (const t of wholeFiles) {
    if (t.cueSheetId != null) continue;
    const f = fileByRel.get(t.relPath);
    if (!f || audioPerDir.get(dirOfRel(t.relPath)) !== 1) continue;
    const imageLike = !f.tTitle || (f.tAlbum && normalizeText(f.tTitle) === normalizeText(f.tAlbum));
    if (imageLike && f.durationSec >= CUE_IMAGE_MIN_SEC) {
      add(C.CUE_ORPHAN_AUDIO, { path: t.relPath, message: `${Math.round(f.durationSec / 60)} min audio file without a CUE sheet.` });
    }
  }

  // ---- video files (S-GEN-5): skipped by the scanner, reported per folder
  for (const [dir, list] of groupBy(data.videoFiles || [], dirOfRel)) {
    add(C.VIDEO_FILE, {
      path: dir,
      message: `${list.length} video file(s) ignored by the scanner.`,
      items: listed(list.map(baseOfRel)),
      suggestion: { action: HEALTH_ACTION.MANUAL, detail: 'Move the videos out of the music library.' },
    });
  }

  findings.sort((x, y) => (x.code < y.code ? -1 : x.code > y.code ? 1 : x.path.localeCompare(y.path)));
  const summary = {};
  for (const f of findings) summary[f.code] = (summary[f.code] || 0) + 1;
  return { standardVersion: HEALTH_STANDARD_VERSION, root: data.root, checkedAt: new Date().toISOString(), summary, findings };
}

// Human-readable report (Health page export, CLI --format md).
export function healthReportMarkdown(report) {
  const lines = [`# Library Health`, '', `- Root: ${report.root}`, `- Checked: ${report.checkedAt}`, `- Standard: docs/library-standard.md v${report.standardVersion}`, ''];
  if (!report.findings.length) lines.push('No problems found.');
  for (const [code, list] of groupBy(report.findings, (f) => f.code)) {
    const info = HEALTH_CODE_INFO[code];
    lines.push(`## ${code} ${info.title} (${info.rule}) - ${list.length}`, '');
    for (const f of list) {
      lines.push(`- \`${f.path || '.'}\`${f.album ? ` - ${f.album}` : ''}: ${f.message}`);
      for (const it of f.items || []) lines.push(`  - ${it}`);
      if (f.candidates) lines.push(`  - Candidates: ${f.candidates.join(', ')}`);
      if (f.suggestion) {
        const s = f.suggestion;
        lines.push(`  - Fix (${s.action}): ${s.from ? `${s.from} -> ${s.to}` : s.detail}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}
