import fs from 'node:fs/promises';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import {
  ERR,
  ROOT_MODE,
  LIBRARY_STATUS,
  STATUS_STAT_TIMEOUT_MS,
} from '../../shared/constants/index.js';
import { toRelKey, joinLibPath, isSameOrInside } from '../../shared/pathUtil.js';
import { AppError, invalidArg } from '../errors.js';

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

export function createLibraryService({ libraryRepo, volumeIdentity, appDir, log }) {
  const ev = new EventEmitter();
  // id -> { online: boolean, remapHint: string|null }
  const status = new Map();

  function resolveRoot(lib) {
    if (lib.root_mode === ROOT_MODE.APP_VOLUME) {
      return path.join(path.parse(appDir).root, lib.vol_rel_path.replace(/^[\\/]+/, ''));
    }
    return lib.root_path;
  }

  function isOnline(libraryId) {
    return status.get(libraryId)?.online === true;
  }

  function dto(lib) {
    const s = status.get(lib.id) || { online: false, remapHint: null };
    const c = libraryRepo.counts(lib.id);
    return {
      id: lib.id,
      name: lib.name,
      rootDisplay: resolveRoot(lib),
      rootMode: lib.root_mode,
      volumeLabel: lib.vol_label,
      status: s.online ? LIBRARY_STATUS.ONLINE : LIBRARY_STATUS.OFFLINE,
      remapHint: s.online ? null : s.remapHint,
      trackCount: c.tracks,
      albumCount: c.albums,
      lastScanAt: lib.last_scan_at,
      lastScanStatus: lib.last_scan_status,
      exclusions: libraryRepo.exclusions(lib.id),
    };
  }

  async function checkOne(lib) {
    const root = resolveRoot(lib);
    try {
      const st = await withTimeout(fs.stat(root), STATUS_STAT_TIMEOUT_MS);
      if (!st.isDirectory()) return false;
    } catch {
      return false;
    }
    // A different disk may now occupy the old drive letter (design §5.9).
    if (lib.vol_serial && lib.root_mode === ROOT_MODE.ABSOLUTE) {
      const vi = await volumeIdentity.getVolumeInfo(root);
      if (vi.serial && vi.serial !== lib.vol_serial) {
        return 'serial_mismatch';
      }
    }
    return true;
  }

  async function refreshStatus({ verify } = {}) {
    const libs = libraryRepo.list();
    let changed = false;
    for (const lib of libs) {
      let r = await checkOne(lib);
      if (r === 'serial_mismatch') r = verify ? (await verify(lib.id, resolveRoot(lib))).passed : false;
      const prev = status.get(lib.id);
      const online = r === true;
      if (!prev || prev.online !== online) changed = true;
      status.set(lib.id, { online, remapHint: online ? null : prev?.remapHint ?? null });
    }
    if (changed) ev.emit('statusChanged');
    return libs.map(dto);
  }

  // prev: existing library row; its volume identity is kept when the helper cannot read one.
  async function volumeFields(absPath, prev = null) {
    const vi = await volumeIdentity.getVolumeInfo(absPath);
    if (!vi.serial && prev?.vol_serial) {
      const volRel = volumeIdentity.toVolumeRelative(absPath, vi.root);
      return {
        root_mode: ROOT_MODE.ABSOLUTE, root_path: absPath, vol_rel_path: volRel, vol_serial: prev.vol_serial,
        vol_label: prev.vol_label, vol_fs: prev.vol_fs, vol_capacity: prev.vol_capacity,
        vol_rel_key: volumeIdentity.volRelKey(volRel),
      };
    }
    const app = await volumeIdentity.appVolume();
    const volRel = volumeIdentity.toVolumeRelative(absPath, vi.root);
    const sameAsApp = vi.serial && app.serial && vi.serial === app.serial;
    return {
      root_mode: sameAsApp ? ROOT_MODE.APP_VOLUME : ROOT_MODE.ABSOLUTE,
      root_path: sameAsApp ? null : absPath,
      vol_rel_path: volRel,
      vol_serial: vi.serial,
      vol_label: vi.label,
      vol_fs: vi.fs,
      vol_capacity: vi.capacity,
      vol_rel_key: volumeIdentity.volRelKey(volRel),
    };
  }

  async function addLibrary(absPath, name) {
    if (!absPath || !path.isAbsolute(absPath)) throw invalidArg('Path must be absolute');
    const norm = path.resolve(absPath);
    let st;
    try {
      st = await fs.stat(norm);
    } catch {
      throw new AppError(ERR.PATH_NOT_FOUND, `Folder not found: ${norm}`);
    }
    if (!st.isDirectory()) throw new AppError(ERR.PATH_NOT_FOUND, `Not a folder: ${norm}`);
    for (const lib of libraryRepo.list()) {
      const r = resolveRoot(lib);
      if (isSameOrInside(r, norm) || isSameOrInside(norm, r)) {
        throw new AppError(ERR.LIBRARY_OVERLAP, `This folder overlaps the library "${lib.name}" (${r}).`);
      }
    }
    const fields = await volumeFields(norm);
    const libName = name || path.basename(norm) || norm;
    const removed = fields.vol_serial ? libraryRepo.findRemovedByIdentity(fields.vol_serial, fields.vol_rel_key) : null;
    let id;
    let restored = false;
    if (removed) {
      libraryRepo.restore(removed.id, { ...fields, name: removed.name });
      id = removed.id;
      restored = true;
      log.info(`library restored id=${id} path=${norm}`);
    } else {
      id = Number(libraryRepo.insert({ ...fields, name: libName, created_at: Date.now() }));
      log.info(`library added id=${id} path=${norm}`);
    }
    status.set(id, { online: true, remapHint: null });
    ev.emit('statusChanged');
    return { library: dto(libraryRepo.get(id)), restored };
  }

  function removeLibrary(id) {
    libraryRepo.softRemove(id);
    status.delete(id);
    log.info(`library removed id=${id}`);
    ev.emit('statusChanged');
  }

  function setExclusions(id, relPaths) {
    const items = relPaths.map((p) => p.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')).filter(Boolean)
      .map((p) => ({ relPath: p, relKey: toRelKey(p) }));
    libraryRepo.setExclusions(id, items);
    return dto(libraryRepo.get(id));
  }

  async function listSubdirs(id, dirRel = '') {
    const lib = libraryRepo.get(id);
    if (!lib || !isOnline(id)) throw new AppError(ERR.LIBRARY_OFFLINE, 'Library is offline');
    const root = resolveRoot(lib);
    const abs = dirRel ? joinLibPath(root, dirRel) : root;
    if (!isSameOrInside(root, abs)) throw new AppError(ERR.INVALID_ARGUMENT, 'Path is outside the library');
    const ents = await fs.readdir(abs, { withFileTypes: true });
    return ents.filter((e) => e.isDirectory()).map((e) => (dirRel ? `${dirRel}/${e.name}` : e.name)).sort();
  }

  function resolveTrackPath(libraryId, relPath) {
    const lib = libraryRepo.get(libraryId);
    if (!lib || lib.removed_at) return null;
    const root = resolveRoot(lib);
    const abs = joinLibPath(root, relPath);
    return isSameOrInside(root, abs) ? abs : null;
  }

  return {
    on: (e, cb) => ev.on(e, cb),
    emitStatus: () => ev.emit('statusChanged'),
    list: () => libraryRepo.list().map(dto),
    dto,
    resolveRoot,
    resolveTrackPath,
    isOnline,
    status,
    setStatus(id, s) {
      status.set(id, { ...(status.get(id) || {}), ...s });
    },
    refreshStatus,
    addLibrary,
    removeLibrary,
    setExclusions,
    listSubdirs,
    volumeFields,
  };
}
