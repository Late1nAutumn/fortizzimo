# Design: Fortizzimo

## 1. Architecture Overview

Fortizzimo 是一个 Windows 桌面单体应用（便携文件夹分发）。它由 Electron 主进程统一调度，下面挂四类执行单元：

- **Main（Electron 主进程）**：负责应用引导（便携路径、可写检查、单实例），持有数据库主连接，承载所有业务服务（库管理、重映射、播放控制、队列、播放列表、音量记忆、设置），把 IPC 暴露给渲染进程，并注册 `fzimg://` 自定义协议来提供封面图片。
- **Renderer（React UI）**：只负责展示和交互，不直接访问文件系统或数据库；所有操作都经 preload 暴露的 `window.fz` API 完成。它同时承载 `navigator.mediaSession`，用于 SMTC 和媒体键桥接。
- **Scanner（Electron `utilityProcess`）**：后台扫描，按需启动、扫描结束后退出。它自己开一个 SQLite 连接（WAL 模式），负责遍历目录、读取标签、解析 CUE、归类专辑、生成缩略图。
- **mpv 子进程**：随程序分发的 `mpv.exe`，以 `--idle` 常驻，通过 Windows 命名管道上的 JSON IPC 受主进程控制。
- **FortizzimoHelper.exe（C# .NET 8 NativeAOT 辅助进程）**：通过 stdio 收发 JSON Lines，提供 Core Audio（设备枚举、默认设备变化、各设备系统音量及其变化通知）、卷身份信息（序列号/卷标/文件系统/容量），以及驱动器插拔通知。

```
                    +-----------------------------------------------+
                    |                Main process                   |
 +-----------+ IPC  |  ipc/  -> services (library, remap, player,   |
 | Renderer  |<---->|           queue, playlist, audio, settings)   |
 | React UI  |      |  db (better-sqlite3, WAL)   fzimg:// protocol |
 | mediaSess.|      +----+-------------+-----------------+----------+
 +-----------+           | parentPort  | named pipe      | stdio JSONL
                 +-------v------+ +----v-----+   +-------v-----------+
                 | Scanner      | | mpv.exe  |   | FortizzimoHelper  |
                 | utilityProc. | | --idle   |   | (Core Audio, vol  |
                 | own DB conn  | +----------+   |  info, WM_DEVICE) |
                 +--------------+                +-------------------+
                        |                                 
                 <app-dir>/data/library.db (WAL)  <--- Main also reads/writes
```

设计原则：

- 所有持久标识都使用 “library_id + 相对路径(+CUE 曲目号)”，绝对路径只在运行时由 “库根 + 相对路径” 拼出。
- 音乐库目录严格只读。
- 主界面数据全部来自本地数据库，不依赖音乐库所在硬盘是否在线。

## 2. Technology Choices

| 项 | 选择 | 理由 |
|---|---|---|
| 语言 | JavaScript（ES2022, ESM 源码） | 用户约定，不用 TypeScript |
| 桌面框架 | Electron，锁定立项时最新稳定大版本（要求 ≥ 37，Node ≥ 22） | 需要 `protocol.handle`、`app.setPath('sessionData')`、`utilityProcess` |
| 构建 | electron-vite 4.x（main / preload / renderer 三入口） | 打包 ESM-only 依赖（music-metadata），开发时 HMR |
| 打包 | electron-builder 26.x，target `dir` + `zip` | 必须用解压即用的文件夹；**禁止**用 `portable` target，因为它会自解压到 temp 目录，导致 exe 所在目录不是程序目录 |
| UI | React 19 | 用户约定 |
| 状态管理 | zustand 5 | 轻量，没有样板代码，支持在组件外订阅 IPC 事件 |
| 虚拟化 | @tanstack/react-virtual 3 | 无头组件；网格按“行”虚拟化，列数随宽度变化，比 react-window 更灵活 |
| 拖拽排序 | @dnd-kit/core + @dnd-kit/sortable | 用于队列和播放列表排序，可配合虚拟列表 |
| className 组合 | clsx | 遵守“CSS 通过 className”的约定 |
| 数据库 | better-sqlite3 12.x，WAL，`synchronous=NORMAL` | 同步 API 简单、性能好；WAL 允许扫描进程写入时主进程并发读取；崩溃后能保持一致（NFR-10）；内置 FTS5 |
| 搜索 | SQLite FTS5 `tokenize='trigram'` + 归一化文本 | 支持 CJK 子串匹配；不足 3 字符的查询走 LIKE，退化为全表扫描，1 万行规模仍在毫秒级 |
| 标签读取 | music-metadata 11.x | 纯 JS，覆盖 ID3/Vorbis/APEv2/MP4/ASF/DSF/AIFF/Matroska |
| 探测回退 | 第二个 mpv 实例（`--ao=null`，探测模式） | 处理 music-metadata 不支持或解析失败的格式（如 TAK），保证“mpv 能解码 = 支持”，无需额外分发 ffprobe |
| 编码检测 | 自研打分器 + chardet 2.x（作为提示） + iconv-lite 0.6 | 短 CJK 文本上通用检测器不可靠，候选编码逐一解码后打分更稳 |
| 缩略图 | sharp 0.34.x | 速度快，有 Windows 预编译包，可输出 webp |
| 日志 | electron-log 5.x（file transport，自定义路径和轮转） | 成熟，支持 `resolvePathFn` 和 `archiveLogFn` |
| 播放引擎 | mpv ≥ 0.38（shinchiro x86_64 构建，非 v3 版本以兼容旧 CPU），以子进程 + JSON IPC 方式运行 | 见下方 |
| 系统集成 | C# .NET 8 NativeAOT 控制台程序 | 见下方 |
| 测试 | Vitest 3（单元/集成，在 `ELECTRON_RUN_AS_NODE=1` 下运行），Playwright `_electron`（冒烟 e2e），cross-env（设置环境变量） | Vitest 与 Vite 同源；在 Electron 的 Node 上运行可免去原生模块的 ABI 切换；Playwright 能直接驱动 Electron |

**mpv：选子进程 + JSON IPC，不用 libmpv**
- libmpv 需要自写 N-API 原生模块，并且要按 Electron ABI 编译；JSON IPC 零原生代码。
- 崩溃隔离：解码器崩溃不会带走主进程，主进程可以重启 mpv。
- JSON IPC 的命令和事件已足够实现所有功能（`loadfile` 带每文件选项、`observe_property`、`end-file` 事件）。
- 时延：命名管道往返小于 1 ms，满足 NFR-7。

**Core Audio / 卷信息：选 C# 辅助进程，不用 node 原生插件**
- 开发机已有 dotnet。NativeAOT 产物是单个 exe（约 3–6 MB），目标机器不需要 .NET 运行时，符合便携要求。
- 不用跟随 Electron 版本重编译原生模块。COM 回调（`IMMNotificationClient`、`IAudioEndpointVolumeCallback`）在 C# 中通过 `[GeneratedComInterface]` 实现，比 C++ 加 N-API 线程桥接简单。
- 同一个进程顺带提供 `GetVolumeInformationW`、`GetDiskFreeSpaceExW` 和 `WM_DEVICECHANGE`（消息窗口）。
- 出错可单独重启。

**SMTC / 媒体键：选 Chromium `navigator.mediaSession` + 静音音频保活**
- Chromium 在 Windows 上原生对接 SMTC 和媒体键，显示的应用名和图标来自 Fortizzimo.exe。
- 但 Chromium 只在页面存在“正在播放的媒体元素”时激活媒体会话，所以渲染进程里放一个循环播放的静音 `<audio>`（内置 1 秒静音 wav，volume=1，内容全零），与真实播放状态同步 play/pause。
- 备选方案（已定为文档化的回退，见 §5.7）：由 Helper 用 WinRT `Windows.Media.Playback.MediaPlayer.SystemMediaTransportControls` 实现。

**测试运行时：Vitest 跑在 Electron 自带的 Node 上（`ELECTRON_RUN_AS_NODE=1`）**
- better-sqlite3 只需按 Electron ABI 编译一次，测试和应用共用同一份二进制，不需要在 Node ABI 和 Electron ABI 之间来回重编译。

## 3. Module Breakdown

### 3.1 Main process

**bootstrap/appPaths.js**
- 职责：在导入任何其他模块之前确定 `appDir` 和 `dataDir`，并完成 `app.setPath` 重定向。
- 接口：`resolveAppDir(): string`，`resolveDataPaths(appDir): DataPaths`，`applyElectronPaths(paths): void`
- `appDir` 的确定规则：
  - 已打包（`app.isPackaged`）：`path.dirname(process.execPath)`。
  - 开发模式：环境变量 `FORTIZZIMO_APP_DIR`，默认 `<repo>/.devapp`（已加入 gitignore）。不能用 `process.execPath`，它指向 `node_modules/electron/dist`。
  - 保留检查：若存在 `PORTABLE_EXECUTABLE_DIR`（说明误用了 portable target），记录警告并使用它。
- `DataPaths`：`{ appDir, dataDir: appDir/data, dbFile: data/library.db, coversDir: data/covers, logsDir: data/logs, electronDir: data/electron }`
- `applyElectronPaths` 依次设置：
  - `userData` → `data/electron/userData`
  - `sessionData` → `data/electron/session`
  - `crashDumps` → `data/electron/crashDumps`
  - `logs` → `data/logs/electron`（通过 `app.setAppLogsPath`）
  - 追加 `--disk-cache-dir=data/electron/cache`
  - `temp` 保持系统默认（FR-81 允许）
- 必须在 `requestSingleInstanceLock` 之前调用，因为 Electron 的单实例锁基于 userData 目录。

**bootstrap/writableCheck.js**
- 职责：完成 FR-82/FR-83。
- 接口：`ensureWritable(dataDir): {ok: true} | {ok: false, reason}`
- 做法：`mkdirSync(dataDir, {recursive:true})`，写入 `data/.write-test-<pid>` 后读回、再删除。失败时调用 `dialog.showErrorBox`（ready 之前即可调用），显示 FR-83 的英文文案，然后执行 `app.exit(1)`。
- 失败路径上不调用 `setPath`，也不初始化 logger，确保不在任何地方落盘。

**bootstrap/singleInstance.js**
- 接口：`acquireOrExit(onSecondInstance)`
- 使用 `app.requestSingleInstanceLock()`；第二个实例启动时，第一个实例在 `second-instance` 回调中执行 `restore()` + `focus()` + `moveTop()`。

**log/logger.js**
- 接口：`getLogger(scope: 'main'|'scan'|'playback'|'audio'): Logger`，`logsDir()`
- 基于 electron-log file transport，按 scope 分文件：`main.log`、`scan.log`、`playback.log`。
- 轮转规则：单文件 5 MB；`archiveLogFn` 轮转为 `.1`…`.3`。总上限 = 3 scope × 4 文件 × 5 MB ≤ 60 MB，实际把 `playback` 和 `main` 的 maxSize 设为 4 MB，以保证 ≤ 50 MB。
- 必须在 `applyElectronPaths` 之后才首次 import。

