import fs from 'node:fs/promises';
import path from 'node:path';
import { AUDIO_EXTENSIONS, IMAGE_EXTENSIONS, CUE_EXTENSION, FILE_KIND } from '../shared/constants/index.js';
import { extOf, toRelKey } from '../shared/pathUtil.js';

const AUDIO_SET = new Set(AUDIO_EXTENSIONS);
const IMAGE_SET = new Set(IMAGE_EXTENSIONS);
const SKIP_DIR_NAMES = new Set(['$recycle.bin', 'system volume information']);

export function classifyExt(ext) {
  if (AUDIO_SET.has(ext)) return FILE_KIND.AUDIO;
  if (ext === CUE_EXTENSION) return FILE_KIND.CUE;
  if (IMAGE_SET.has(ext)) return FILE_KIND.IMAGE;
  return null;
}

/**
 * Iterative DFS over a library root. Yields supported files only (FR-14/15).
 * @param {string} root absolute root
 * @param {Set<string>} excludes rel_keys of excluded directories
 * @param {(err: {relPath:string, message:string}) => void} onError
 * @param {() => boolean} isCancelled
 */
export async function* walk(root, excludes, onError, isCancelled = () => false) {
  const stack = [''];
  while (stack.length) {
    if (isCancelled()) return;
    const dirRel = stack.pop();
    const abs = dirRel ? path.join(root, ...dirRel.split('/')) : root;
    let entries;
    try {
      entries = await fs.readdir(abs, { withFileTypes: true });
    } catch (e) {
      onError({ relPath: dirRel || '.', message: e.message });
      continue;
    }
    const subdirs = [];
    for (const ent of entries) {
      const name = ent.name.normalize('NFC');
      const rel = dirRel ? dirRel + '/' + name : name;
      if (ent.isSymbolicLink()) continue;
      if (ent.isDirectory()) {
        if (SKIP_DIR_NAMES.has(name.toLowerCase())) continue;
        if (excludes.has(toRelKey(rel))) continue;
        subdirs.push(rel);
        continue;
      }
      if (!ent.isFile()) continue;
      const ext = extOf(name);
      const kind = classifyExt(ext);
      if (!kind) continue;
      try {
        const st = await fs.stat(path.join(abs, ent.name));
        yield { relPath: rel, kind, ext, size: st.size, mtimeMs: Math.floor(st.mtimeMs) };
      } catch (e) {
        onError({ relPath: rel, message: e.message });
      }
    }
    subdirs.sort().reverse();
    stack.push(...subdirs);
  }
}
