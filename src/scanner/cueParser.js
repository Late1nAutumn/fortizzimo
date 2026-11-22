import { CUE_FRAMES_PER_SECOND } from '../shared/constants/index.js';

// Parse "mm:ss:ff" into seconds.
export function parseCueTime(s) {
  const m = /^\s*(\d+):(\d{1,2}):(\d{1,2})\s*$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]) + Number(m[3]) / CUE_FRAMES_PER_SECOND;
}

// Split a CUE line into command + args, honoring double quotes (quotes optional).
function tokenize(line) {
  const out = [];
  let i = 0;
  while (i < line.length) {
    while (i < line.length && /\s/.test(line[i])) i++;
    if (i >= line.length) break;
    if (line[i] === '"') {
      const end = line.indexOf('"', i + 1);
      if (end < 0) {
        out.push(line.slice(i + 1));
        break;
      }
      out.push(line.slice(i + 1, end));
      i = end + 1;
    } else {
      let j = i;
      while (j < line.length && !/\s/.test(line[j])) j++;
      out.push(line.slice(i, j));
      i = j;
    }
  }
  return out;
}

// Text after the command keyword (used for TITLE/PERFORMER with unquoted spaces).
function restOf(line, keyword) {
  const idx = line.toUpperCase().indexOf(keyword);
  let rest = line.slice(idx + keyword.length).trim();
  if (rest.startsWith('"')) {
    const end = rest.lastIndexOf('"');
    rest = end > 0 ? rest.slice(1, end) : rest.slice(1);
  }
  return rest;
}

// Lenient CUE parser. Returns { sheet, errors }.
export function parseCue(text) {
  const sheet = { title: null, performer: null, genre: null, date: null, comment: null, discNumber: null, files: [] };
  const errors = [];
  let curFile = null;
  let curTrack = null;
  let skipTrack = false; // inside a non-AUDIO TRACK (mixed-mode CD data track)

  const finishTrack = () => {
    if (!curTrack) return;
    if (curTrack.index01Sec == null) {
      errors.push(`TRACK ${curTrack.number} has no INDEX 01`);
    } else if (curFile) {
      curFile.tracks.push(curTrack);
    }
    curTrack = null;
  };

  const lines = text.replace(/^﻿/, '').split(/\r\n|\r|\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const tokens = tokenize(line);
    const cmd = tokens[0].toUpperCase();
    if (skipTrack && cmd !== 'TRACK' && cmd !== 'FILE') continue;
    if (cmd === 'FILE') skipTrack = false;
    switch (cmd) {
      case 'REM': {
        const key = (tokens[1] || '').toUpperCase();
        const val = tokens.slice(2).join(' ');
        if (key === 'GENRE') sheet.genre = val;
        else if (key === 'DATE') sheet.date = val;
        else if (key === 'COMMENT') sheet.comment = val;
        else if (key === 'DISCNUMBER') sheet.discNumber = parseInt(val, 10) || null;
        break;
      }
      case 'TITLE':
        if (curTrack) curTrack.title = restOf(line, 'TITLE');
        else sheet.title = restOf(line, 'TITLE');
        break;
      case 'PERFORMER':
        if (curTrack) curTrack.performer = restOf(line, 'PERFORMER');
        else sheet.performer = restOf(line, 'PERFORMER');
        break;
      case 'FILE': {
        // "Gaps appended" EAC sheets: a TRACK opened in the previous FILE (INDEX 00 there)
        // gets its INDEX 01 in this FILE, so the open track moves to the new file.
        const carried = curTrack && curTrack.index01Sec == null ? curTrack : null;
        if (carried) curTrack = null;
        else finishTrack();
        // FILE "name with spaces.flac" WAVE  — type is the last token when unquoted
        let fileName;
        let fileType = null;
        const afterKw = line.slice(4).trim();
        if (afterKw.startsWith('"')) {
          const end = afterKw.indexOf('"', 1);
          fileName = afterKw.slice(1, end < 0 ? undefined : end);
          fileType = end < 0 ? null : afterKw.slice(end + 1).trim() || null;
        } else {
          const parts = afterKw.split(/\s+/);
          fileType = parts.length > 1 ? parts.pop() : null;
          fileName = parts.join(' ');
        }
        curFile = { fileName, fileType, tracks: [] };
        sheet.files.push(curFile);
        if (carried) {
          carried.index00Sec = null;
          curTrack = carried;
        }
        break;
      }
      case 'TRACK': {
        finishTrack();
        skipTrack = false;
        const number = parseInt(tokens[1], 10);
        const type = (tokens[2] || '').toUpperCase();
        if (!curFile) {
          errors.push(`TRACK ${tokens[1]} before any FILE`);
          break;
        }
        if (type && type !== 'AUDIO') {
          skipTrack = true;
          break;
        }
        curTrack = { number, title: null, performer: null, index00Sec: null, index01Sec: null };
        break;
      }
      case 'INDEX': {
        if (!curTrack) break;
        const n = parseInt(tokens[1], 10);
        const t = parseCueTime(tokens[2] || '');
        if (t == null) {
          errors.push(`Bad INDEX time "${tokens[2]}" in TRACK ${curTrack.number}`);
          break;
        }
        if (n === 0) curTrack.index00Sec = t;
        else if (n === 1) curTrack.index01Sec = t;
        break;
      }
      default:
        break;
    }
  }
  finishTrack();
  return { sheet, errors };
}

export function cueTrackCount(sheet) {
  return sheet.files.reduce((n, f) => n + f.tracks.length, 0);
}