**db/connection.js、db/migrate.js、db/migrations/*.sql**
- 接口：`openDb(dbFile, {readonly?}): Database`，`migrate(db)`
- PRAGMA：`journal_mode=WAL`、`synchronous=NORMAL`、`foreign_keys=ON`、`busy_timeout=5000`、`temp_store=MEMORY`。
- 迁移使用 `user_version` 记录版本，每个迁移都在事务内执行。

**db/repos/*.js**（同步 repository，Main 和 Scanner 共用 SQL）
- `libraryRepo`：`list()`（只返回 `removed_at IS NULL`）、`get(id)`、`insert(lib)`、`updateRoot(id, rootFields)`、`softRemove(id)`、`findRemovedByIdentity(volSerial, volRelKey) → row|null`、`restore(id, rootFields)`、`setExclusions(id, relPaths)`、`sampleFiles(id, n)`
- `browseRepo`：`albums({libraryId, sort, dir})`、`album(id)`、`albumTracks(id)`、`artists({libraryId})`、`artistAlbums(name, libraryId)`、`tracks({libraryId, sort})`、`folderChildren(libraryId, dirRel)`、`trackDetails(trackId)`
- `searchRepo`：`search(q, {limitPerGroup})`
- `playlistRepo`：`list()`、`create(name)`、`rename(id, name)`、`delete(id)`、`entries(id)`、`addRefs(id, refs, atIndex?)`、`removeEntries(entryIds)`、`reorder(id, orderedEntryIds)`
- `queueRepo`：`load()`、`save(items)`、`saveState(state)`、`loadState()`
- `settingsRepo`：`get(key, default)`、`set(key, value)`、`all()`
- `volumeMemoryRepo`：`find(deviceId, sysPct)`、`upsert(deviceId, sysPct, appVol)`
- `cueRepo`：`getOverride(libraryId, relKey)`、`setOverride(...)`
- `scanRepo`：`errors(libraryId)`、`lastRun(libraryId)`

**library/libraryService.js**
- 职责：库的增删改查、排除路径、路径解析与在线状态。
- 接口：
  - `addLibrary(absPath, name?) → {library: LibraryDto, restored: boolean}`（FR-3a：命中已移除库则恢复原 ID，见 §5.2a）
  - `removeLibrary(id)`（软删除，见 §5.2a）
  - `setExclusions(id, relPaths[])`
  - `resolveRoot(lib) → string|null`
  - `resolveTrackPath(libraryId, relPath) → string|null`
  - `refreshStatus({reason}) → LibraryStatus[]`
  - `isOnline(libraryId) → boolean`
- 依赖：volumeIdentity、libraryRepo、helperClient。

**library/volumeIdentity.js**
- 接口：
  - `getVolumeInfo(absPath) → {root, serial, label, fs, capacity}`
  - `listVolumes() → VolumeInfo[]`
  - `appVolume() → VolumeInfo`
  - `toVolumeRelative(absPath, volumeRoot) → '\\music'`
- 依赖：helperClient。

**library/remapService.js**
- 接口：
  - `verify(libraryId, newRoot, {sampleSize=SAMPLE_SIZE}) → {sampled, found, ratio, passed}`
  - `remap(libraryId, newRoot, {force}) → {ok, verify}`
  - `autoRemapOffline() → RemapResult[]`
- 依赖：libraryRepo、volumeIdentity、settings。

**library/driveMonitor.js**
- 接口：`start()`，事件 `'changed'`
- 订阅 Helper 的 `volumesChanged` 事件，去抖 1500 ms 后触发 `libraryService.refreshStatus` 和 `remapService.autoRemapOffline`。

**scan/scanController.js**
- 职责：启动和取消 Scanner utilityProcess，并转发进度。
- 接口：
  - `start({libraryIds, mode}) → runId`
  - `cancel()`
  - `isRunning()`
  - 事件：`progress`、`finished`
- 同一时间只允许一个扫描任务；扫描前检查库是否在线，离线库直接报告 `skipped: offline`。

**player/mpvClient.js**
- 职责：mpv 进程生命周期管理 + JSON IPC 客户端。
- 接口：
  - `start(): Promise<void>`
  - `command(args[]): Promise<any>`
  - `setProperty(name, value)`
  - `getProperty(name)`
  - `observe(name, cb)`
  - `on('event', cb)`
  - `restart()`
  - `quit()`
- 启动参数：`--idle=yes --no-config --no-terminal --input-ipc-server=\\.\pipe\fortizzimo-mpv-<pid> --vid=no --audio-display=no --audio-file-auto=no --cover-art-auto=no --sub-auto=no --load-scripts=no --osc=no --ytdl=no --hr-seek=yes --gapless-audio=weak --prefetch-playlist=yes --keep-open=no --cache=yes --demuxer-readahead-secs=10 --volume-max=100 --save-position-on-quit=no --resume-playback=no`
- `--no-config` 保证 mpv 不读写 `%APPDATA%\mpv`。
- 通过 `request_log_messages warn` 把 mpv 日志转写到 `playback.log`。
- mpv 异常退出时自动重启（最多 3 次/分钟），并恢复设备和音量。

**player/runPlanner.js**（纯函数，可单元测试）
- 职责：把“逻辑曲目序列”规划成 mpv 播放条目（entry），实现 CUE gapless。
- 接口：
  - `planRun(order: PlayItem[], startPos) → MpvEntry`
  - `locate(entry, absTimeSec) → {itemIndexInRun, relSec}`
  - `isAdjacent(a, b) → boolean`
- `MpvEntry = { path, startSec, endSec|null, items: [{queueIndex, startSec, endSec}] }`

**player/queueService.js**
- 职责：维护队列、播放顺序、随机和循环。
- 接口：
  - `get() → {items, currentIndex}`
  - `replace(refs, startIndex)`
  - `append(refs)`
  - `insertNext(refs)`
  - `remove(queueIndices)`
  - `move(from, to)`
  - `clear()`
  - `nextIndex(from, {userInitiated}) → number|null`
  - `prevIndex(from) → number|null`
  - `setShuffle(bool)`
  - `setRepeat(mode)`
  - `saveAsPlaylist(name) → playlistId`
- 随机模式下维护 `shuffleOrder`（Fisher–Yates 洗牌，当前曲目排在第一位），状态持久化。

**player/playerService.js**
- 职责：播放状态机，衔接 queueService、runPlanner、mpvClient 和可用性检查。
- 接口：
  - `play(queueIndex?)`、`pause()`、`toggle()`、`stop()`、`next()`、`prev()`
  - `seek(relSec)`
  - `setVolume(v)`、`setMute(b)`
  - `getState() → PlayerState`
  - `restoreOnStartup()`
  - `persistOnQuit()`
- 依赖：mpvClient、queueService、runPlanner、libraryService、logger。

**audio/helperClient.js**
- 职责：启动 FortizzimoHelper.exe，实现 JSON Lines 的 RPC 和事件。
- 接口：`call(method, params) → Promise`，`on(event, cb)`，`restart()`

**audio/audioOutputService.js**
- 职责：设备列表、跟随默认设备、指定设备及其回退。
- 接口：
  - `listDevices() → AudioDeviceDto[]`
  - `setOutput({followDefault, deviceId})`
  - `effectiveDevice() → {id, name}`
  - 事件：`effectiveDeviceChanged`
- 依赖：helperClient、mpvClient、settings。

**audio/volumeMemoryService.js**
- 职责：实现 FR-92 的音量记忆算法（见 §5.10）。
- 接口：`onUserVolumeChange(v)`、`onContextChange({deviceId, sysPct})`、`initialVolume(savedVolume) → number`
- 依赖：volumeMemoryRepo、audioOutputService、helperClient、playerService。

**protocol/imageProtocol.js**
- 职责：注册 `fzimg://` 协议。
- 接口：`registerSchemes()`（ready 前，标记为 standard/secure/supportFetchAPI/stream），`handle()`（ready 后）。
- 路由：
  - `fzimg://thumb/<size>/<coverHash>`（`size` ∈ `THUMB_SIZES = [320, 512]`）→ `data/covers/<h0h1>/<hash>_<size>.webp`，带长缓存头。512 档文件缺失时回退到 320 档。
  - `fzimg://full/<albumId>` → 原图。来源是文件夹图片时直接用 stream 读源文件；来源是内嵌封面时，用 music-metadata 现场提取并返回。库离线时返回 404，渲染端回退显示缩略图。
  - `fzimg://placeholder` → 内置占位图。

**ipc/registerIpc.js**
- 接口：`registerIpc(services, webContentsProvider)`
- 统一包装每个 handler：参数校验 → 调用服务 → 返回 `{ok:true, data}` 或 `{ok:false, error:{code, message}}`。

**window/mainWindow.js**
- 接口：`createMainWindow() → BrowserWindow`
- 设置：`contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`。
- `close` 事件先 `preventDefault()`，执行退出持久化后再 `app.quit()`（FR-90）。

### 3.2 Scanner（utilityProcess，入口 `src/scanner/index.js`）

| 模块 | 职责 | 关键接口 |
|---|---|---|
| `index.js` | 接收 `start`/`cancel` 消息，编排各阶段，上报进度 | `parentPort.on('message')` |
| `walker.js` | 递归遍历，跳过排除路径，按扩展名分类 | `walk(root, excludesRelKeys) → AsyncIterable<{relPath, kind, size, mtimeMs}>` |
| `changeDetector.js` | 与 `files` 表比对，得出新增/修改/删除/未变，计算脏目录 | `diff(libraryId, walked) → {added, modified, removed, unchanged, dirtyDirs}` |
| `tagReader.js` | 用 music-metadata 读取标签和音频属性（`skipCovers:true`）；读取失败时回退到 mpvProbe | `readTags(absPath) → FileTags` |
| `legacyText.js` | 检测并修复 Latin-1 误解码的旧编码文本 | `repairLegacy(str, hint?) → {text, encoding?}` |
| `encodingDetect.js` | 检测字节流编码并打分 | `detect(buf) → {encoding, confidence, scores}`，`mojibakeScore(text) → number` |
| `cueParser.js` | 纯文本 CUE 解析 | `parseCue(text) → CueSheet` |
| `embeddedCue.js` | 提取内嵌 CUE：FLAC `CUESHEET` 元数据块（type 5）、Vorbis `CUESHEET` 标签、APEv2 `Cuesheet` | `extractEmbedded(absPath, nativeTags) → CueSheet|null` |
| `flacCuesheetBlock.js` | 解析 FLAC 二进制 CUESHEET 块（offset 以采样为单位，转换为秒） | `parseFlacCuesheet(buf, sampleRate) → CueSheet` |
| `cueResolver.js` | 解析 FILE 引用并做回退，处理多 CUE 竞争 | `resolveFileRef(cueDirRel, fileName, dirIndex) → relPath|null`，`chooseCue(candidates) → {chosen, rejected[]}` |
| `trackBuilder.js` | 由文件和 CUE 生成曲目行（虚拟曲目 + 普通曲目） | `buildTracks(dirCtx) → TrackRow[]` |
| `albumGrouper.js` | 判定专辑目录，推断元数据回退值，识别合辑，计算专辑键，执行分组 | `isAlbumDir(dirCtx) → {isAlbum, reason, parsedArtist?, parsedAlbum?}`，`inferFallback(track, dirCtx)`，`applyCompilationRule(dirTracks)`，`groupKey(track)`，`regroupLibrary(db, libraryId)` |
| `coverPicker.js` | 按 FR-41 的优先级选封面 | `pickCover(album, dirIndex) → CoverSource|null` |
| `thumbnailer.js` | 用 sharp 一次解码、输出 320 / 512 两档 webp 缩略图，按内容哈希去重 | `makeThumbs(srcBuf) → {hash, thumbs: {320: relPath, 512: relPath}, w, h}` |
| `mpvProbe.js` | 用探测模式的 mpv 获取 duration、metadata 和音频参数 | `probe(absPath) → FileTags` |
| `dbWriter.js` | 按目录批量写入事务 | `commitDir(dirResult)`、`removeFiles(ids)`、`rebuildSearch(libraryId, scope)` |

### 3.3 Preload（`src/preload/index.js`）

- 通过 `contextBridge.exposeInMainWorld('fz', { invoke(channel, payload), on(channel, cb) → unsubscribe })` 暴露 API。
- 只放行 `src/shared/channels.js` 白名单中的通道。

### 3.4 Renderer

| 模块 | 职责 |
|---|---|
| `api/fz.js` | 封装 `window.fz`：解包 `{ok, data, error}`，出错时抛出 `FzError` |
| `stores/libraryStore.js` | 库列表/状态、专辑、艺术家、曲目缓存、当前库筛选；收到 `library:dataChanged` 后失效并重新拉取 |
| `stores/playerStore.js` | 订阅 `player:state`；暴露播放控制 action |
| `stores/queueStore.js` | 队列条目与当前索引 |
| `stores/playlistStore.js` | 播放列表与条目 |
| `stores/uiStore.js` | 当前视图（不引入路由库，用 `{view, params}` 栈实现前进和后退）、模态框、toast 队列 |
| `stores/scanStore.js` | 扫描进度与错误 |
| `views/*View.jsx` | Albums / AlbumDetail / Artists / ArtistDetail / Tracks / Folders / Search / Playlist / Libraries / Settings / ScanErrors |
| `components/*.jsx` | Sidebar、PlayerBar、SeekBar、VolumeControl、QueuePanel、AlbumGrid、AlbumCard、TrackTable、TrackRow、SearchBox、ToastHost、Toast、ContextMenu、MediaSessionBridge、LibraryFilter、DeviceSelect |
| `modals/Modal*.jsx` | ModalConfirm、ModalRemap、ModalExclusions、ModalCueEncoding、ModalTrackDetails、ModalCoverViewer、ModalPlaylistName、ModalAddToPlaylist |
| `icons/Icon*.jsx` | SVG 图标组件（IconPlay、IconPause、IconNext、IconPrev、IconRepeat、IconRepeatOne、IconShuffle、IconVolume、IconMute、IconOffline、IconMissing、IconFolder、IconSearch…） |

约定：

- 每个 JSX 文件只包含一个渲染组件。
- 样式用 `styles/*.css` + clsx，不写内联样式。虚拟列表必需的 `transform`/`height` 定位例外，统一封装在 AlbumGrid/TrackTable 内部，并在代码注释中说明原因。
- 所有常量放在 `src/shared/constants.js`（UPPER_SNAKE_CASE），main、scanner、renderer 共用。

### 3.5 FortizzimoHelper（C#，`helper/FortizzimoHelper`）

| 文件 | 职责 |
|---|---|
| `Program.cs` | stdin 读循环 + stdout 串行写入；stdin 收到 EOF 时退出（父进程退出时 Helper 随之退出） |
| `CoreAudioInterop.cs` | `IMMDeviceEnumerator`、`IMMDevice`、`IAudioEndpointVolume`、`IMMNotificationClient`、`IAudioEndpointVolumeCallback` 的 `[GeneratedComInterface]` 声明 |
| `AudioService.cs` | 设备枚举、默认设备、音量订阅，在后台 STA/MTA 线程上运行 |
| `VolumeService.cs` | 调用 `GetVolumeInformationW`、`GetDiskFreeSpaceExW`、`GetLogicalDrives`、`GetVolumePathNameW` |
| `DeviceWatcher.cs` | 在 message-only 窗口上接收 `WM_DEVICECHANGE`（DBT_DEVICEARRIVAL/REMOVECOMPLETE, DBT_DEVTYP_VOLUME）；另外每 5 s 轮询一次 `GetLogicalDrives` 掩码作兜底 |

Helper 协议（每行一个 JSON）：

```
-> {"id":1,"method":"getVolumeInfo","params":{"path":"G:\\music"}}
<- {"id":1,"result":{"root":"G:\\","serial":"1A2B3C4D","label":"MUSIC","fs":"NTFS","capacity":2000396746752}}
<- {"event":"defaultDeviceChanged","data":{"id":"{0.0.0.00000000}.{guid}"}}
```

| method | params | result |
|---|---|---|
| `ping` | – | `{version}` |
| `getVolumeInfo` | `{path}` | `VolumeInfo` |
| `listVolumes` | – | `VolumeInfo[]`（仅已挂载且有盘符的卷） |
| `listAudioDevices` | – | `[{id, name, isDefault, state}]`（eRender, DEVICE_STATE_ACTIVE） |
| `getDeviceVolume` | `{id}` | `{scalar, percent, muted}` |

| event | data |
|---|---|
| `defaultDeviceChanged` | `{id}`（仅 eRender / eConsole 角色） |
| `devicesChanged` | `{}`（设备增删或状态变化） |
| `deviceVolumeChanged` | `{id, percent, muted}`（所有活动渲染设备都注册回调；percent = round(scalar×100)） |
| `volumesChanged` | `{kind:'arrival'|'removal'|'poll', roots:[...]}` |

## 4. Data Model

数据目录布局：

```
<app-dir>/data/
  library.db (+ -wal, -shm)
  covers/<h0h1>/<sha1>_320.webp    缩略图（按内容哈希去重）
  covers/<h0h1>/<sha1>_512.webp
  logs/main.log scan.log playback.log (+ .1..3)
  logs/electron/
  electron/userData/ session/ cache/ crashDumps/
```

### 4.1 Schema（SQLite，`migrations/001_init.sql`）

路径约定：

- `rel_path` 是相对于库根的路径，统一用 `/` 分隔，保留原始大小写，并做 NFC 归一化。
- `rel_key = lower(NFC(rel_path))`，用于匹配（Windows 文件名大小写不敏感）。
- 所有时间都是 epoch ms。

```sql
CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL);
-- keys: autoRemap(bool), output.followDefault(bool), output.deviceId, player.volume, player.muted,
--       player.repeat('off'|'all'|'one'), player.shuffle, player.currentIndex, player.positionSec,
--       player.shuffleOrder(json), ui.albumSort, ui.libraryFilter, ...

CREATE TABLE libraries (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  root_mode TEXT NOT NULL CHECK (root_mode IN ('absolute','app_volume')),
  root_path TEXT,              -- absolute 模式: 'G:\music'; app_volume 模式: NULL
  vol_rel_path TEXT NOT NULL,  -- '\music' 库根相对卷根
  vol_serial TEXT,             -- 8 位十六进制
  vol_label TEXT, vol_fs TEXT, vol_capacity INTEGER,
  vol_rel_key TEXT NOT NULL,   -- lower(NFC(vol_rel_path))，用于 FR-3a 匹配
  last_scan_at INTEGER, last_scan_status TEXT,
  created_at INTEGER NOT NULL,
  removed_at INTEGER           -- 软删除（FR-3/3a）；NULL = 活动库
);
CREATE INDEX ix_lib_identity ON libraries(vol_serial, vol_rel_key) WHERE removed_at IS NOT NULL;

CREATE TABLE library_exclusions (
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  rel_key TEXT NOT NULL, rel_path TEXT NOT NULL,
  PRIMARY KEY (library_id, rel_key)
);

CREATE TABLE files (
  id INTEGER PRIMARY KEY,
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  rel_path TEXT NOT NULL, rel_key TEXT NOT NULL, dir_key TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('audio','cue','image')),
  ext TEXT NOT NULL, size INTEGER NOT NULL, mtime_ms INTEGER NOT NULL,
  parse_status TEXT NOT NULL DEFAULT 'ok',      -- ok | error
  -- audio tags cache (kind='audio')
  t_title TEXT, t_artist TEXT, t_album TEXT, t_album_artist TEXT,
  t_track_no INTEGER, t_track_total INTEGER, t_disc_no INTEGER, t_disc_total INTEGER,
  t_year INTEGER, t_genre TEXT, t_compilation INTEGER,
  duration_sec REAL, codec TEXT, container TEXT, sample_rate INTEGER, bit_depth INTEGER,
  channels INTEGER, bitrate INTEGER, has_embedded_cover INTEGER, embedded_cue TEXT,
  -- image (kind='image')
  img_width INTEGER, img_height INTEGER,
  scanned_at INTEGER NOT NULL,
  UNIQUE (library_id, rel_key)
);
CREATE INDEX ix_files_dir ON files(library_id, dir_key);

CREATE TABLE cue_sheets (
  id INTEGER PRIMARY KEY,
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  cue_file_id INTEGER REFERENCES files(id) ON DELETE CASCADE,       -- 外部 CUE
  host_file_id INTEGER REFERENCES files(id) ON DELETE CASCADE,      -- 内嵌 CUE 宿主
  encoding_detected TEXT, encoding_used TEXT, mojibake_score REAL,
  status TEXT NOT NULL,          -- active | rejected_duplicate | error
  reject_reason TEXT,
  album_title TEXT, album_performer TEXT, genre TEXT, date TEXT, comment TEXT
);

CREATE TABLE cue_encoding_overrides (   -- 以稳定键记忆，与 files 行解耦，重扫后仍保留
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  cue_rel_key TEXT NOT NULL, encoding TEXT NOT NULL, updated_at INTEGER NOT NULL,
  PRIMARY KEY (library_id, cue_rel_key)
);

CREATE TABLE albums (
  id INTEGER PRIMARY KEY,
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  group_key TEXT NOT NULL,                 -- norm(albumArtist) + '\u0001' + norm(album) [+ '\u0001' + singleKey]
  title TEXT NOT NULL, album_artist TEXT NOT NULL, year INTEGER, genre TEXT,
  is_single INTEGER NOT NULL DEFAULT 0,
  track_count INTEGER NOT NULL, disc_count INTEGER NOT NULL, total_duration_sec REAL,
  primary_dir_key TEXT NOT NULL,
  cover_id INTEGER REFERENCES covers(id) ON DELETE SET NULL,
  sort_title TEXT NOT NULL, sort_artist TEXT NOT NULL,
  added_at INTEGER NOT NULL,              -- 首次出现时间，重组时保留
  UNIQUE (library_id, group_key)
);

CREATE TABLE tracks (
  id INTEGER PRIMARY KEY,
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,  -- 音频文件
  rel_key TEXT NOT NULL,            -- 音频文件 rel_key（冗余，用于稳定键 JOIN）
  sub_index INTEGER NOT NULL,       -- 0 = 整文件曲目；n = CUE TRACK nn
  cue_sheet_id INTEGER REFERENCES cue_sheets(id) ON DELETE SET NULL,
  start_sec REAL NOT NULL DEFAULT 0, end_sec REAL,   -- end NULL = 文件末尾
  title TEXT NOT NULL, artist TEXT, album TEXT, album_artist TEXT,
  disc_no INTEGER, track_no INTEGER, year INTEGER, genre TEXT,
  duration_sec REAL, dir_key TEXT NOT NULL,
  album_id INTEGER REFERENCES albums(id) ON DELETE SET NULL,
  sort_key TEXT NOT NULL,           -- 专辑内排序: disc/track/natural filename
  UNIQUE (library_id, rel_key, sub_index)
);
CREATE INDEX ix_tracks_album ON tracks(album_id, sort_key);
CREATE INDEX ix_tracks_lib_dir ON tracks(library_id, dir_key);

CREATE TABLE covers (
  id INTEGER PRIMARY KEY,
  hash TEXT NOT NULL UNIQUE,        -- 源图字节 sha1
  thumb320_rel TEXT NOT NULL,       -- 'covers/ab/abcdef..._320.webp'（相对 dataDir）
  thumb512_rel TEXT NOT NULL,       -- 'covers/ab/abcdef..._512.webp'；源图小于 512 px 时按原尺寸输出，不放大（sharp withoutEnlargement）
  src_kind TEXT NOT NULL,           -- folder | embedded | dir_image
  src_library_id INTEGER, src_rel_path TEXT,   -- 原图位置（相对库），用于 FR-43
  width INTEGER, height INTEGER, created_at INTEGER NOT NULL
);

CREATE TABLE playlists (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);

CREATE TABLE playlist_entries (
  id INTEGER PRIMARY KEY,
  playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  library_id INTEGER NOT NULL,      -- 无外键；库软删除后条目保留为 missing，恢复原 ID 后自动可用
  rel_key TEXT NOT NULL, sub_index INTEGER NOT NULL,
  snap_title TEXT, snap_artist TEXT, snap_album TEXT, snap_duration_sec REAL,
  added_at INTEGER NOT NULL
);
CREATE INDEX ix_pe_playlist ON playlist_entries(playlist_id, position);
CREATE INDEX ix_pe_ref ON playlist_entries(library_id, rel_key, sub_index);

CREATE TABLE queue_items (
  position INTEGER PRIMARY KEY,
  library_id INTEGER NOT NULL, rel_key TEXT NOT NULL, sub_index INTEGER NOT NULL,
  snap_title TEXT, snap_artist TEXT, snap_album TEXT, snap_duration_sec REAL
);

CREATE TABLE audio_devices (device_id TEXT PRIMARY KEY, friendly_name TEXT, last_seen_at INTEGER);
CREATE TABLE volume_memory (
  device_id TEXT NOT NULL, system_volume INTEGER NOT NULL CHECK (system_volume BETWEEN 0 AND 100),
  app_volume INTEGER NOT NULL CHECK (app_volume BETWEEN 0 AND 100),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (device_id, system_volume)
);

CREATE TABLE scan_runs (
  id INTEGER PRIMARY KEY, library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  mode TEXT NOT NULL, started_at INTEGER NOT NULL, finished_at INTEGER,
  status TEXT NOT NULL,             -- running | done | cancelled | failed
  files_seen INTEGER, files_parsed INTEGER, files_removed INTEGER, error_count INTEGER
);
CREATE TABLE scan_errors (
  id INTEGER PRIMARY KEY, scan_run_id INTEGER NOT NULL REFERENCES scan_runs(id) ON DELETE CASCADE,
  library_id INTEGER NOT NULL, rel_path TEXT NOT NULL,
  stage TEXT NOT NULL,              -- walk | tags | cue_parse | cue_file_ref | cue_duplicate | cover | thumb
  severity TEXT NOT NULL,           -- error | info
  message TEXT NOT NULL
);
-- 每个库只保留最近 3 次扫描的 scan_runs/scan_errors

CREATE VIRTUAL TABLE search_fts USING fts5(
  text, kind UNINDEXED, ref_id UNINDEXED, library_id UNINDEXED,
  tokenize = 'trigram case_sensitive 0'
);
-- kind: 'track'(title+artist+album_artist+album) | 'album'(title+album_artist) | 'artist'(name)
```

后续迁移：`002_cover_overrides.js`（FR-41b，见 5.5）、`003_categories.js`（`categories`、`category_albums`，FR-94，见 `categories.md`）。两者都以 `(library_id, group_key)` 引用专辑，不建到 `albums` 的外键。

### 4.2 稳定引用（播放列表 / 队列）

- **稳定键** `TrackRef = (library_id, rel_key, sub_index)`：
  - `rel_key` 指被播放的**音频文件**（不是 CUE 文件）。这样 CUE 改名、改用另一份重复 CUE、修改编码覆盖、FILE 回退解析结果变化后，键仍然不变。
  - `sub_index` = CUE `TRACK nn` 的编号；整文件曲目为 0。多 FILE 的 CUE 中，TRACK 编号全局唯一，组合起来仍唯一。
- 播放列表和队列**不存 `track_id`**，每次查询都通过 `LEFT JOIN tracks USING (library_id, rel_key, sub_index)` 解析：
  - JOIN 失败 → `missing`（文件已删除 FR-20，或库已被移除 FR-3）。
  - JOIN 成功但库离线 → `offline`（FR-7）。
  - 否则 → `available`。
- 文件以相同相对路径重新出现、重扫生成同键曲目后，JOIN 自动恢复，无需任何修复逻辑（FR-79）。
- 重映射只修改 `libraries` 中的根字段；所有相对键不变（FR-10、NFR-8）。
- 库移除采用软删除并保留 `library_id`（FR-3）；重新添加时按卷身份恢复原 ID（FR-3a，§5.2a），扫描完成后条目经同一 JOIN 自动恢复。
- 快照列 `snap_*` 在条目创建时写入，并在曲目可用时顺带刷新。即使曲目缺失或库被移除，列表也能显示原标题。

### 4.3 库根解析

- `absolute` 模式：`root = root_path`。
- `app_volume` 模式（FR-89）：`root = path.parse(appDir).root + vol_rel_path`。
- 添加库时，若库卷序列号等于程序目录卷序列号 → 采用 `app_volume` 模式；其余情况 → `absolute` 模式。

## 5. Key Flows

### 5.1 启动（FR-80~85, FR-8, FR-87, NFR-3）

1. `index.js` 首先 import `bootstrap/appPaths.js`。这是一个无副作用模块，只计算路径；在 ESM 打包后保证它是第一个求值的模块。
2. 依次执行 `writableCheck`：失败时 → `dialog.showErrorBox` → `app.exit(1)`，此时尚未执行任何 setPath，也没有初始化日志。
3. 执行 `applyElectronPaths`，然后 `registerSchemes`。
4. `singleInstance.acquireOrExit`：拿不到锁就退出。已有实例会收到 `second-instance` 事件并激活窗口。
5. 初始化 logger，打开 DB，执行 migrate。
6. `app.whenReady` 后：注册协议，注册 IPC，`createMainWindow`。渲染进程首屏从 DB 读取专辑和缩略图，不触碰音乐库硬盘。
7. 并行启动（不阻塞首屏）：
   - `helperClient.start`
   - `mpvClient.start`
   - `libraryService.refreshStatus`：对每个库根执行 `fs.promises.stat`，超时 2 s 视为离线。
   - `remapService.autoRemapOffline`
   - `driveMonitor.start`
   - `audioOutputService` 初始化
8. `playerService.restoreOnStartup`：只恢复队列、索引、位置、循环/随机设置到 UI 状态，不向 mpv 加载文件（避免唤醒硬盘）。用户第一次按 Play 时，才带 `start=<pos>` 加载。

### 5.2 添加库与全量扫描（UC-1, FR-1/2/4/86/89, FR-13~19）

1. 渲染进程调用 `dialog:pickFolder` 选择目录，再调用 `library:add`。
2. Main 端：
   - 调用 `helper.getVolumeInfo(path)`，计算 `vol_rel_path`，再与 `appVolume()` 比较以决定 `root_mode`。
   - 校验新库路径与已有活动库不重叠（既不是已有库的祖先，也不是后代）。
   - 先按 §5.2a 查找可恢复的已移除库；命中则恢复原 ID，否则插入新库记录。返回 `{library, restored}`。
3. 用户在 ModalExclusions 中编辑排除路径（选择库内子目录，存为 `rel_key`），然后点击 `Scan`，触发 `scan:start {libraryIds:[id], mode:'incremental'}`。全量扫描就是没有历史记录的增量扫描；`mode:'full'` 只额外清空 `files` 缓存的标签。
4. scanController 用 `utilityProcess.fork` 启动 Scanner，传入 `{dbFile, dataDir, libraries:[{id, root, excludes}], mode}`。
5. Scanner 的阶段（每阶段都上报 `scan:progress`，节流 200 ms）：
   1. **walk**：用 `fs.promises.opendir` 做迭代 DFS。在目录级别匹配排除路径，命中即整体跳过。文件按扩展名分类：
      - 音频扩展名 → `audio`
      - `.cue` → `cue`
      - jpg/jpeg/png/webp/bmp → `image`
      - 其余忽略，不记录（FR-15）
      
      对每个文件 `stat` 拿到 size 和 mtime。符号链接和 junction 不跟随，以防止循环。
   2. **diff**：一次性读取该库所有 `files` 行（rel_key → size, mtime），与遍历结果比对，得出 added、modified、removed，并把含有变化文件的目录记为 dirtyDirs。若某个 CUE 的 FILE 指向其他目录，被引用文件所在目录变化时也要把 CUE 所在目录标脏（借助 `cue_sheets` 查询反向引用）。
   3. **parse**：按目录顺序处理 dirtyDirs（保证磁盘访问的局部性）：
      - 新增或修改的音频文件 → `tagReader.readTags`。并发度取 `SCAN_IO_CONCURRENCY = 2`，因为机械盘并发过高会产生寻道抖动。
      - CUE → 读取字节 → 若存在 override 则用 override 编码，否则用 `encodingDetect` → `parseCue`。
      - `trackBuilder` 生成整目录的曲目集合（详见 §5.3）。
      - `dbWriter.commitDir` 在**单个事务**中完成：upsert `files`、`cue_sheets`，删除该目录中不再存在的 `tracks`，并按稳定键 upsert `tracks`（保留 id）。
      - 每个目录提交后检查取消标志。
   4. **remove**：在一个事务中删除 removed 文件对应的 `files` 行（tracks 会级联删除）。播放列表条目不受影响，自动变成 missing（FR-20）。
   5. **group**：`albumGrouper.regroupLibrary`：
      - 把整个库的 tracks 读入内存（约 1 万行），计算 group_key。
      - 按 group_key upsert `albums`，保留 `id` 和 `added_at`；删除空专辑。
      - 回写 `tracks.album_id`。
      - 重算受影响专辑的 `track_count`、`year` 等聚合字段。
   6. **covers**：对新建专辑或 primary_dir 变脏的专辑执行 `coverPicker`：
      - 若需要内嵌封面，用 music-metadata（`skipCovers:false`）只解析专辑第一首曲目的文件。
      - `thumbnailer` 先算 sha1；若命中 `covers` 表则直接复用，否则用 sharp 解码一次，`clone()` 出两条管线，分别缩放到 `THUMB_SIZES = [320, 512]`（`fit: 'inside'`、`withoutEnlargement`）并输出 webp q78。
      - 删除不再被任何专辑引用的 `covers` 行及其缩略图文件。
   7. **search**：重建受影响库的 `search_fts` 行。删除并重新插入该库的全部行，约 1 万行耗时 < 1 s。
6. 结束时更新 `scan_runs`、`libraries.last_scan_*`，发送 `scan:finished` 和 `library:dataChanged`。
7. **取消**：Main 发出 `cancel` 后，Scanner 在目录边界停止，然后**仍然执行** group 和 search 两步（只基于已提交的数据，耗时 < 2 s），以保证专辑和搜索与 tracks 一致。最后标记为 `cancelled`。未处理的目录保留旧数据（FR-16）。
8. **崩溃一致性**：每个目录一个事务，加上 WAL，所以强杀后数据库仍一致。下次扫描时，未处理目录的 size/mtime 与库中记录不一致，或文件根本不在库中，会自然被重新处理（NFR-10）。
9. **性能**（约 7000 文件，USB 3.0 HDD）：
   - walk + stat 预计 10–30 s。
   - 标签读取：music-metadata 只读文件头部，`skipCovers` 避免读取大图块；FLAC 的 `duration` 来自 STREAMINFO，不用扫描整个文件。
   - MP3 无 Xing 头时，设置 `duration:false` 让 music-metadata 按比特率估算，不读取全文件。
   - 封面阶段每张专辑最多读一张源图，一次解码产出两档缩略图。
   - 预算：标签 ≤ 4 min，缩略图 ≤ 3.5 min，余量充足（NFR-1）。
   - 增量重扫、无变化时只有 walk + diff（NFR-2）。
   - 内存：Scanner 只保存当前目录的数据和全库 rel_key → (size, mtime) 映射（约 7000 项），sharp 设置 `sharp.concurrency(1)`、`sharp.cache(false)`（NFR-4）。

### 5.2a 移除库与按卷身份恢复（FR-3, FR-3a）

**移除** `removeLibrary(id)`（用户在 ModalConfirm 中确认后）：
1. 若正在扫描该库，先取消扫描并等待结束。
2. 在一个事务中执行：
   - `UPDATE libraries SET removed_at = now WHERE id = ?`；保留 `id`、`name`、卷身份字段（`vol_serial`、`vol_rel_path`、`vol_rel_key`、`vol_capacity` 等）、`library_exclusions` 和 `cue_encoding_overrides`。
   - 删除该库的 `files`（级联删除 `tracks`、`cue_sheets`）、`albums`、`scan_runs`（级联删除 `scan_errors`）和 `search_fts` 行。
   - **不动** `playlist_entries` 和 `queue_items`。
3. 事务结束后，删除不再被引用的 `covers` 行及缩略图文件。
4. 发送 `library:dataChanged`、`playlist:changed`、`queue:changed`。此后该库的条目经 §4.2 的 LEFT JOIN 解析失败，显示为 `missing`。若当前正在播放该库的曲目，则停止播放并跳到下一首可播放曲目。

**重新添加时恢复** `addLibrary(absPath)`：
1. 计算 `vol = helper.getVolumeInfo(absPath)` 和 `volRelKey = lower(NFC(toVolumeRelative(absPath, vol.root)))`。
2. 执行 `libraryRepo.findRemovedByIdentity(vol.serial, volRelKey)`，条件为 `removed_at IS NOT NULL`；多行命中时取 `removed_at` 最新的一行。卷序列号不可用（Helper 不可用）时跳过恢复，按新库处理。
3. 命中 → `restore(id, rootFields)`：清空 `removed_at`，按当前路径更新 `root_mode`、`root_path` 和卷字段；排除路径与 CUE 编码覆盖原样恢复。返回 `restored: true`，渲染端显示 toast `Library "<name>" restored with its previous playlists and settings. Scanning...`，并自动启动扫描。
4. 未命中 → 按新库插入（`restored: false`）。
5. 扫描完成后，`tracks` 以同一 `library_id` + 相同 `rel_key`/`sub_index` 重新生成，播放列表和队列条目自动恢复为可用。

说明：
- 匹配条件只用“卷序列号 + 卷内相对路径”，与 FR-3a 一致；容量不参与匹配。
- `app_volume` 模式的库同样适用，因为它也记录了卷序列号。

### 5.3 CUE 处理（FR-22~30, AC-2/3/4）

**编码检测** `encodingDetect.detect(buf)`：
1. 先看 BOM：EF BB BF → utf8；FF FE / FE FF → utf16le/be。
2. 用 `new TextDecoder('utf-8', {fatal:true})` 解码；成功则判为 utf8（纯 ASCII 也算 utf8）。
3. 否则对候选 `['shift_jis','gb18030','big5','euc-jp','euc-kr','windows-1252']` 逐一用 iconv-lite 解码，并按以下规则打分：
   - 包含 U+FFFD 或私用区字符 → 重罚；
   - 不可打印控制字符 → 罚；
   - 假名比例（对 SJIS/EUC-JP 加分）；
   - 常用汉字命中率（内置常用 3500 简体 + 常用日文汉字表；GB 系列命中简体常用字加分，Big5 命中繁体常用字加分）；
   - 半角片假名过多（GBK 文本被误当 SJIS 解码的典型特征）→ 罚；
   - chardet 给出的首选编码加少量分。
4. 取最高分。`confidence` = 最高分与次高分的差值归一化。`mojibakeScore(text)` 复用同一套惩罚项，供 FR-29 使用。

**解析** `cueParser.parseCue(text)`：逐行做容错解析，引号可选，关键字不区分大小写。输出结构：

```
CueSheet = { title, performer, genre, date, comment,
  files: [{ fileName, fileType, tracks: [{ number, title, performer, index00Sec, index01Sec }] }] }
```

- 时间 `mm:ss:ff` 换算为 `mm*60 + ss + ff/75`。
- 不认识的命令直接忽略。
- 若 TRACK 缺少 INDEX 01，记为 `cue_parse` 错误并跳过该曲。

**FILE 解析** `cueResolver.resolveFileRef`（FR-26），依次尝试：
1. 原路径（相对 CUE 目录；`rel_key` 不区分大小写匹配）。
2. 同目录下主文件名相同、扩展名不同的受支持音频文件（AC-4：x.wav → x.flac/x.ape）。
3. 同目录下只有一个“整轨候选”音频文件时使用它。整轨候选的条件：时长 ≥ CUE 最后一曲的 INDEX 01；或该目录只有一个音频文件。

全部失败则记一条 `cue_file_ref` 错误，该 FILE 段不生成曲目。

**多 CUE 竞争** `chooseCue`（FR-29）：对引用同一音频文件的多个 CUE 依次比较：
1. 无乱码优先：`mojibakeScore` ≤ `CUE_MOJIBAKE_MAX` 的候选优先于超过阈值的候选；
2. 其次，所有 FILE 段都解析成功的候选优先；再其次，曲目数多者优先；
3. 最后按文件名自然排序取第一个。

落选的 CUE 记 `info` 级 `cue_duplicate`。

**内嵌 CUE**（FR-30, A-5）：
- 音频文件没有被任何外部 CUE 引用时，检查以下来源：
  - music-metadata 的 `native` 标签中的 `CUESHEET`（Vorbis）或 `Cuesheet`（APEv2），按文本解析，FILE 名忽略，固定指向宿主文件；
  - FLAC 的 metadata block type 5（`flacCuesheetBlock`，只读文件头部的 metadata 区）。
- 存在外部 CUE 时以外部 CUE 为准。

**虚拟曲目生成** `trackBuilder`（FR-25/27/28/34）：
- 对每个 active CUE 的每个 FILE 段：
  - 曲目 i：`start = index01[i]`，`end = index01[i+1]`（同一 FILE 段内），段内最后一曲 `end = NULL`（播放到文件末尾）。
  - `duration = (end ?? fileDuration) - start`。
  - 第 1 首 `INDEX 01` 之前的内容（HTOA）不生成曲目，播放时也不会经过（run 从 `INDEX 01` 开始），属预期行为（FR-25）。
- 被引用的音频文件记入 `consumed` 集合，**不生成** `sub_index=0` 的曲目（FR-28）。
- 字段取值：CUE 曲目字段优先 → CUE 专辑字段（album=TITLE，album_artist=专辑级 PERFORMER，genre/date）→ 音频文件标签（FR-34）。
- 曲目 artist 取值顺序：曲目 PERFORMER → 专辑 PERFORMER → 文件标签。
- `track_no` = TRACK 编号；`disc_no` 取自文件标签或 `REM DISCNUMBER`。

**手动编码**（FR-24）：
1. `cue:preview {libraryId, cueRelKey, encoding}` 返回按该编码解码的前 4 KB 文本和解析出的曲目标题列表。
2. 用户确认后调用 `cue:setEncoding`，写入 `cue_encoding_overrides`，并以单目录模式启动扫描，只重新处理该 CUE 所在目录。
3. 之后所有扫描都优先使用 override。

### 5.4 元数据回退与专辑归类（FR-33~39, AC-6）

**旧编码修复** `legacyText.repairLegacy`（FR-39）：
- 只对来自 ID3v1、ID3v2.3/2.2 中 encoding=0（ISO-8859-1）的字段，以及 APEv2/Vorbis 中出现无效序列的字段生效。
- 判定条件：字符串所有码点 ≤ 0xFF，且含有 0x80–0xFF 字符。满足时，用 latin1 还原成字节，交给 `encodingDetect`（候选只包含 CJK 编码）。若最高分超过阈值，且解码后含 CJK 字符，就替换。
- 同一文件内多个字段先合并判断编码，再统一解码，以提高短文本的准确率。

**回退推断** `inferFallback`（FR-35/37），按以下顺序：
1. 有标签就用标签。
2. 没有 title → 用文件名主干。若匹配 `^(.+?)\s*(?:-|\+-\+|–)\s*(.+)$`（`+` 视为空格），拆成 artist/title，用于没有 artist 的情况。
3. 没有 album → 调用 `isAlbumDir(D)` 判断文件所在目录 D 是否“像专辑目录”（定义见下文）。
   - 是专辑目录 → album 取 `albumNameSource` 的目录名；该目录名匹配 `ARTIST_ALBUM_DIR_RE` 时，拆出 album_artist 和 album，并在文件没有 artist 标签时把拆出的艺术家作为 artist。
   - 否则 → **单曲**：`is_single=1`，album = title，album_artist = artist（为空时用 `Unknown Artist`），`group_key = 'single' + '\u0001' + rel_key`，保证不与同目录的其他文件合并（FR-37, AC-6）。

**“像专辑目录”判定** `isAlbumDir(D)`（FR-35/37 的精确定义）

常量（定义在 `src/shared/constants.js`）：

```
DISC_DIR_RE            = /^(?:cd|disc|disk)[\s._-]*\d{1,2}\b.*$/i      // CD1, Disc 2, disk_03 (bonus)
ARTIST_ALBUM_DIR_RE    = /^(.+?)(?:\s+[-–]\s+|\+-\+)(.+)$/               // 'Artist - Album'、'Artist+-+Album'；'-' 两侧必须有空白
TRACK_PREFIX_RE        = /^\d{1,3}(?:[\s._)\]-]|$)/                    // '01 xxx', '1. xxx', '03-xxx', '(省略扩展名后) 07'
ALBUM_DIR_MIN_FILES    = 2
ALBUM_DIR_TRACKNO_RATIO = 0.5
```

记号：
- `audio(D)`：D 直接包含（不含子目录）的受支持音频文件，包括被 CUE 引用的文件。
- `isRoot(D)`：D 是库根目录。

D 满足以下**任一**条件即判定为专辑目录，按顺序检查，第一个命中的条件决定 `reason` 和 `albumNameSource`：

| # | 条件 | `albumNameSource` |
|---|---|---|
| R1 | D 直接包含至少一个 `.cue` 文件（无论是否被采用） | D |
| R2 | `!isRoot(D)` 且 D 的目录名匹配 `DISC_DIR_RE` | D 的父目录；父目录是库根时用 D 自身 |
| R3 | `!isRoot(D)` 且 D 的目录名匹配 `ARTIST_ALBUM_DIR_RE` | D |
| R4 | `count(audio(D)) ≥ ALBUM_DIR_MIN_FILES`，且 `audio(D)` 中“有曲目号”的文件占比 ≥ `ALBUM_DIR_TRACKNO_RATIO`。“有曲目号”指 `t_track_no` 标签非空，或文件名主干匹配 `TRACK_PREFIX_RE` | D |

都不满足 → 不是专辑目录。

补充规则：
- 库根不能因为 R2、R3 命中，因为库根名（如 `music`）与专辑无关；但可以经 R1、R4 命中。
- 判定只影响**没有 album 标签**的文件；有 album 标签的文件始终按标签归类。
- 判定结果按目录缓存在一次扫描的 `dirCtx` 中。目录内文件增删会让目录变脏，从而重新判定。
- 示例：
  - `G:\music\米津玄师+-+Lemon.flac`：库根不适用 R2/R3，根目录下没有 CUE，有曲目号的文件占比也不足 → 单曲。
  - `G:\music\Singles\` 内散放的无标签、无序号文件 → 单曲。
  - `G:\music\Foo - Bar\01 xxx.flac` → 命中 R3，album=`Bar`，album_artist=`Foo`。
  - `...\Bar\CD2\03.flac` → 命中 R2，album=`Bar`。

**专辑键**（FR-36）：

```
groupKey = norm(album_artist || artist || 'Unknown Artist') + '\u0001' + norm(album)
```

- `norm` = NFKC + 小写 + 合并空白 + 去掉首尾空白。
- 在同一个 library_id 内唯一，因此 CD1/CD2 子目录会自然合并。
**合辑规则** `applyCompilationRule(unitTracks)`（FR-36a）：在计算 groupKey 之前，对每个“目录单元”执行一次。
- 目录单元：通常是单个目录；若干兄弟目录都命中 `DISC_DIR_RE` 时，合并为一个单元。这样 CD1 和 CD2 的判定结果一致，不会出现一张碟判成合辑、另一张没有的情况。
- 处理：
  1. 排除单曲（`is_single=1`）。
  2. 碟号后缀合并（FR-36b）：`splitDiscSuffix(album)` 按 `DISC_SUFFIX_RE` 拆出 `{base, disc}`；同一 `norm(base)` 下出现 ≥ 2 个不同碟号时，album 改为 base，disc_no 为空时填入后缀碟号。
  3. 按 `norm(album)` 分组；组内曲目数 ≥ 2 且有效专辑艺术家（`album_artist || artist`）的 `norm` 取值 ≥ 2 → 全组 album_artist 设为 `VARIOUS_ARTISTS = 'Various Artists'`（FR-36a，已不要求 album_artist 为空）。
- 只改写内存中参与分组的有效值（写入 `tracks.album_artist`），不修改 `files` 中缓存的原始标签。

**排序**（FR-38）：

```
sort_key = pad(disc_no||1, 3) + pad(track_no||9999, 4) + naturalKey(fileName) + pad(sub_index, 3)
```

`naturalKey` 把数字段补零到 10 位。

### 5.5 封面（FR-41~43, AC-7）

`coverPicker(album)` 的搜索目录：
- `primary_dir`；
- 若 `primary_dir` 是碟片目录（`/^(cd|disc|disk)\s*\d+$/i`），同时搜索其父目录。

优先级：
1. 文件名（不区分大小写）匹配 `^(cover|folder|front|albumart.*)\.(jpe?g|png|webp|bmp)$` 的图片；有多个时按此正则顺序取第一个。
2. 专辑第一首曲目的音频文件 `has_embedded_cover`：取 front cover 类型；没有就取第一张。
3. 同目录或 `scans|artwork|covers?|art|booklet` 子目录（不区分大小写，只看一层）中的其他图片，按 `rankLooseImages` 打分排序（`COVER_SCORE`：文件名像封面 +3、像背面/碟面/歌词本 −4、近正方形 +2、宽幅 −3、编号最小 +1、在主目录 +0.5；同分取面积大者）。像素尺寸由 sharp `metadata()` 只读文件头获得，只在前两级都没有时才读。
4. 都没有 → `cover_id = NULL`，渲染端显示 `fzimg://placeholder`。

- 用户覆盖（FR-41b）：表 `cover_overrides(library_id, group_key, src_kind, src_rel_path)`，排在最前；`coverService` 提供候选列表（`cover:candidates`）、设置/恢复（`cover:set` / `cover:reset`），设置后只对该专辑跑一次 `coverPhase`（扫描进行中则延后到扫描的封面阶段）。候选图经 `fzimg://file|embedded/<libId>/<rel>` 预览，协议层只放行候选列表里的路径。
- 共享目录（FR-41a）：`coverPhase` 统计每个 `primary_dir_key` 下的专辑数，≥ 2 即为共享目录，只取内嵌封面和与音频文件/专辑名同名的图片。

其他：
- 缩略图（320 和 512 两档）生成后写入 `covers`，并把 `albums.cover_id` 指向它。
- 渲染端按 DPI 选档（FR-42）：`AlbumCard` 计算 `needPx = ALBUM_CARD_WIDTH * window.devicePixelRatio`；`needPx <= 320` 时用 320 档，否则用 512 档。`devicePixelRatio` 变化（窗口拖到另一块屏幕）时，通过 `matchMedia('(resolution: Xdppx)')` 监听，重新选档。专辑详情页的大封面固定用 512 档。
- 原图（FR-43）通过 `fzimg://full/<albumId>` 读取源图；库离线时显示 512 档缩略图，并提示 `Original image unavailable (library offline)`。
- 空间估算：320 档约 25 KB、512 档约 55 KB；约 1500 张专辑共约 120 MB，数据库约 30 MB，合计远低于 500 MB（NFR-12）。

### 5.6 播放与 CUE gapless（FR-31/32/50~59, AC-5, NFR-7）

**核心策略：“连续段（run）合并”**
- 播放顺序中相邻的两首曲目满足以下条件时，合并成一个 mpv 条目，让 mpv 连续解码同一个文件，曲目边界只是应用层的逻辑切换，从根本上没有间隙或重复（FR-58）：
  - 同一 `file`；
  - 都是 CUE 曲目；
  - `b.start_sec == a.end_sec`；
  - 当前循环模式不是 `one`。
- 不能合并时，用 mpv 的每文件选项 `start`/`end` 播放单曲，`--gapless-audio=weak` + `--prefetch-playlist` 负责跨文件衔接。

不选“每首都用 start/end 独立加载”的理由：同一文件内的两次 `loadfile` 之间会发生 demuxer 重开 + seek，必然有几十毫秒的间隙或重叠，达不到 AC-5。

**PlayItem**：`{queueIndex, trackId, absPath, startSec, endSec|null, durationSec, isCue}`。

**流程** `play(queueIndex)`：
1. `queueService` 给出播放顺序。`playerService.ensurePlayable(idx)` 的检查项：
   - 库在线；
   - 能解析到曲目（不是 missing）；
   - `fs.promises.access(absPath)` 成功。
   
   失败 → 发 toast `Skipped unavailable track: <title>`，写 playback.log，然后尝试 `nextIndex`。连续跳过的次数达到队列长度后停止，发 `Nothing playable in queue`（FR-59, FR-7, AC-9）。
2. `runPlanner.planRun` 从 idx 开始，沿播放顺序贪心合并相邻 CUE 曲目，得到 `MpvEntry {path, startSec, endSec, items[]}`。
3. 依次执行 `mpv.command(['playlist-clear'])`，然后 `['loadfile', path, 'replace', '-1', 'start=<s>,end=<e>']`。
   - `end` 只在 run 最后一曲有终点时设置。
   - 路径长度 ≥ 240 时加 `\\?\` 前缀（FR-21）。
   - 用 `--hr-seek=yes` 保证 `start` 精确到采样级，满足 ≤ 50 ms。
4. 收到 `file-loaded` 后，计算下一个 run（下一个可播放的 index），`loadfile <path> append-play -1 <opts>` 作为预取条目。
5. 通过 `observe_property time-pos`（mpv 在播放时约每帧推送，主进程节流后以 4 Hz 推给渲染端）执行 `runPlanner.locate`：
   - `time-pos` 越过 run 内下一曲的 `startSec` 时，切换 `currentIndex`，推送 `player:state`，并更新队列高亮和 SMTC。音频本身不受影响。
6. mpv 的 `playlist-pos` 前进到预取条目（mpv 自身完成 gapless 衔接）→ 当前 run 切换为预取 run，再预取下一个。
7. 收到 `end-file reason=error` → 该曲目标记为播放失败，toast 提示，跳到下一首（FR-59）。收到 `end-file reason=eof` 且没有下一个 → 状态变为 `stopped`，`currentIndex` 停在末尾；`repeat=all` 时 `nextIndex` 回到 0。

**队列在播放中被修改**：
- 若修改影响了当前 run 的后续成员或预取条目，`runPlanner` 重新规划：
  - 先删除预取条目（`playlist-remove 1`），再重新 append。
  - 当前 run 被截短时（比如删除了 run 内下一曲），主进程在 `time-pos` 到达新的 run 末尾时主动 `loadfile` 下一首（这种情况下的切换允许有短暂间隙）。

**Seek**（FR-32/52）：
- 渲染端进度条范围是 `[0, track.durationSec]`。
- `seek(rel)` → `abs = track.startSec + clamp(rel, 0, duration - 0.05)` → `['seek', abs, 'absolute+exact']`。
- 显示时间 = `time-pos - track.startSec`。

**上一首**：已播放超过 3 s 时回到当前曲目开头，否则调用 `prevIndex`。

**循环/随机**（FR-54/55）：
- `repeat=one`：不合并，run 只包含单曲；`nextIndex` 返回当前 index，预取同一条目。同文件重新加载会有轻微间隙，单曲循环可以接受。
- `shuffle`：`nextIndex` 按 `shuffleOrder` 取下一首，合并判断照常进行（乱序下很少命中）。

**音量/静音**（FR-53）：映射到 mpv 的 `volume`（0–100）和 `mute` 属性，由 volumeMemoryService 处理记忆（§5.10）。

**停止**：执行 `stop` 命令，`positionSec=0`，保留队列。

### 5.7 SMTC / 媒体键（FR-57）

1. Main 的 `player:state` 推送到渲染进程，由 `MediaSessionBridge` 处理：
   - 设置 `navigator.mediaSession.metadata = new MediaMetadata({title, artist, album, artwork:[{src: <data URL of 320px thumb>}]})`。artwork 用 `player:state` 中附带的 data URL，Main 只在曲目变化时附带一次，避免 SMTC 无法抓取自定义协议的图片。
   - 设置 `playbackState` 和 `setPositionState({duration, position})`（曲目相对时间）。
   - 控制隐藏的静音 `<audio loop src=silence.wav>` 的 play/pause，与真实状态同步。
2. `setActionHandler('play'|'pause'|'previoustrack'|'nexttrack'|'seekto'|'stop')` → 调用 `fz.invoke('player:*')`。
3. 键盘媒体键由 Chromium 的 HardwareMediaKeyHandling 路由到同一组 handler。

**文档化的回退方案（WinRT via Helper）**：首选方案经验证不可用时启用（例如 SMTC 浮层不出现、媒体键无响应，或 artwork 始终无法显示）。V1 默认不实现，切换时改动范围如下：
- Helper 新增 `smtc.update {title, artist, album, status, positionSec, durationSec, artworkPath}` 方法，以及 `smtcButton {button:'play'|'pause'|'next'|'previous'|'stop'}` 事件。实现上使用 `Windows.Media.Playback.MediaPlayer`：设置 `CommandManager.IsEnabled=false`，通过其 `SystemMediaTransportControls` 更新 DisplayUpdater 和 TimelineProperties；csproj 的目标框架改为 `net8.0-windows10.0.19041.0`。
- Main 端新增 `audio/smtcBridge.js`，订阅 playerService 的状态并转发给 Helper；按钮事件转为 playerService 调用。
- 渲染端移除 `MediaSessionBridge`，静音 `<audio>` 也一并去掉。
- 代价：浮层显示的应用名和图标来自 FortizzimoHelper.exe（可在 Helper 中嵌入应用图标、设置 FileDescription 为 `Fortizzimo` 来缓解）。

### 5.8 重映射（FR-9~11, NFR-8, AC-8）

1. ModalRemap 输入 newRoot → `library:verifyRemap`：
   - `libraryRepo.sampleFiles(id, SAMPLE_SIZE = 30)`：随机取音频和 CUE 文件，样本跨越不同目录（每个目录最多取 1 个）。
   - 对每个样本 `fs.promises.access(join(newRoot, rel_path))`，并发 8，单个超时 2 s。
   - 返回 `{sampled, found, ratio, passed: ratio >= REMAP_VERIFY_RATIO (0.8)}`。
2. 若 `passed=false`，界面显示警告 `Only 12 of 30 sampled files were found at the new path. Remap anyway?`，由用户决定是否以 `force` 继续。
3. 执行 `library:remap`，在一个事务中完成：
   - 更新 `root_mode`/`root_path`；
   - 重新读取卷身份并更新 `vol_*`、`vol_rel_path`。若新位置与程序目录同卷，自动切换为 `app_volume` 模式。
4. 标记库在线，发送 `library:dataChanged`、`queue:changed`、`playlist:changed`。所有引用都是相对键，无需迁移数据，耗时为毫秒级。

### 5.9 卷识别与自动重映射（FR-86~89, AC-16）

`autoRemapOffline()`：在启动时、`volumesChanged` 去抖后、用户手动刷新时触发，前提是设置中 `autoRemap=true`。
1. 执行 `volumes = helper.listVolumes()`。
2. 对每个离线、`absolute` 模式、有 `vol_serial`、且未被移除（`removed_at IS NULL`）的库：
   1. 计算 `candidates = volumes.filter(v => v.serial === lib.vol_serial && v.capacity === lib.vol_capacity)`。
   2. `candidates.length !== 1` → 保持离线，设置 `remapHint = 'no_match' | 'multiple_matches'`。
   3. 计算 `newRoot = candidate.root + vol_rel_path`。`newRoot` 不存在 → `remapHint='path_missing'`。
   4. `verify` 不通过 → `remapHint='verify_failed'`。
   5. 通过 → `remap(id, newRoot)`，并推送 toast `Library "music" remapped: G:\music -> H:\music`。
3. 设置了 `remapHint` 的库，在库管理界面显示 `Library offline` + `Remap Path` 按钮，并附原因说明（FR-88）。

在线校验（防止盘符被其他盘占用）：
- `refreshStatus` 判定库根存在后，若 `vol_serial` 已知，则对比当前所在卷的序列号。
- 序列号不一致时执行一次 `verify`：通过则视为在线（可能是用户复制了数据）；不通过则视为离线，并按上面的流程尝试自动重映射。

`app_volume` 库（FR-89）：根路径始终由程序所在盘符推导，盘符变化后直接生效，不参与自动重映射。

驱动器移除时：`refreshStatus` 把相关库标为离线。若当前播放的曲目在该库中，mpv 会报 `end-file error`，走 FR-59 的跳过逻辑。

### 5.10 输出设备与音量记忆（FR-91~93, AC-17/18）

**设备 ID 映射**：
- Core Audio endpoint ID 形如 `{0.0.0.00000000}.{GUID}`，以它作为稳定的 `device_id`。它与机器相关，是 FR-84 明确允许的例外：换机后匹配不到记录，音量记忆自然不生效，不影响迁移。
- mpv 的 `audio-device-list` 中 WASAPI 设备名形如 `wasapi/{GUID}`。两边都提取末尾的 `{GUID}` 进行匹配，由 `audioOutputService.toMpvDevice(id)` 完成。

**跟随默认设备**（`output.followDefault=true`）：
- mpv 设置 `audio-device=auto`。
- Helper 发出 `defaultDeviceChanged` 时，Main 执行 `mpv.command(['ao-reload'])`，切换在 1 s 内完成（AC-17）。mpv 的 WASAPI AO 自己也可能响应默认设备变化，与 `ao-reload` 叠加时最多多一次无害的重开。
- `effectiveDevice` 等于 Helper 报告的默认设备。

**指定设备**：
- `audio-device=wasapi/{GUID}`。
- 设备不在 `listAudioDevices` 中，或在 `devicesChanged` 后消失 → 改为 `auto`，发 toast `Selected output device unavailable, using system default`，但不清除用户的选择。设备恢复后自动切回。

**记忆算法**（`volumeMemoryService`）：
- 状态：`ctx = {deviceId, sysPct}`，`appVolume`。
- `onContextChange(newCtx)` 的触发来源：`effectiveDeviceChanged`，或 `deviceVolumeChanged`（仅当 id 等于有效设备时）。处理逻辑：
  - 去抖 `VOLUME_CONTEXT_DEBOUNCE_MS = 400`，防止用户拖动系统音量滑块时，中途经过的百分比触发恢复。
  - 去抖后，若 `newCtx` 与当前 ctx 相同则返回。
  - `rec = repo.find(deviceId, sysPct)`：有记录 → `appVolume = rec.app_volume`，设置 mpv volume，推送 `audio:volumeRestored`（UI 同步，不弹 toast）；没有记录 → 不改变音量。
  - 更新 `ctx = newCtx`。
- `onUserVolumeChange(v)`：
  - 立即设置 mpv volume。
  - 去抖 500 ms 后执行 `repo.upsert(ctx.deviceId, ctx.sysPct, v)` 和 `settings.player.volume = v`。
  - 只有用户主动调整才写入；自动恢复不写入，避免循环。
- 启动（FR-67）：拿到初始 ctx 后，有记录就用记录值，否则用 `settings.player.volume`。Helper 不可用时退化为只用 `settings.player.volume`，并记录日志。
- 按 AC-18 的步骤推演：(A,50) 设为 30 → 写入记录；切到 (A,80) 时无记录，保持 30；用户调到 10 → 写入 (A,80)=10；回到 (A,50) → 恢复 30。记录存在 DB 中，重启后仍然有效。

设备友好名称写入 `audio_devices` 表，供设置页显示；离线设备也能显示名称（FR-93）。

### 5.11 搜索（FR-68~70, NFR-6, AC-11）

- 写入：`search_fts.text = normalize(title + ' ' + artist + ' ' + album_artist + ' ' + album)`。`normalize` = NFKC（统一全角/半角英数，把半角片假名转为全角）+ `toLowerCase` + 合并空白。专辑和艺术家行同样处理。
- 查询：渲染端输入去抖 `SEARCH_DEBOUNCE_MS = 120` → `search:query {q}` → Main 端：
  - `nq = normalize(q)`，按空白拆成多个词（AND 关系）。
  - 每个词转义 `%`、`_` 后，生成 `text LIKE '%' || ? || '%'`。FTS5 trigram 对 ≥ 3 字符的 LIKE 模式会使用索引；少于 3 字符（如 `米津`）时退化为扫描 FTS 内容表，约 1.2 万行，耗时 < 30 ms。
  - 每组取 `SEARCH_LIMIT_PER_GROUP = 50`，再 JOIN 回 albums、tracks。返回 `{albums, artists, tracks}`，每个曲目带 `availability`。
- 渲染端按组展示结果，支持双击播放、右键 `Add to Queue` / `Play Next` / `Add to Playlist`。

### 5.12 播放列表与队列持久化（FR-60~67, FR-71~79, FR-90）

- 添加专辑时，Main 把专辑曲目展开为 TrackRef 列表，按 `sort_key` 排序后写入 entries。
- 重排时，渲染端发送新的 entryId 顺序，Main 在事务中重写 `position`。播放列表规模为千级，可以直接重写。
- 重复条目：每个 entry 有独立 id，同一 TrackRef 可以出现多次（FR-77）。
- 队列：每次变更后整表重写 `queue_items`（≤ 数千行，事务内耗时 < 20 ms）。播放位置每 5 s 写入一次 `settings.player.positionSec`，退出时再写一次。
- 退出（FR-90）：`close` → `playerService.persistOnQuit()`（读取 mpv `time-pos`，换算成曲目相对时间）→ 依次 `scanController.cancel()`（最多等待 3 s）、`mpv.quit()`、关闭 Helper 的 stdin、执行 `db.pragma('wal_checkpoint(TRUNCATE)')` 并 close → `app.quit()`。

### 5.13 IPC Contract

约定：
- invoke 返回 `{ok:true, data}` 或 `{ok:false, error:{code, message}}`。
- 通道名定义在 `src/shared/channels.js` 中，命名为 `CH_*` 常量。

**Renderer → Main（invoke）**

| Channel | Payload | Returns |
|---|---|---|
| `app:getInfo` | – | `{version, appDir, dataDir}` |
| `app:openLogsDir` | – | – （`shell.openPath(logsDir)`） |
| `dialog:pickFolder` | `{defaultPath?}` | `string|null` |
| `library:list` | – | `LibraryDto[]`（`{id, name, rootDisplay, rootMode, status:'online'|'offline', remapHint, trackCount, albumCount, lastScanAt, lastScanStatus, exclusions:[relPath]}`） |
| `library:add` | `{path, name?}` | `{library: LibraryDto, restored: boolean}`（FR-3a） |
| `library:remove` | `{libraryId}` | – （软删除，FR-3） |
| `library:setExclusions` | `{libraryId, relPaths}` | `LibraryDto` |
| `library:listSubdirs` | `{libraryId, dirRel}` | `string[]`（用于排除路径选择，库在线时实时读取） |
| `library:verifyRemap` | `{libraryId, newRoot}` | `{sampled, found, ratio, passed}` |
| `library:remap` | `{libraryId, newRoot, force}` | `{ok, verify}` |
| `library:refreshStatus` | – | `LibraryDto[]` |
| `scan:start` | `{libraryIds|null, mode:'incremental'|'full'}` | `{runId}` |
| `scan:cancel` | – | – |
| `scan:getErrors` | `{libraryId}` | `ScanErrorDto[]` |
| `browse:albums` | `{libraryId?, sort:'title'|'artist'|'year'|'added', dir}` | `AlbumDto[]`（`{id, title, albumArtist, year, coverHash, trackCount, isSingle, libraryId, available}`；渲染端根据 `coverHash` 和所选档位拼出 `fzimg://thumb/<size>/<hash>`） |
| `browse:album` | `{albumId}` | `{album, tracks: TrackDto[], coverSource}` |
| `browse:artists` | `{libraryId?}` | `[{name, albumCount, trackCount}]` |
| `browse:artistAlbums` | `{name, libraryId?}` | `AlbumDto[]` |
| `browse:tracks` | `{libraryId?, sort}` | `TrackDto[]`（`{id, ref, title, artist, album, albumId, durationSec, format, isCue, availability}`） |
| `browse:folder` | `{libraryId, dirRel}` | `{dirs:[name], tracks:TrackDto[]}` |
| `track:details` | `{trackId}` | `{...TrackDto, absPath, relPath, codec, sampleRate, bitDepth, channels, bitrate, cue:{cuePath, startSec, endSec, encodingUsed}|null}` |
| `search:query` | `{q}` | `{albums, artists, tracks}` |
| `cue:preview` | `{libraryId, cueRelPath, encoding}` | `{text, trackTitles}` |
| `cue:setEncoding` | `{libraryId, cueRelPath, encoding|null}` | `{runId}`（null = 清除覆盖） |
| `playlist:list` | – | `[{id, name, entryCount, updatedAt}]` |
| `playlist:create` | `{name}` | `{id}` |
| `playlist:rename` | `{id, name}` | – |
| `playlist:delete` | `{id}` | – |
| `playlist:entries` | `{id}` | `[{entryId, ref, title, artist, album, durationSec, availability:'available'|'offline'|'missing', trackId|null}]` |
| `playlist:add` | `{id, refs?:TrackRef[], albumIds?:number[]}` | – |
| `playlist:removeEntries` | `{id, entryIds}` | – |
| `playlist:reorder` | `{id, entryIds}` | – |
| `queue:get` | – | `{items:[...entry-like], currentIndex}` |
| `queue:replace` | `{refs|albumId|playlistId, startIndex}` | – （同时开始播放，FR-60） |
| `queue:append` | `{refs|albumId}` | – |
| `queue:insertNext` | `{refs|albumId}` | – |
| `queue:remove` | `{indices}` | – |
| `queue:move` | `{from, to}` | – |
| `queue:clear` | – | – |
| `queue:saveAsPlaylist` | `{name}` | `{playlistId}` |
| `player:play` | `{queueIndex?}` | – |
| `player:pause` / `player:toggle` / `player:stop` / `player:next` / `player:prev` | – | – |
| `player:seek` | `{positionSec}`（曲目相对） | – |
| `player:setVolume` | `{volume: 0..100}` | – |
| `player:setMute` | `{muted}` | – |
| `player:setRepeat` | `{mode:'off'|'all'|'one'}` | – |
| `player:setShuffle` | `{enabled}` | – |
| `player:getState` | – | `PlayerState` |
| `audio:listDevices` | – | `[{id, name, isDefault, available}]` |
| `audio:setOutput` | `{followDefault, deviceId|null}` | – |
| `settings:getAll` | – | `object` |
| `settings:set` | `{key, value}` | – |
| `cover:original` | `{albumId}` | `{url:'fzimg://full/<id>', available}` |

**Main → Renderer（send）**

| Channel | Payload |
|---|---|
| `library:statusChanged` | `LibraryDto[]` |
| `library:dataChanged` | `{libraryIds}`（渲染端让相关缓存失效） |
| `scan:progress` | `{runId, libraryId, phase:'walk'|'diff'|'parse'|'remove'|'group'|'covers'|'search', done, total, currentDir}` |
| `scan:finished` | `{runId, status, added, modified, removed, errorCount}` |
| `player:state` | `PlayerState = {status:'playing'|'paused'|'stopped', currentIndex, track:TrackDto|null, positionSec, durationSec, volume, muted, repeat, shuffle, artworkDataUrl?}`（位置更新 4 Hz） |
| `player:error` | `{ref, title, reason:'offline'|'missing'|'decode'}` |
| `queue:changed` | `{items, currentIndex}` |
| `playlist:changed` | `{ids}` |
| `audio:devicesChanged` | `[{id, name, isDefault, available}]` |
| `audio:volumeRestored` | `{volume, deviceName, systemVolume}` |
| `toast` | `{level:'info'|'warn'|'error', message}`（如自动重映射通知、跳过提示） |

**Scanner ↔ Main（utilityProcess parentPort）**
- Main → Scanner：`{type:'start', dbFile, dataDir, libraries:[{id, root, excludes}], mode, onlyDirs?}`，`{type:'cancel'}`
- Scanner → Main：`{type:'progress', ...}`，`{type:'log', level, msg}`，`{type:'finished', ...}`，`{type:'fatal', message}`

### 5.14 Renderer 视图

- 布局：
  - 左侧 Sidebar：`Albums`、`Artists`、`Tracks`、`Folders`、`Playlists`（列表）、`Libraries`、`Settings`，另有 LibraryFilter 下拉框（FR-49）。
  - 顶部 SearchBox。
  - 底部 PlayerBar：当前曲目、封面、时间、SeekBar、控制按钮、VolumeControl、循环/随机。
  - 右侧可折叠 QueuePanel。
- AlbumGrid：
  - 根据容器宽度和 `ALBUM_CARD_WIDTH` 计算列数，用 `useVirtualizer` 按行虚拟化，`overscan=3`。
  - `<img loading="lazy" decoding="async" src="fzimg://thumb/<320|512>/<hash>">`，按 devicePixelRatio 选档（§5.5）。
  - 1000 张专辑时 DOM 中只有可见行（NFR-5）。
- TrackTable：行高固定为 `TRACK_ROW_HEIGHT = 32`，用 `useVirtualizer` 虚拟化。排序在 Main 端用 SQL 完成，渲染端只负责展示。
- 不可用状态：曲目行和播放列表条目根据 `availability` 加上 `track-row--offline` / `track-row--missing` 类名，并显示 IconOffline / IconMissing（FR-7/78）。
- 错误查看：ScanErrorsView 按库列出失败文件和原因。CUE 相关条目带 `Change Encoding` 按钮，打开 ModalCueEncoding。
- 详情：ModalTrackDetails（FR-40）；ModalCoverViewer（FR-43）。
- 字体：CSS `font-family: "Segoe UI", "Yu Gothic UI", "Microsoft YaHei UI", "Meiryo", sans-serif;`（NFR-16）。

## 6. Error Handling

- **启动致命错误**：
  - 不可写 → FR-83 的英文对话框，然后退出。
  - DB 打不开或迁移失败 → 对话框 `Fortizzimo could not open its database at "<path>": <reason>`，然后退出。不自动删除数据库。
  - mpv.exe 或 Helper 缺失 → 主界面仍可启动；播放或设备功能禁用，并显示持久 toast。
- **服务层**：抛出 `AppError(code, message, details)`。code 是 `src/shared/constants.js` 中的 `ERR_*` 常量：
  - `ERR_LIBRARY_OVERLAP`
  - `ERR_LIBRARY_OFFLINE`
  - `ERR_PATH_NOT_FOUND`
  - `ERR_REMAP_VERIFY_FAILED`
  - `ERR_SCAN_RUNNING`
  - `ERR_TRACK_UNAVAILABLE`
  - `ERR_MPV_UNAVAILABLE`
  - `ERR_HELPER_UNAVAILABLE`
  - `ERR_INVALID_ARGUMENT`
  - `ERR_INTERNAL`
  
  IPC 包装层把异常序列化为 `{code, message}`；未知异常统一为 `ERR_INTERNAL`，并把完整 stack 写入 main.log。渲染端 `api/fz.js` 抛出 `FzError`，由调用方决定显示 toast 还是模态框。
- **扫描**：单个文件的错误 → 写入 `scan_errors` 和 scan.log，然后继续（FR-18）。Scanner 进程崩溃 → Main 收到 `exit` 事件，把 run 标为 `failed`，toast `Scan stopped unexpectedly. See logs.`；已提交的目录数据保持一致。
- **播放**：不可用或解码失败 → 跳过，toast + playback.log（FR-59）；从不弹出阻塞对话框。mpv 进程退出 → 自动重启，状态置为 paused。
- **Helper**：退出后指数退避重启，最多 5 次。不可用期间：设备列表退化为 mpv 的 `audio-device-list`，音量记忆暂停，自动重映射暂停，驱动器监测退化为 Main 端每 10 s 用 `fs.stat` 探测离线库根。
- **IPC 输入校验**：每个 handler 检查参数类型和范围；路径参数必须是绝对路径，并且（除 pickFolder 的结果外）只接受已知库内的路径。
- **日志**：以下内容记入日志：扫描摘要、单文件错误、重映射结果、设备切换、播放失败、子进程重启、未捕获异常（`process.on('uncaughtException')`、渲染进程 `render-process-gone`）。
- **只读保证**（NFR-9）：代码中只有 `data/` 下会调用写 API。由 `src/main/fsGuard.js` 提供 `assertInsideDataDir(path)`，所有写文件入口都调用它。

## 7. Testing Strategy

**框架**：
- Vitest 3：单元测试和集成测试，运行在 **Electron 自带的 Node** 上：设置 `ELECTRON_RUN_AS_NODE=1`，用 `electron` 可执行文件运行 `node_modules/vitest/vitest.mjs`。
  - better-sqlite3 只按 Electron ABI 编译一次（`postinstall: electron-builder install-app-deps`），测试和应用共用同一份二进制，不需要 rebuild，也不需要切换 ABI。
  - sharp 依赖 N-API，与 ABI 无关，同样可用。
  - Vitest 的 `pool` 设为 `forks`，子进程会继承 `ELECTRON_RUN_AS_NODE` 和 `process.execPath`（即 electron.exe）。
  - 调试时在 VS Code 的 launch 配置中设置 `runtimeExecutable = node_modules/.bin/electron` 和 `env.ELECTRON_RUN_AS_NODE=1`。
- Playwright `_electron`：冒烟 e2e。

**单元测试**（`test/unit`，目标：纯逻辑模块行覆盖率 ≥ 85%）：
- `cueParser`：引号与无引号、多 FILE、缺少 INDEX 01、INDEX 00、REM 字段、帧数换算。
- `encodingDetect`：由 iconv-lite 在测试中现场把日文/中文样本编码为 SJIS、GBK、Big5、UTF-8 BOM、UTF-16LE BOM、ASCII，断言识别结果；另测 GBK 与 SJIS 的易混样本。
- `legacyText`：Latin-1 误解码样本的还原；纯拉丁文本不被误改。
- `cueResolver`：原名、换扩展名、唯一整轨、全部失败；多 CUE 竞争，按 FR-29 的三级顺序覆盖：乱码副本、FILE 未全部解析或曲目数不完整、文件名排序。
- `trackBuilder`：start/end/duration 计算；被 CUE 引用的文件不产生 `sub_index=0`；字段回退顺序；HTOA（第 1 首 INDEX 01 > 0）不生成曲目。
- `albumGrouper`：
  - 标签分组、CD1/CD2 合并、自然排序。
  - `isAlbumDir` 的 R1~R4 每条规则单独命中；库根不适用 R2/R3；在“都不满足”的边界上取值（1 个文件、恰好 50% 有序号）。
  - 单曲隔离（`米津玄师+-+Lemon.flac`，以及同目录多个无标签散文件）。
  - 合辑规则 FR-36a：命中；单一艺术家不命中；已有 album_artist 不命中；CD1/CD2 兄弟碟片目录作为一个单元判定。
- `libraryService` 移除/恢复（内存 SQLite + 假 helper）：软删除后播放列表条目为 missing；以相同卷序列号 + 卷内相对路径重新添加时恢复原 ID，排除路径和 CUE 编码覆盖仍在；扫描后条目恢复为 available；序列号不同或相对路径不同时创建新库；多个已移除行命中时取最新的一行。
- `thumbnailer`：两档输出尺寸正确；小图不放大；相同内容去重。
- `runPlanner`：相邻 CUE 合并、跨文件不合并、`repeat one`、shuffle 下的 locate 边界。
- `queueService`：insertNext、move、remove 对 currentIndex 的影响，随机顺序生成。
- `remapService.verify` 和 `autoRemapOffline`：注入假的 helper 和 fs，覆盖唯一匹配、多匹配、容量不一致、抽样不足、`app_volume` 模式。
- `volumeMemoryService`：AC-18 序列、去抖、自动恢复不回写。
- `textNormalize`：全角/半角、大小写、半角假名。
- `searchRepo`：内存 SQLite 中 `Lemon`/`lemon`/`米津`（2 字符）/`ｌｅｍｏｎ`。

**集成测试**（`test/integration`）：
- 夹具生成：`scripts/make-fixtures.js` 调用 `D:\tools\ffmpeg\bin\ffmpeg.exe`（可用 `FFMPEG_PATH` 覆盖），在 `test/.fixtures/` 生成一个小型音乐库：
  - 带标签的 mp3 和 flac；
  - 3 段不同频率正弦波拼成的整轨 flac，配 SJIS、GBK、UTF-8 BOM 三份 CUE（其中一份写 `x.wav`）；
  - 内嵌 cover 的文件、`cover.jpg`、`itunes/` 排除目录、`.mid`/`.txt` 干扰文件、长路径与日文路径。
  
  夹具不纳入 git。
- 用 Scanner 模块直接对夹具库跑全量和增量扫描（直接调用编排函数，不启动 utilityProcess），断言 tracks、albums、covers、scan_errors；然后删除或新增目录再做增量扫描，断言 playlist entries 显示为 missing 并能恢复（AC-1~4, 7, 10）。
- mpv 精度测试（需要 `vendor/mpv/mpv.exe`；缺失时跳过）：
  - 用 `--ao=null` 加载正弦波整轨，用 `runPlanner` 播放第 3 首，在 `file-loaded` / `playback-restart` 后读取 `time-pos`，断言与 start 的误差 ≤ 50 ms。
  - 断言 run 内 `time-pos` 越过边界时触发了曲目切换，且 `playlist-pos` 没有变化（证明是连续解码，AC-5）。
- Helper 协议测试：启动真实的 Helper，执行 `ping`、`getVolumeInfo(test dir)`、`listAudioDevices`（只断言返回结构）。

**E2E 冒烟**（`test/e2e`，Playwright）：
- 用临时的 `FORTIZZIMO_APP_DIR` 启动应用，添加夹具库并扫描，然后验证：
  - 专辑墙显示；
  - 搜索 `米津`；
  - 创建播放列表 → 重启 → 播放列表仍在；
  - 通过 IPC **手动**把库 remap 到 `subst` 盘符，验证可用（AC-8）。`subst` 盘与原盘卷序列号相同，不能用来测试自动重映射；自动重映射只在手工验收 AC-16 中测试。

**难以自动化的部分 → 手工验收清单** `test/manual/acceptance.md`：
- AC-13：用 Process Monitor 过滤 Fortizzimo.exe、mpv.exe、FortizzimoHelper.exe 的写操作。白名单是 Windows 自身因媒体会话（SMTC）和音频会话产生的写入，例如 `HKCU\Software\Microsoft\Internet Explorer\LowRegistry\Audio\PolicyConfig\PropertyStore` 下的每应用音量记录。清单中列出白名单路径；白名单以外的任何写入都判定为失败。同时确认运行过程中没有出现 Windows 系统通知。
- AC-14：Program Files 和只读目录。
- AC-15：单实例。
- AC-16：在磁盘管理中改盘符。
- AC-17、AC-18：音频设备。
- SMTC 浮层。
- NFR-1/2/3/4 性能测量：在 `G:\music` 上运行，读取 scan.log 中各阶段的耗时（Scanner 每个阶段都记录耗时）。

**命令**：

```
npm test                 # ELECTRON_RUN_AS_NODE=1 electron vitest run (unit + integration, mpv/helper 依赖缺失则 skip)
npm run test:unit        # 同上，限定 test/unit
npm run test:integration # 同上，限定 test/integration
npm run test:e2e         # npm run build && playwright test
npm run fixtures         # node scripts/make-fixtures.js
```

## 8. Project Structure

```
Fortizzimo/
  package.json
  electron.vite.config.js
  electron-builder.yml
  vitest.config.js
  playwright.config.js
  .gitignore                      # node_modules, out, dist, .devapp, vendor/mpv/*.exe, test/.fixtures
  vendor/
    mpv/                          # mpv.exe (+ d3dcompiler 等无需), README.md 记录版本与 sha256
  helper/
    FortizzimoHelper/
      FortizzimoHelper.csproj     # net8.0-windows, PublishAot=true, InvariantGlobalization
      Program.cs
      JsonLineChannel.cs
      CoreAudioInterop.cs
      AudioService.cs
      VolumeService.cs
      DeviceWatcher.cs
  scripts/
    build-helper.js               # dotnet publish -c Release -r win-x64 -o vendor/helper
    make-fixtures.js
    verify-vendor.js              # 校验 vendor/mpv 与 vendor/helper 存在及哈希
  src/
    shared/
      constants.js                # 全部常量 UPPER_SNAKE_CASE（扩展名表、阈值、尺寸、ERR_*）
      channels.js                 # IPC 通道名常量与白名单
      textNormalize.js
      trackRef.js                 # relKey(), refEquals(), refToString()
      naturalSort.js
      pathUtil.js                 # toRelPath, toRelKey, joinLibPath, longPathPrefix
    main/
      index.js
      bootstrap/appPaths.js
      bootstrap/writableCheck.js
      bootstrap/singleInstance.js
      log/logger.js
      fsGuard.js
      db/connection.js
      db/migrate.js
      db/migrations/001_init.sql
      db/repos/libraryRepo.js
      db/repos/browseRepo.js
      db/repos/searchRepo.js
      db/repos/playlistRepo.js
      db/repos/queueRepo.js
      db/repos/settingsRepo.js
      db/repos/volumeMemoryRepo.js
      db/repos/cueRepo.js
      db/repos/scanRepo.js
      library/libraryService.js
      library/volumeIdentity.js
      library/remapService.js
      library/driveMonitor.js
      scan/scanController.js
      player/mpvClient.js
      player/runPlanner.js
      player/queueService.js
      player/playerService.js
      audio/helperClient.js
      audio/audioOutputService.js
      audio/volumeMemoryService.js
      protocol/imageProtocol.js
      ipc/registerIpc.js
      window/mainWindow.js
    scanner/
      index.js
      walker.js
      changeDetector.js
      tagReader.js
      legacyText.js
      encodingDetect.js
      cjkFrequency.js             # 常用字表（打分用）
      cueParser.js
      cueResolver.js
      embeddedCue.js
      flacCuesheetBlock.js
      trackBuilder.js
      albumGrouper.js
      coverPicker.js
      thumbnailer.js
      mpvProbe.js
      dbWriter.js
    preload/
      index.js
    renderer/
      index.html
      main.jsx
      App.jsx
      api/fz.js
      stores/libraryStore.js
      stores/playerStore.js
      stores/queueStore.js
      stores/playlistStore.js
      stores/uiStore.js
      stores/scanStore.js
      views/AlbumsView.jsx
      views/AlbumDetailView.jsx
      views/ArtistsView.jsx
      views/ArtistDetailView.jsx
      views/TracksView.jsx
      views/FoldersView.jsx
      views/SearchView.jsx
      views/PlaylistView.jsx
      views/LibrariesView.jsx
      views/SettingsView.jsx
      views/ScanErrorsView.jsx
      components/Sidebar.jsx
      components/LibraryFilter.jsx
      components/SearchBox.jsx
      components/PlayerBar.jsx
      components/SeekBar.jsx
      components/VolumeControl.jsx
      components/QueuePanel.jsx
      components/QueueItem.jsx
      components/AlbumGrid.jsx
      components/AlbumCard.jsx
      components/TrackTable.jsx
      components/TrackRow.jsx
      components/ContextMenu.jsx
      components/ToastHost.jsx
      components/Toast.jsx
      components/ScanProgress.jsx
      components/DeviceSelect.jsx
      components/MediaSessionBridge.jsx
      modals/ModalConfirm.jsx
      modals/ModalRemap.jsx
      modals/ModalExclusions.jsx
      modals/ModalCueEncoding.jsx
      modals/ModalTrackDetails.jsx
      modals/ModalCoverViewer.jsx
      modals/ModalPlaylistName.jsx
      modals/ModalAddToPlaylist.jsx
      icons/IconPlay.jsx ... (每个图标一个文件)
      styles/base.css layout.css player.css grid.css table.css modal.css toast.css
      assets/silence.wav
      assets/placeholder-cover.svg
  test/
    unit/  integration/  e2e/  manual/acceptance.md
    .fixtures/                    # 生成，不入库
```

**构建与打包**（`electron-builder.yml` 要点）：
- `appId: app.fortizzimo`，`productName: Fortizzimo`，`directories.output: dist`
- `win.target: [dir, zip]`，`arch: x64`。不使用 `nsis` 和 `portable` target。
- `asar: true`；`asarUnpack: ['**/node_modules/better-sqlite3/**', '**/node_modules/sharp/**', '**/node_modules/@img/**']`
- `extraResources`：`vendor/mpv → mpv`，`vendor/helper → helper`。运行时路径为 `process.resourcesPath/mpv/mpv.exe`；开发模式下为 `<repo>/vendor/...`。
- `npmRebuild: true`（为 Electron ABI 重建 better-sqlite3；sharp 使用预编译包）。
- 不注册文件关联、协议和开机启动，不写注册表。
- 产物：`dist/win-unpacked/` → 压缩为 `Fortizzimo-<ver>-win-x64.zip`。解压后的目录就是 `<app-dir>`，数据写在 `<app-dir>/data/`。

**脚本**（`package.json`）：

```
"dev":            "electron-vite dev"            # FORTIZZIMO_APP_DIR 默认 .devapp
"build":          "electron-vite build"
"build:helper":   "node scripts/build-helper.js"
"dist":           "npm run build:helper && node scripts/verify-vendor.js && electron-vite build && electron-builder --win dir zip"
"postinstall":    "electron-builder install-app-deps"
"test":             "cross-env ELECTRON_RUN_AS_NODE=1 electron node_modules/vitest/vitest.mjs run"
"test:unit":        "cross-env ELECTRON_RUN_AS_NODE=1 electron node_modules/vitest/vitest.mjs run test/unit"
"test:integration": "cross-env ELECTRON_RUN_AS_NODE=1 electron node_modules/vitest/vitest.mjs run test/integration"
"test:e2e": "npm run build && playwright test", "fixtures": "node scripts/make-fixtures.js"
```

`postinstall` 会把 better-sqlite3 重建为 Electron ABI。应用和测试都使用这一份二进制，因为测试同样跑在 Electron 的 Node 上，所以不存在 ABI 切换。`vitest.config.js` 中设置 `pool: 'forks'`；globalSetup 检查 `process.versions.electron`，未定义时直接报错，提示改用 `npm test` 运行。

### 需求追溯表

| 需求组 | 设计组件 |
|---|---|
| FR-1~5, FR-49 | libraryService, libraryRepo, LibrariesView, ModalExclusions, LibraryFilter, `library:*` IPC |
| FR-3, FR-3a | 软删除 `libraries.removed_at`，`findRemovedByIdentity`（卷序列号 + `vol_rel_key`），§5.2a |
| FR-6~8, AC-9 | libraryService.refreshStatus, driveMonitor, availability 计算（§4.2） |
| FR-9~12, NFR-8, AC-8 | remapService, 相对键模型（§4.2/4.3），ModalRemap |
| FR-86~89, AC-16 | Helper VolumeService/DeviceWatcher, volumeIdentity, remapService.autoRemapOffline, `app_volume` 模式 |
| FR-13~21, FR-14a, NFR-1/2/4, AC-1, AC-10 | Scanner（walker/changeDetector/dbWriter，tagReader → mpvProbe 回退），scanController，ScanProgress，ScanErrorsView |
| FR-22~30, AC-2~4 | encodingDetect, cueParser, cueResolver, embeddedCue, flacCuesheetBlock, trackBuilder, cue_encoding_overrides, ModalCueEncoding |
| FR-31/32/58, AC-5 | runPlanner run 合并，playerService seek 换算 |
| FR-33~40, FR-36a, AC-6 | tagReader, legacyText, albumGrouper（isAlbumDir R1~R4、applyCompilationRule），ModalTrackDetails |
| FR-41~43, AC-7, NFR-12 | coverPicker, thumbnailer（320/512 两档），covers 表, fzimg 协议（按 DPI 选档）, ModalCoverViewer |
| FR-44~48, NFR-5 | browseRepo, AlbumGrid/TrackTable（虚拟化），各 View |
| FR-50~57, FR-59, NFR-7 | playerService, mpvClient, queueService, PlayerBar, MediaSessionBridge |
| FR-60~67, FR-90 | queueService, queueRepo, settings player.*, persistOnQuit |
| FR-91~93, AC-17/18 | Helper AudioService, audioOutputService, volumeMemoryService, volume_memory 表, DeviceSelect |
| FR-68~70, NFR-6, AC-11 | search_fts（trigram），textNormalize，searchRepo，SearchView |
| FR-71~79 | playlistRepo, 稳定键 LEFT JOIN, PlaylistView, ModalPlaylistName/AddToPlaylist |
| FR-80~85, NFR-11, NFR-15, AC-12~15 | appPaths, writableCheck, singleInstance, electron-builder NSIS 按用户安装（`build/installer.nsh` 保留 `data/`）, mpv `--no-config`, 不使用系统 Notification；设备 ID 为 FR-84 允许的例外 |
| NFR-3 | 首屏只读 DB，外部进程和库状态检查异步进行，播放恢复延迟加载 |
| NFR-9 | fsGuard，mpv `--*-auto=no`，Scanner 只读 |
| NFR-10 | WAL + 每目录事务 + 取消后重组 |
| NFR-13/14 | x64 Electron + mpv（FFmpeg 解码，支持高采样率），mpvProbe 回退 |
| NFR-16 | 全部 UI 文案为英文常量，CJK 字体栈 |
| NFR-17 | logger 分 scope 轮转，`app:openLogsDir` |

### 风险与缓解

| 风险 | 缓解 |
|---|---|
| Chromium 在 `setPath` 之前或之外向 `%APPDATA%` 写入（如 Crashpad、GPU 缓存） | appPaths 作为第一个求值的模块；同时重定向 crashDumps、sessionData 和 disk-cache-dir；把 Process Monitor 检查列入发布检查清单（AC-13） |
| 系统 toast 或 SMTC 由 Windows 自己写注册表（如 Notifications Settings、PolicyConfig 每应用音量） | 不使用 Electron Notification，自动重映射通知用应用内 toast；SMTC/音频会话引起的系统写入属于 OS 行为，按 AC-13 列入白名单（§7 手工验收清单） |
| mediaSession 依赖静音 audio 保活；artwork 可能无法加载 | 用 data URL 提供 artwork；回退方案为 Helper 内的 WinRT SMTC，改动范围见 §5.7 |
| 专辑目录启发式误判（目录中混放无标签单曲和无序号整专） | 规则限定在没有 album 标签的文件；R1~R4 各有单元测试；误判时用户可通过补标签或播放列表规避（V1 不提供手动合并） |
| 软删除库的数据残留 | 移除时删除该库的 files/tracks/albums/扫描记录和未引用封面，只保留库行、排除路径和 CUE 编码覆盖（体积可忽略） |
| mpv `end=` 截止不够精确，或单曲加载时 hr-seek 起点偏差 | 同一文件内的相邻曲目走 run 合并，不依赖 `end`；用集成测试测量起点误差；APE 文件 seek 较慢时启用 `--demuxer-max-back-bytes` 等缓存 |
| music-metadata 不支持 TAK 等格式 | mpvProbe 回退，按文件计时，只用于少数文件 |
| 机械盘随机寻道导致扫描超时 | 按目录顺序处理，IO 并发 2，跳过封面块读取，缩略图每张专辑只读一张源图 |
| better-sqlite3 / sharp 原生模块与 Electron ABI 不匹配 | `install-app-deps` + asarUnpack；把 dist 冒烟测试列入发布检查清单 |
| NativeAOT 下 COM 回调的线程与生命周期问题 | 回调对象常驻持有，事件放入 Channel 后由单一写线程输出；Helper 可独立重启，主程序可降级运行 |
| mpv 设备名与 Core Audio ID 映射规则随版本变化 | 用 GUID 后缀匹配，失败时回退到 `auto` 并记录日志；锁定 mpv 版本 |
| 长路径（>260）在 mpv 中打不开 | 加 `\\?\` 前缀；夹具中包含长路径用例 |
| 编码打分在极短 CUE 上误判 | 合并全部字段文本后再打分；提供手动覆盖（FR-24） |

## 9. Open Design Questions — Resolved Decisions

原有的设计问题均已由用户确认，现记录为已决事项。

| # | 议题 | 决定 | 设计落点 |
|---|---|---|---|
| D-1 | 合辑归类 | 采纳 FR-36a：同一目录单元内，专辑名相同、艺术家各不相同、都没有专辑艺术家的曲目，album_artist 记为 `Various Artists`；兄弟碟片目录合并为一个单元判定 | §5.4 `applyCompilationRule` |
| D-2 | FR-35 / FR-37 取舍 | 采纳“像专辑目录”启发式，并精确定义为 R1（含 CUE）/ R2（碟片目录）/ R3（`Artist - Album` 目录名）/ R4（≥ 2 个音频文件且 ≥ 50% 有曲目号）；库根不适用 R2/R3；不满足的无 album 标签文件各自成为单曲 | §5.4 `isAlbumDir` |
| D-3 | 移除库与恢复 | 移除改为软删除（`removed_at`），保留 ID、卷身份、排除路径和 CUE 编码覆盖；播放列表和队列条目显示为 missing；重新添加时按卷序列号 + 卷内相对路径恢复原 ID，扫描后条目自动恢复（FR-3/3a） | §4.1 `libraries`，§5.2a |
| D-4 | SMTC 实现 | 首选 Chromium `navigator.mediaSession` + 循环播放的静音 `<audio>`；Helper 内的 WinRT SMTC 作为文档化回退，V1 不实现 | §2，§5.7 |
| D-5 | 缩略图尺寸 | 同时生成 320 px 和 512 px 两档，渲染端按 `ALBUM_CARD_WIDTH × devicePixelRatio` 选档（FR-42） | §4.1 `covers`，§5.2 covers 阶段，§5.5 |
| D-6 | 测试运行时 | Vitest 在 Electron 的 Node 上运行（`ELECTRON_RUN_AS_NODE=1`），不做 ABI 重编译 | §2，§7，§8 scripts |

**当前未决问题**：无。
