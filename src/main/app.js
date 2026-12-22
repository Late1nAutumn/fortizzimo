import path from 'node:path';
import fs from 'node:fs';
import { app, clipboard, dialog, shell } from 'electron';
import {
  APP_NAME,
  LOG_SCOPE,
  SCAN_MODE,
  TOAST_LEVEL,
  SETTING,
  ERR,
  REPEAT_MODE,
  VOLUME_MIN,
  VOLUME_MAX,
  QUIT_SCAN_WAIT_MS,
  RESET_RELAUNCH_DELAY_MS,
  CUE_PREVIEW_BYTES,
  USER_SELECTABLE_ENCODINGS,
  THEME,
  DEFAULT_THEME,
  DEFAULT_ALBUM_LAYOUT,
  ALBUM_LAYOUT,
  CJK_FONT,
  DEFAULT_CJK_FONT,
  DEFAULT_CLOSE_TO_TRAY,
  COVER_SRC_KIND,
  UNCATEGORIZED,
  CATEGORY_NAME_MAX,
  HEALTH_EXPORT_FORMAT,
} from '../shared/constants/index.js';
import { CH, EV } from '../shared/channels.js';
import { toRelKey } from '../shared/pathUtil.js';
import { initLogger, getLogger, logsDir } from './log/logger.js';
import { setDataDir, assertInsideDataDir } from './fsGuard.js';
import { resolveVendorPaths } from './bootstrap/appPaths.js';
import { openDb } from './db/connection.js';
import { createLibraryRepo } from './db/repos/libraryRepo.js';
import { createSettingsRepo } from './db/repos/settingsRepo.js';
import { createVolumeMemoryRepo } from './db/repos/volumeMemoryRepo.js';
import { createCueRepo } from './db/repos/cueRepo.js';
import { createScanRepo } from './db/repos/scanRepo.js';
import { createBrowseRepo } from './db/repos/browseRepo.js';
import { createSearchRepo } from './db/repos/searchRepo.js';
import { createPlaylistRepo } from './db/repos/playlistRepo.js';
import { createQueueRepo } from './db/repos/queueRepo.js';
import { createCategoryRepo } from './db/repos/categoryRepo.js';
import { loadHealthData } from './db/repos/healthRepo.js';
import { runHealthCheck } from '../checker/healthCheck.js';
import { formatReport } from '../checker/checkFolder.js';
import { resolveRefs } from './db/repos/trackSql.js';
import { resetUserData } from './db/resetData.js';
import { createHelperClient } from './audio/helperClient.js';
import { createVolumeIdentity } from './library/volumeIdentity.js';
import { createLibraryService } from './library/libraryService.js';
import { createRemapService } from './library/remapService.js';
import { createDriveMonitor } from './library/driveMonitor.js';
import { createScanController } from './scan/scanController.js';
import { createMpvClient } from './player/mpvClient.js';
import { createQueueService } from './player/queueService.js';
import { createPlayerService } from './player/playerService.js';
import { createAudioOutputService } from './audio/audioOutputService.js';
import { createVolumeMemoryService } from './audio/volumeMemoryService.js';
import { handleImageProtocol, coverDataUrlFactory } from './protocol/imageProtocol.js';
import { registerIpc } from './ipc/registerIpc.js';
import { createMainWindow } from './window/mainWindow.js';
import { createAppTray } from './window/tray.js';
import { createTaskbarPreview } from './window/taskbarPreview.js';
import { createCoverService } from './library/coverService.js';
import { AppError, invalidArg } from './errors.js';
import { int, str, oneOf, intList } from './ipc/validate.js';
import { decodeWith } from '../scanner/encodingDetect.js';
import { parseCue } from '../scanner/cueParser.js';


