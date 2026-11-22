import fs from 'node:fs/promises';
import path from 'node:path';
import {
  ERR,
  ROOT_MODE,
  REMAP_HINT,
  REMAP_SAMPLE_SIZE,
  REMAP_VERIFY_RATIO,
  REMAP_VERIFY_CONCURRENCY,
  REMAP_ACCESS_TIMEOUT_MS,
  SETTING,
} from '../../shared/constants/index.js';
import { joinLibPath } from '../../shared/pathUtil.js';
import { AppError } from '../errors.js';

function exists(p) {
  return Promise.race([
    fs.access(p).then(() => true, () => false),
    new Promise((r) => setTimeout(() => r(false), REMAP_ACCESS_TIMEOUT_MS)),
  ]);
}

export function createRemapService({ libraryRepo, libraryService, volumeIdentity, settings, log, fsExists = exists }) {
  async function verify(libraryId, newRoot, { sampleSize = REMAP_SAMPLE_SIZE } = {}) {
    const samples = libraryRepo.sampleFiles(libraryId, sampleSize);
    if (!samples.length) return { sampled: 0, found: 0, ratio: 1, passed: true };
    let found = 0;
    let i = 0;
    await Promise.all(
      Array.from({ length: REMAP_VERIFY_CONCURRENCY }, async () => {
        while (i < samples.length) {
          const rel = samples[i++];
          if (await fsExists(joinLibPath(newRoot, rel))) found++;
        }
      }),
    );
    const ratio = found / samples.length;
    return { sampled: samples.length, found, ratio, passed: ratio >= REMAP_VERIFY_RATIO };
  }

  // FR-9/10: only the root fields change; every stored reference is relative.
  async function remap(libraryId, newRoot, { force = false } = {}) {
    const lib = libraryRepo.get(libraryId);
    if (!lib) throw new AppError(ERR.INVALID_ARGUMENT, 'Unknown library');
    const root = path.resolve(newRoot);
    let st = null;
    try {
      st = await fs.stat(root);
    } catch {
      // handled below
    }
    if (!st || !st.isDirectory()) throw new AppError(ERR.PATH_NOT_FOUND, `Folder not found: ${root}`);
    const v = await verify(libraryId, root);
    if (!v.passed && !force) return { ok: false, verify: v };
    const fields = await libraryService.volumeFields(root, lib);
    libraryRepo.updateRoot(libraryId, fields);
    libraryService.setStatus(libraryId, { online: true, remapHint: null });
    log.info(`library ${libraryId} remapped -> ${root} (mode=${fields.root_mode})`);
    libraryService.emitStatus();
    return { ok: true, verify: v };
  }

  // FR-87/88: re-attach offline libraries whose volume reappeared under another letter.
  async function autoRemapOffline() {
    if (settings.get(SETTING.AUTO_REMAP, true) === false) return [];
    const offline = libraryRepo
      .list()
      .filter((l) => !libraryService.isOnline(l.id) && l.root_mode === ROOT_MODE.ABSOLUTE && l.vol_serial);
    if (!offline.length) return [];
    let volumes;
    try {
      volumes = await volumeIdentity.listVolumes();
    } catch {
      offline.forEach((l) => libraryService.setStatus(l.id, { remapHint: REMAP_HINT.HELPER_UNAVAILABLE }));
      return [];
    }
    const results = [];
    for (const lib of offline) {
      const cands = volumes.filter((v) => v.serial === lib.vol_serial && v.capacity === lib.vol_capacity);
      if (cands.length !== 1) {
        libraryService.setStatus(lib.id, { remapHint: cands.length ? REMAP_HINT.MULTIPLE_MATCHES : REMAP_HINT.NO_MATCH });
        continue;
      }
      const newRoot = path.join(cands[0].root, lib.vol_rel_path.replace(/^[\\/]+/, ''));
      if (!(await fsExists(newRoot))) {
        libraryService.setStatus(lib.id, { remapHint: REMAP_HINT.PATH_MISSING });
        continue;
      }
      const v = await verify(lib.id, newRoot);
      if (!v.passed) {
        libraryService.setStatus(lib.id, { remapHint: REMAP_HINT.VERIFY_FAILED });
        continue;
      }
      const oldRoot = libraryService.resolveRoot(lib);
      // Same place (e.g. a slow drive missed the startup check): just mark it online, no notice.
      if (path.resolve(oldRoot).toLowerCase() === path.resolve(newRoot).toLowerCase()) {
        libraryService.setStatus(lib.id, { online: true, remapHint: null });
        libraryService.emitStatus();
        continue;
      }
      await remap(lib.id, newRoot, { force: true });
      results.push({ libraryId: lib.id, name: lib.name, from: oldRoot, to: newRoot });
    }
    if (results.length === 0) libraryService.emitStatus();
    return results;
  }

  return { verify, remap, autoRemapOffline };
}
