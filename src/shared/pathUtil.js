import path from 'node:path';
import { LONG_PATH_THRESHOLD } from './constants/index.js';

// Relative paths are stored with '/' separators, NFC-normalized, original case.
export function toRelPath(root, absPath) {
  const rel = path.relative(root, absPath);
  return rel.split(path.sep).join('/').normalize('NFC');
}

export function toRelKey(relPath) {
  return String(relPath).normalize('NFC').toLowerCase();
}

export function dirOfRel(relPath) {
  const i = relPath.lastIndexOf('/');
  return i < 0 ? '' : relPath.slice(0, i);
}

export function baseOfRel(relPath) {
  const i = relPath.lastIndexOf('/');
  return i < 0 ? relPath : relPath.slice(i + 1);
}

export function extOf(name) {
  const i = name.lastIndexOf('.');
  return i <= 0 ? '' : name.slice(i + 1).toLowerCase();
}

export function stemOf(name) {
  const i = name.lastIndexOf('.');
  return i <= 0 ? name : name.slice(0, i);
}

export function joinLibPath(root, relPath) {
  return path.join(root, ...relPath.split('/'));
}

export function longPathPrefix(absPath) {
  if (absPath.length < LONG_PATH_THRESHOLD || absPath.startsWith('\\\\?\\')) return absPath;
  if (absPath.startsWith('\\\\')) return '\\\\?\\UNC\\' + absPath.slice(2);
  return '\\\\?\\' + absPath;
}

// Is `child` equal to or inside `parent` (case-insensitive, Windows semantics)?
export function isSameOrInside(parent, child) {
  const p = path.resolve(parent).toLowerCase().replace(/[\\/]+$/, '');
  const c = path.resolve(child).toLowerCase().replace(/[\\/]+$/, '');
  return c === p || c.startsWith(p + path.sep);
}