export function startApp(paths) {
  initLogger(paths.logsDir);
  setDataDir(paths.dataDir);
  const log = getLogger(LOG_SCOPE.MAIN);
  const scanLog = getLogger(LOG_SCOPE.SCAN);
  const playLog = getLogger(LOG_SCOPE.PLAYBACK);
  const audioLog = getLogger(LOG_SCOPE.AUDIO);
  process.on('uncaughtException', (e) => log.error(`uncaught: ${e.stack || e}`));
  process.on('unhandledRejection', (e) => log.error(`unhandled rejection: ${e?.stack || e}`));
  log.info(`${APP_NAME} ${app.getVersion()} starting; appDir=${paths.appDir}`);

  let db;
  try {
    db = openDb(paths.dbFile);
  } catch (e) {
    dialog.showErrorBox(APP_NAME, `${APP_NAME} could not open its database at "${paths.dbFile}": ${e.message}`);
    app.exit(1);
    return;
  }

  const vendor = resolveVendorPaths();
  const settings = createSettingsRepo(db);
  const libraryRepo = createLibraryRepo(db);
  const volumeMemoryRepo = createVolumeMemoryRepo(db);
  const cueRepo = createCueRepo(db);
  const scanRepo = createScanRepo(db);
  scanRepo.markRunningAsFailed();

  const helper = createHelperClient(vendor.helperExe, audioLog);
  const volumeIdentity = createVolumeIdentity(helper, paths.appDir);
  const libraryService = createLibraryService({ libraryRepo, volumeIdentity, appDir: paths.appDir, log });
  const isOnline = (id) => libraryService.isOnline(id);
  const browseRepo = createBrowseRepo(db, isOnline);
  const searchRepo = createSearchRepo(db, isOnline);
  const playlistRepo = createPlaylistRepo(db, isOnline);
  const categoryRepo = createCategoryRepo(db, isOnline);
  const queueRepo = createQueueRepo(db);
  const remapService = createRemapService({ libraryRepo, libraryService, volumeIdentity, settings, log });

  let win = null;
  const send = (ch, payload) => {
    if (win && !win.isDestroyed()) win.webContents.send(ch, payload);
  };
  const toast = (level, message) => send(EV.TOAST, { level, message });

  const scanController = createScanController({
    scannerEntry: path.join(app.getAppPath(), 'out', 'main', 'scanner.js'),
    paths, vendor, libraryRepo, libraryService, scanRepo, log, scanLog,
  });
  const coverService = createCoverService({ db, dataDir: paths.dataDir, libraryService, scanController, log: scanLog });

  const mpv = createMpvClient(vendor.mpvExe, playLog);
  const queue = createQueueService({ queueRepo, settings });
  const coverDataUrl = coverDataUrlFactory({ dataDir: paths.dataDir, browseRepo });
  const player = createPlayerService({ mpv, queue, browseRepo, libraryService, settings, log: playLog, toast, coverDataUrl });
  const audioOut = createAudioOutputService({ helper, mpv, settings, volumeMemoryRepo, log: audioLog, toast });
  const volumeMemory = createVolumeMemoryService({
    repo: volumeMemoryRepo,
    settings,
    applyVolume: (v) => player.applyVolume(v),
  });

  // ---- helpers for refs
  function refToRow(ref) {
    const t = browseRepo.trackByRef(ref);
    return {
      library_id: ref.libraryId, rel_key: ref.relKey, sub_index: ref.subIndex,
      snap_title: t?.title ?? null, snap_artist: t?.artist ?? null, snap_album: t?.album ?? null,
      snap_duration_sec: t?.duration_sec ?? null,
    };
  }
  function albumRows(albumIds) {
    return browseRepo.albumRefs(albumIds).map((r) => ({
      library_id: r.library_id, rel_key: r.rel_key, sub_index: r.sub_index,
      snap_title: r.title, snap_artist: r.artist, snap_album: r.album, snap_duration_sec: r.duration_sec,
    }));
  }
  function rowsFromPayload(p) {
    if (Array.isArray(p.refs)) return p.refs.map(refToRow);
    if (p.albumId != null) return albumRows([p.albumId]);
    if (Array.isArray(p.albumIds)) return albumRows(p.albumIds);
    if (p.playlistId != null) {
      return playlistRepo.rawEntries(p.playlistId).map((e) => ({
        library_id: e.library_id, rel_key: e.rel_key, sub_index: e.sub_index, snap_title: e.snap_title,
        snap_artist: e.snap_artist, snap_album: e.snap_album, snap_duration_sec: e.snap_duration_sec,
      }));
    }
    throw invalidArg('Nothing to add');
  }
  function queueDto() {
    const q = queue.get();
    return { items: resolveRefs(db, q.items, isOnline), currentIndex: q.currentIndex };
  }
  function pushQueue() {
    send(EV.QUEUE_CHANGED, queueDto());
  }
  function categoryName(name) {
    const n = typeof name === 'string' ? name.trim() : '';
    if (!n) throw invalidArg('Name is required');
    if (n.length > CATEGORY_NAME_MAX) throw invalidArg(`Name is longer than ${CATEGORY_NAME_MAX} characters`);
    return n;
  }
  // Category id from the renderer: an id, or UNCATEGORIZED / null for "no category".
  function categoryRef(v) {
    return v == null || v === UNCATEGORIZED ? null : int(v, 'categoryId', 1);
  }
  const optLibrary = (v) => (v == null ? null : int(v, 'libraryId', 1));
  const categoriesChanged = () => send(EV.CATEGORY_CHANGED, {});
  function requireLibrary(id) {
    const lib = libraryRepo.get(id);
    if (!lib || lib.removed_at) throw invalidArg('Unknown library');
    return lib;
  }

  // ---- events -> renderer
  libraryService.on('statusChanged', () => {
    send(EV.LIBRARY_STATUS_CHANGED, libraryService.list());
    send(EV.LIBRARY_DATA_CHANGED, { libraryIds: null, statusOnly: true });
  });
  scanController.on('progress', (p) => send(EV.SCAN_PROGRESS, p));
  scanController.on('finished', (r) => {
    playlistRepo.refreshSnapshots();
    send(EV.SCAN_FINISHED, r);
    send(EV.LIBRARY_STATUS_CHANGED, libraryService.list());
    send(EV.LIBRARY_DATA_CHANGED, { libraryIds: r.libraryIds });
    send(EV.PLAYLIST_CHANGED, { ids: null });
    pushQueue();
    if (r.status === 'failed') toast(TOAST_LEVEL.ERROR, r.message || 'Scan stopped unexpectedly. See logs.');
  });
  let tray = null;
  let taskbarPreview = null;
  player.on('state', (s) => {
    send(EV.PLAYER_STATE, s);
    tray?.update(s);
    taskbarPreview?.update(s);
  });
  player.on('error', (e) => send(EV.PLAYER_ERROR, e));
  queue.on('changed', ({ itemsChanged }) => {
    if (itemsChanged) pushQueue();
    else send(EV.QUEUE_CHANGED, { items: null, currentIndex: queue.getCurrentIndex() });
  });
  audioOut.on('devicesChanged', (list) => send(EV.AUDIO_DEVICES_CHANGED, list));
  volumeMemory.on('restored', (r) => send(EV.AUDIO_VOLUME_RESTORED, r));

  async function updateVolumeContext(debounced) {
    const dev = audioOut.effectiveDevice();
    if (!dev) return;
    try {
      const v = await helper.call('getDeviceVolume', { id: dev.id });
      const ctx = { deviceId: dev.id, deviceName: dev.name, sysPct: v.percent };
      if (debounced) volumeMemory.onContextChange(ctx);
      else volumeMemory.initContext(ctx);
    } catch (e) {
      audioLog.warn(`getDeviceVolume failed: ${e.message}`);
    }
  }
  audioOut.on('effectiveDeviceChanged', () => updateVolumeContext(true));
  helper.on('deviceVolumeChanged', ({ id, percent }) => {
    const dev = audioOut.effectiveDevice();
    if (dev && dev.id === id) volumeMemory.onContextChange({ deviceId: id, deviceName: dev.name, sysPct: percent });
  });

  async function refreshAndRemap() {
    await libraryService.refreshStatus({ verify: remapService.verify });
    const results = await remapService.autoRemapOffline();
    for (const r of results) toast(TOAST_LEVEL.INFO, `Library "${r.name}" remapped: ${r.from} -> ${r.to}`);
    send(EV.LIBRARY_STATUS_CHANGED, libraryService.list());
    pushQueue();
  }
  const driveMonitor = createDriveMonitor({ helper, onChange: () => refreshAndRemap().catch((e) => log.error(e.stack)) });

  // ---- IPC handlers
  function healthReport(libraryId) {
    const lib = libraryRepo.get(libraryId);
    if (!lib || lib.removed_at) throw invalidArg('Unknown library');
    return runHealthCheck(loadHealthData(db, libraryId, libraryService.resolveRoot(lib)));
  }
  const handlers = {
    [CH.WINDOW_SET_TITLEBAR_COLORS]: ({ color, symbolColor }) => {
      const hex = /^#[0-9a-f]{6}$/i;
      if (!hex.test(str(color, 'color')) || !hex.test(str(symbolColor, 'symbolColor'))) throw invalidArg('colors must be #rrggbb');
      win?.setTitleBarOverlay({ color, symbolColor });
      win?.setBackgroundColor(color);
    },
    [CH.WINDOW_SET_THUMBNAIL_CLIP]: (rect) => {
      if (rect == null) return taskbarPreview?.setClip(null);
      const r = { x: int(rect.x, 'x'), y: int(rect.y, 'y'), width: int(rect.width, 'width'), height: int(rect.height, 'height') };
      if (r.x < 0 || r.y < 0 || r.width <= 0 || r.height <= 0) throw invalidArg('Invalid clip rectangle');
      taskbarPreview?.setClip(r);
    },
    [CH.APP_GET_INFO]: () => ({ version: app.getVersion(), appDir: paths.appDir, dataDir: paths.dataDir }),
    [CH.APP_OPEN_LOGS_DIR]: () => shell.openPath(logsDir()),
    [CH.APP_COPY_TEXT]: ({ text }) => clipboard.writeText(str(text, 'text')),
    // FR-99e: wipe user data, then relaunch so no service keeps stale in-memory state.
    [CH.APP_RESET_ALL]: async ({ includeSettings }) => {
      if (scanController.isRunning()) {
        scanController.cancel();
        await scanController.waitIdle(QUIT_SCAN_WAIT_MS * 3);
      }
      await player.stop();
      queue.clear();
      resetUserData(db, { includeSettings: !!includeSettings });
      assertInsideDataDir(paths.coversDir);
      fs.rmSync(paths.coversDir, { recursive: true, force: true });
      fs.mkdirSync(paths.coversDir, { recursive: true });
      log.info(`all user data reset (settings ${includeSettings ? 'reset' : 'kept'})`);
      setTimeout(() => {
        app.relaunch();
        shutdown({ persist: false });
      }, RESET_RELAUNCH_DELAY_MS);
    },
    [CH.DIALOG_PICK_FOLDER]: async ({ defaultPath }) => {
      const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'], defaultPath });
      return r.canceled ? null : r.filePaths[0];
    },
    [CH.LIBRARY_LIST]: () => libraryService.list(),
    [CH.LIBRARY_ADD]: async ({ path: p, name }) => {
      const r = await libraryService.addLibrary(str(p, 'path'), name == null ? undefined : str(name, 'name'));
      if (r.restored) {
        toast(TOAST_LEVEL.INFO, `Library "${r.library.name}" restored with its previous playlists and settings. Scanning...`);
        try {
          scanController.start({ libraryIds: [r.library.id], mode: SCAN_MODE.INCREMENTAL });
        } catch (e) {
          toast(TOAST_LEVEL.WARN, `Library restored. Scan it later: ${e.message}`);
        }
      }
      return r;
    },
    [CH.LIBRARY_REMOVE]: async ({ libraryId }) => {
      requireLibrary(libraryId);
      if (scanController.isRunning() && scanController.getState().libraryIds?.includes(libraryId)) {
        scanController.cancel();
        await scanController.waitIdle(QUIT_SCAN_WAIT_MS * 3);
      }
      libraryService.removeLibrary(libraryId);
      // Remove thumbnails no album references any more.
      const { collectOrphanCovers } = await import('../scanner/dbWriter.js');
      for (const rel of collectOrphanCovers(db)) {
        const p = path.join(paths.dataDir, ...rel.split('/'));
        assertInsideDataDir(p);
        fs.rmSync(p, { force: true });
      }
      await player.onLibraryGone(libraryId);
      send(EV.LIBRARY_DATA_CHANGED, { libraryIds: [libraryId] });
      send(EV.PLAYLIST_CHANGED, { ids: null });
      pushQueue();
    },
    [CH.LIBRARY_SET_EXCLUSIONS]: ({ libraryId, relPaths }) => {
      requireLibrary(libraryId);
      return libraryService.setExclusions(libraryId, relPaths || []);
    },
    [CH.LIBRARY_LIST_SUBDIRS]: ({ libraryId, dirRel }) => libraryService.listSubdirs(libraryId, dirRel || ''),
    [CH.LIBRARY_VERIFY_REMAP]: ({ libraryId, newRoot }) => {
      requireLibrary(libraryId);
      if (!newRoot || !path.isAbsolute(newRoot)) throw invalidArg('Path must be absolute');
      return remapService.verify(libraryId, path.resolve(newRoot));
    },
    [CH.LIBRARY_REMAP]: async ({ libraryId, newRoot, force }) => {
      requireLibrary(libraryId);
      if (!newRoot || !path.isAbsolute(newRoot)) throw invalidArg('Path must be absolute');
      const r = await remapService.remap(libraryId, newRoot, { force: !!force });
      if (r.ok) {
        send(EV.LIBRARY_DATA_CHANGED, { libraryIds: [libraryId] });
        send(EV.PLAYLIST_CHANGED, { ids: null });
        pushQueue();
      }
      return r;
    },
    [CH.LIBRARY_REFRESH_STATUS]: async () => {
      await refreshAndRemap();
      return libraryService.list();
    },
    [CH.SCAN_START]: ({ libraryIds, mode }) =>
      scanController.start({
        libraryIds: libraryIds ? intList(libraryIds, 'libraryIds') : null,
        mode: mode ? oneOf(mode, Object.values(SCAN_MODE), 'mode') : SCAN_MODE.INCREMENTAL,
      }),
    [CH.SCAN_CANCEL]: () => scanController.cancel(),
    [CH.SCAN_GET_STATE]: () => scanController.getState(),
    [CH.SCAN_GET_ERRORS]: ({ libraryId }) => scanRepo.errors(libraryId),
    // Library Health (docs/library-standard.md): read-only check over the scanned data.
    [CH.HEALTH_CHECK]: ({ libraryId }) => healthReport(int(libraryId, 'libraryId')),
    [CH.HEALTH_EXPORT]: async ({ libraryId, format }) => {
      const fmt = oneOf(format, Object.values(HEALTH_EXPORT_FORMAT), 'format');
      const report = healthReport(int(libraryId, 'libraryId'));
      const r = await dialog.showSaveDialog(win, {
        defaultPath: `library-health.${fmt}`,
        filters: [{ name: fmt === HEALTH_EXPORT_FORMAT.JSON ? 'JSON' : 'Markdown', extensions: [fmt] }],
      });
      if (r.canceled || !r.filePath) return { path: null };
      fs.writeFileSync(r.filePath, formatReport(report, fmt));
      return { path: r.filePath };
    },
    [CH.HEALTH_REVEAL]: ({ libraryId, relPath }) => {
      const id = int(libraryId, 'libraryId');
      if (!libraryService.isOnline(id)) throw new AppError(ERR.LIBRARY_OFFLINE, 'Library is offline');
      const abs = libraryService.resolveTrackPath(id, String(relPath ?? ''));
      if (!abs || !fs.existsSync(abs)) throw new AppError(ERR.PATH_NOT_FOUND, 'Path not found');
      if (fs.statSync(abs).isDirectory()) return shell.openPath(abs);
      shell.showItemInFolder(abs);
    },
    [CH.BROWSE_ALBUMS]: (p) => browseRepo.albums(p),
    [CH.BROWSE_ALBUM]: ({ albumId }) => {
      const album = browseRepo.album(albumId);
      if (!album) throw invalidArg('Unknown album');
      return { album, tracks: browseRepo.albumTracks(albumId), coverSource: album.coverSource };
    },
    [CH.BROWSE_ARTISTS]: (p) => browseRepo.artists(p),
    [CH.BROWSE_ARTIST_ALBUMS]: ({ name, libraryId }) => browseRepo.artistAlbums(name, libraryId),
    [CH.BROWSE_TRACKS]: (p) => browseRepo.tracks(p),
    [CH.BROWSE_SINGLES]: (p) => browseRepo.singles(p),
    [CH.TRACK_DETAILS]: ({ trackId }) => {
      const t = browseRepo.trackRow(trackId);
      if (!t) throw invalidArg('Unknown track');
      const absPath = libraryService.resolveTrackPath(t.library_id, t.rel_path);
      return {
        id: t.id, title: t.title, artist: t.artist, album: t.album, albumArtist: t.album_artist,
        trackNo: t.track_no, discNo: t.disc_no, year: t.year, genre: t.genre, durationSec: t.duration_sec,
        absPath, relPath: t.rel_path, format: t.ext, codec: t.codec, container: t.container,
        sampleRate: t.sample_rate, bitDepth: t.bit_depth, channels: t.channels, bitrate: t.bitrate,
        cue: t.sub_index > 0 ? {
          cuePath: t.cue_rel_path ? libraryService.resolveTrackPath(t.library_id, t.cue_rel_path) : '(embedded)',
          cueRelPath: t.cue_rel_path, libraryId: t.library_id,
          startSec: t.start_sec, endSec: t.end_sec, encodingUsed: t.encoding_used,
        } : null,
      };
    },
    [CH.SEARCH_QUERY]: ({ q }) => searchRepo.search(String(q || '')),
    [CH.CUE_PREVIEW]: ({ libraryId, cueRelPath, encoding }) => {
      const lib = requireLibrary(libraryId);
      if (!libraryService.isOnline(libraryId)) throw new AppError(ERR.LIBRARY_OFFLINE, 'Library is offline');
      if (!USER_SELECTABLE_ENCODINGS.includes(encoding)) throw invalidArg('Unknown encoding');
      const abs = libraryService.resolveTrackPath(lib.id, str(cueRelPath, 'cueRelPath'));
      if (!abs || !abs.toLowerCase().endsWith('.cue')) throw invalidArg('Not a CUE file in this library');
      const buf = fs.readFileSync(abs);
      const text = decodeWith(buf, encoding);
      const { sheet } = parseCue(text);
      return { text: text.slice(0, CUE_PREVIEW_BYTES), trackTitles: sheet.files.flatMap((f) => f.tracks.map((t) => t.title || '')) };
    },
    [CH.CUE_SET_ENCODING]: ({ libraryId, cueRelPath, encoding }) => {
      requireLibrary(libraryId);
      if (encoding != null && !USER_SELECTABLE_ENCODINGS.includes(encoding)) throw invalidArg('Unknown encoding');
      str(cueRelPath, 'cueRelPath');
      const key = toRelKey(cueRelPath);
      cueRepo.setOverride(libraryId, key, encoding || null);
      const f = cueRepo.cueFile(libraryId, key);
      return scanController.start({ libraryIds: [libraryId], mode: SCAN_MODE.INCREMENTAL, onlyDirs: f ? [f.dir_key] : null });
    },
    [CH.PLAYLIST_LIST]: () => playlistRepo.list(),
    [CH.PLAYLIST_CREATE]: ({ name }) => {
      if (!name || !String(name).trim()) throw invalidArg('Name is required');
      const id = playlistRepo.create(String(name).trim());
      send(EV.PLAYLIST_CHANGED, { ids: [id] });
      return { id };
    },
    [CH.PLAYLIST_RENAME]: ({ id, name }) => {
      const n = str(name, 'name').trim();
      if (!n) throw invalidArg('Name is required');
      playlistRepo.rename(int(id, 'id'), n);
      send(EV.PLAYLIST_CHANGED, { ids: [id] });
    },
    [CH.PLAYLIST_DELETE]: ({ id }) => {
      playlistRepo.delete(int(id, 'id'));
      send(EV.PLAYLIST_CHANGED, { ids: [id] });
    },
    [CH.PLAYLIST_ENTRIES]: ({ id }) => playlistRepo.entries(int(id, 'id')),
    [CH.PLAYLIST_ADD]: (p) => {
      const rows = rowsFromPayload(p).map((r) => ({
        library_id: r.library_id, rel_key: r.rel_key, sub_index: r.sub_index,
        title: r.snap_title, artist: r.snap_artist, album: r.snap_album, duration_sec: r.snap_duration_sec,
      }));
      playlistRepo.addRefs(int(p.id, 'id'), rows);
      send(EV.PLAYLIST_CHANGED, { ids: [p.id] });
      return { added: rows.length };
    },
    [CH.PLAYLIST_REMOVE_ENTRIES]: ({ id, entryIds }) => {
      playlistRepo.removeEntries(int(id, 'id'), intList(entryIds || [], 'entryIds'));
      send(EV.PLAYLIST_CHANGED, { ids: [id] });
    },
    [CH.PLAYLIST_REORDER]: ({ id, entryIds }) => {
      playlistRepo.reorder(int(id, 'id'), intList(entryIds || [], 'entryIds'));
      send(EV.PLAYLIST_CHANGED, { ids: [id] });
    },
    [CH.CATEGORY_TREE]: ({ libraryId }) => categoryRepo.tree({ libraryId: optLibrary(libraryId) }),
    [CH.CATEGORY_CREATE]: ({ parentId, name }) => {
      const id = categoryRepo.create(categoryRef(parentId), categoryName(name));
      categoriesChanged();
      return { id };
    },
    [CH.CATEGORY_RENAME]: ({ id, name }) => {
      categoryRepo.rename(int(id, 'id', 1), categoryName(name));
      categoriesChanged();
    },
    [CH.CATEGORY_MOVE]: ({ id, parentId, index }) => {
      categoryRepo.move(int(id, 'id', 1), categoryRef(parentId), int(index, 'index', 0));
      categoriesChanged();
    },
    [CH.CATEGORY_DELETE_IMPACT]: ({ id }) => categoryRepo.removalImpact(int(id, 'id', 1)),
    [CH.CATEGORY_DELETE]: ({ id }) => {
      categoryRepo.remove(int(id, 'id', 1));
      categoriesChanged();
    },
    [CH.CATEGORY_ASSIGN]: ({ albumIds, categoryId }) => {
      const n = categoryRepo.assign(intList(albumIds || [], 'albumIds'), categoryRef(categoryId));
      categoriesChanged();
      send(EV.LIBRARY_DATA_CHANGED, { libraryIds: null, categoriesOnly: true });
      return { assigned: n };
    },
    [CH.CATEGORY_ALBUMS]: ({ categoryId, libraryId }) => categoryRepo.albums(categoryRef(categoryId), { libraryId: optLibrary(libraryId) }),
    [CH.CATEGORY_TRACKS]: ({ categoryId, libraryId }) => categoryRepo.tracks(categoryRef(categoryId), { libraryId: optLibrary(libraryId) }),
    [CH.QUEUE_GET]: () => queueDto(),
    [CH.QUEUE_REPLACE]: async (p) => {
      queue.replace(rowsFromPayload(p), p.startIndex == null ? 0 : int(p.startIndex, 'startIndex'));
      await player.play(queue.getCurrentIndex());
    },
    [CH.QUEUE_APPEND]: (p) => queue.append(rowsFromPayload(p)),
    [CH.QUEUE_INSERT_NEXT]: (p) => queue.insertNext(rowsFromPayload(p)),
    [CH.QUEUE_REMOVE]: ({ indices }) => queue.remove(intList(indices || [], 'indices')),
    [CH.QUEUE_MOVE]: ({ from, to }) => queue.move(int(from, 'from'), int(to, 'to')),
    [CH.QUEUE_CLEAR]: async () => {
      await player.stop();
      queue.clear();
    },
    [CH.QUEUE_SAVE_AS_PLAYLIST]: ({ name }) => {
      if (!name || !String(name).trim()) throw invalidArg('Name is required');
      const id = playlistRepo.create(String(name).trim());
      playlistRepo.addRefs(id, queue.get().items.map((r) => ({
        library_id: r.library_id, rel_key: r.rel_key, sub_index: r.sub_index, title: r.snap_title,
        artist: r.snap_artist, album: r.snap_album, duration_sec: r.snap_duration_sec,
      })));
      send(EV.PLAYLIST_CHANGED, { ids: [id] });
      return { playlistId: id };
    },
    [CH.PLAYER_PLAY]: ({ queueIndex }) => player.play(queueIndex == null ? null : int(queueIndex, 'queueIndex')),
    [CH.PLAYER_PAUSE]: () => player.pause(),
    [CH.PLAYER_TOGGLE]: () => player.toggle(),
    [CH.PLAYER_STOP]: () => player.stop(),
    [CH.PLAYER_NEXT]: () => player.next(),
    [CH.PLAYER_PREV]: () => player.prev(),
    [CH.PLAYER_SEEK]: ({ positionSec }) => player.seek(Number(positionSec) || 0),
    [CH.PLAYER_SET_VOLUME]: ({ volume }) => volumeMemory.onUserVolumeChange(int(volume, 'volume', VOLUME_MIN, VOLUME_MAX)),
    [CH.PLAYER_SET_MUTE]: ({ muted }) => player.setMute(!!muted),
    [CH.PLAYER_SET_REPEAT]: ({ mode }) => {
      queue.setRepeat(oneOf(mode, Object.values(REPEAT_MODE), 'mode'));
      player.push(true);
    },
    [CH.PLAYER_SET_SHUFFLE]: ({ enabled }) => {
      queue.setShuffle(!!enabled);
      player.push(true);
    },
    [CH.PLAYER_GET_STATE]: () => player.getState(),
    [CH.AUDIO_LIST_DEVICES]: () => audioOut.listDevices(),
    [CH.AUDIO_SET_OUTPUT]: ({ followDefault, deviceId }) => audioOut.setOutput({ followDefault, deviceId }),
    [CH.SETTINGS_GET_ALL]: () => ({
      autoRemap: settings.get(SETTING.AUTO_REMAP, true),
      followDefault: settings.get(SETTING.OUTPUT_FOLLOW_DEFAULT, true),
      deviceId: settings.get(SETTING.OUTPUT_DEVICE_ID, null),
      albumSort: settings.get(SETTING.UI_ALBUM_SORT, null),
      albumLayout: settings.get(SETTING.UI_ALBUM_LAYOUT, DEFAULT_ALBUM_LAYOUT),
      libraryFilter: settings.get(SETTING.UI_LIBRARY_FILTER, null),
      theme: settings.get(SETTING.UI_THEME, DEFAULT_THEME),
      cjkFont: settings.get(SETTING.UI_CJK_FONT, DEFAULT_CJK_FONT),
      closeToTray: settings.get(SETTING.CLOSE_TO_TRAY, DEFAULT_CLOSE_TO_TRAY),
    }),
    [CH.SETTINGS_SET]: ({ key, value }) => {
      const validators = {
        [SETTING.AUTO_REMAP]: (v) => !!v,
        [SETTING.UI_ALBUM_SORT]: (v) => v,
        [SETTING.UI_ALBUM_LAYOUT]: (v) => oneOf(v, Object.values(ALBUM_LAYOUT), 'albumLayout'),
        [SETTING.UI_LIBRARY_FILTER]: (v) => v,
        [SETTING.UI_THEME]: (v) => oneOf(v, Object.values(THEME), 'theme'),
        [SETTING.UI_CJK_FONT]: (v) => oneOf(v, Object.values(CJK_FONT), 'cjkFont'),
        [SETTING.CLOSE_TO_TRAY]: (v) => !!v,
      };
      if (!validators[key]) throw invalidArg(`Unknown setting: ${key}`);
      settings.set(key, validators[key](value));
    },
    [CH.COVER_CANDIDATES]: ({ albumId }) => coverService.candidates(int(albumId, 'albumId')),
    [CH.COVER_SET]: async ({ albumId, kind, relPath }) => {
      const r = await coverService.set(int(albumId, 'albumId'), oneOf(kind, [COVER_SRC_KIND.FOLDER, COVER_SRC_KIND.EMBEDDED], 'kind'), str(relPath, 'relPath'));
      send(EV.LIBRARY_DATA_CHANGED, { libraryIds: null });
      return r;
    },
    [CH.COVER_RESET]: async ({ albumId }) => {
      const r = await coverService.reset(int(albumId, 'albumId'));
      send(EV.LIBRARY_DATA_CHANGED, { libraryIds: null });
      return r;
    },
    [CH.TRACK_SHOW_IN_FOLDER]: ({ trackId }) => {
      const t = browseRepo.trackRow(int(trackId, 'trackId'));
      if (!t) throw invalidArg('Unknown track');
      if (!libraryService.isOnline(t.library_id)) throw new AppError(ERR.LIBRARY_OFFLINE, 'Library is offline');
      const abs = libraryService.resolveTrackPath(t.library_id, t.rel_path);
      if (!abs || !fs.existsSync(abs)) throw new AppError(ERR.PATH_NOT_FOUND, 'File not found');
      shell.showItemInFolder(abs);
    },
    [CH.COVER_ORIGINAL]: ({ albumId }) => {
      const c = browseRepo.coverForAlbum(albumId);
      return { url: `fzimg://full/${albumId}`, available: !!c && libraryService.isOnline(c.src_library_id) };
    },
  };
  registerIpc(handlers, log);

  // ---- quit (FR-90)
  let quitting = false;
  async function shutdown({ persist = true } = {}) {
    if (quitting) return;
    quitting = true;
    try {
      if (persist) await player.persistOnQuit();
      scanController.shutdown();
      await scanController.waitIdle(QUIT_SCAN_WAIT_MS);
      await mpv.quit();
      helper.stop();
      driveMonitor.stop();
      tray?.destroy();
      db.pragma('wal_checkpoint(TRUNCATE)');
      db.close();
    } catch (e) {
      log.error(`shutdown: ${e.stack || e}`);
    }
    win?.destroy();
    app.quit();
  }

  function showWindow() {
    if (!win || win.isDestroyed()) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    win.moveTop();
  }
  // Close button: hide to the tray (setting, default on) or quit.
  function onCloseRequested() {
    if (!quitting && tray && settings.get(SETTING.CLOSE_TO_TRAY, DEFAULT_CLOSE_TO_TRAY)) win.hide();
    else shutdown();
  }

  app.on('second-instance', showWindow);
  app.on('window-all-closed', () => shutdown());

  app.whenReady().then(async () => {
    handleImageProtocol({ dataDir: paths.dataDir, browseRepo, libraryService, coverService });
    win = createMainWindow({
      preloadPath: path.join(app.getAppPath(), 'out', 'preload', 'index.cjs'),
      rendererUrl: !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : null,
      rendererFile: path.join(app.getAppPath(), 'out', 'renderer', 'index.html'),
      iconFile: vendor.iconFile,
      onCloseRequested,
    });
    if (process.platform === 'win32') taskbarPreview = createTaskbarPreview({ win, player, log });
    try {
      tray = createAppTray({
        iconFile: vendor.iconFile,
        isWindowVisible: () => !!win && win.isVisible() && !win.isMinimized(),
        showWindow,
        hideWindow: () => win?.hide(),
        player,
        onQuit: shutdown,
      });
    } catch (e) {
      log.error(`tray: ${e.message}`);
    }

    // Background start-up; the UI renders from the DB meanwhile (NFR-3).
    helper.start();
    if (taskbarPreview && helper.isAvailable()) taskbarPreview.attachHelper(helper);
    try {
      await mpv.start();
      await player.onEngineStarted();
    } catch (e) {
      playLog.error(`mpv start failed: ${e.message}`);
      toast(TOAST_LEVEL.ERROR, 'Playback engine (mpv) is unavailable. Playback is disabled.');
    }
    mpv.on('restarted', async () => {
      await player.onEngineStarted();
      await audioOut.reapply();
    });
    await refreshAndRemap().catch((e) => log.error(`status: ${e.stack}`));
    driveMonitor.start();
    if (helper.isAvailable()) {
      await audioOut.init().catch((e) => audioLog.warn(e.message));
      await updateVolumeContext(false);
    } else {
      toast(TOAST_LEVEL.WARN, 'System helper unavailable: device selection, volume memory and drive detection are limited.');
    }
    helper.on('restarted', async () => {
      await audioOut.init().catch(() => {});
      await updateVolumeContext(false);
    });
    player.push(true);
    pushQueue();
  });
}
