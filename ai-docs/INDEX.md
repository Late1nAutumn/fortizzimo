# Fortizzimo

## 项目
Windows 便携本地音乐播放/整理器。Electron 45 + React 19（JS，非 TS）+ mpv 子进程 + C# NativeAOT 辅助进程 + better-sqlite3。

## 目标
多库文件夹扫描 → 按专辑归类；CUE 整轨拆虚拟曲目（不切文件）；封面/标签展示；移动硬盘盘符变化可重映射；全部数据在程序目录 `data/`。

## 规范文档（改需求/架构前先读）
- `.specs/fortizzimo/requirements.md`（FR/NFR/AC 编号）
- `.specs/fortizzimo/design.md`（模块、Schema、IPC、流程）
- `docs/library-standard.md`（音乐库标准：专辑/碟/封面/编码/单曲/CUE 规则 S-*、警告码 W-*；扫描器、检查工具、整理 agent 共用。改扫描/封面/归类逻辑前必读）

## 状态
- 完成：V1 全部模块；V1.1 外观（圆角面板/主题/自绘标题栏/托盘）、乱码修复、手动分类（FR-94）；音乐库标准严格识别 + 碟封面/DISCSUBTITLE + Singles 页 + Library Health 页/CLI（FR-99f）；58 个单元/集成测试；冒烟样例库 G:\music\Lossless\anime。
- 进行中：媒体键与 Chrome 冲突（计划：关 Chromium 媒体键处理，helper 直连 SMTC；Stop 键后播放器小异常未查）。
- 待办：音乐库 metadata 整理由独立会话 music-library-cleanup 进行（工具在 D:\work\music-cleanup），Fortizzimo 只接收规则变更。ReplayGain 不做。
- 计划（未开工，等用户带整理会话的经验总结回来）：把整理工具并入 Fortizzimo，所有健康度警告移入整理工具。并入后 S-GEN-3（只读音乐库）要改写。`W-DIR-MULTI-ALBUM` 在共享目录误报的问题（多曲专辑与单曲混放）留到那时再处理，现在不改。

## 关键决策（已定，不要重评）
- mpv 用子进程 + 命名管道 JSON IPC，不用 libmpv：免 Electron ABI 原生模块，崩溃隔离。
- CUE gapless：同文件相邻 CUE 曲目合并成一个 mpv 条目（runPlanner），切曲由 time-pos 逻辑完成；队列变化改 `file-local-options/end`。
- 跳转防卡（机械硬盘）：mpv 把当前整文件读进内存（`MPV_CACHE_*_BYTES` 前后各 256 MiB）；`playerService.seek` 最新目标优先，不排队；SeekBar 松手后停在目标直到 mpv 报到附近位置。
- 等待读盘提示：`playerService.isWaiting()` 随播放状态推送 `waiting`。点歌先切界面再检查文件（`resolving`，期间的暂停/跳转先记下，加载时生效），`loading` 到 mpv `playback-restart` 为止，断流看 `core-idle`，暂停时跳转看 `seeking`。渲染端用 `useHeldFor` 延迟 300 ms / 5 s 显示。
- 分类拖拽：drop 只读 dataTransfer，实际改动经 `afterDrag`（renderer/util/dragSession.js）等 dragend 后执行；否则刷新会在拖拽未结束时卸载源卡片，Windows 上之后所有拖拽变禁止符号直到重启（推断，未复现）。
- 歌曲列表多选/框选在 `useTrackSelection`（全部 TrackTable 共用），按 `trackKey` 记选中（歌单行用 entryId，允许重复曲目）。框选与拖拽按起点区分：歌名或已选中的行=拖拽，其余=框选。拖拽中的源行由 `rangeExtractor` 保持挂载，防止虚拟列表滚动卸载它。拖到侧边栏歌单=追加，拖到歌单区空白处=新建。
- 歌单顺序存 `playlists.position`（侧边栏拖拽，`usePlaylistOrder`，落点按整个列表元素算）；`playlist:setOrder` = 歌单之间的顺序，`playlist:reorder` = 歌单内歌曲的顺序。
- 缩略图按 EXIF 方向转正（sharp `autoOrient`）。缩略图生成逻辑变了就提 `THUMB_VERSION`：covers.thumb_version 低于它的，在封面阶段遇到时原地重建（同 hash 同路径）；配合迁移把 cover_checked 置 0。
- 专辑网格/列表：设置 `ui.albumLayout`（libraryStore.albumLayout），Albums 页和 Categories 专辑模式共用。卡片和列表行的点击/多选/拖拽/右键统一在 `useAlbumItem`、`useCategoryItem`，改交互只改 hook。Uncategorized 为空时隐藏，选中的回退到第一个顶层分类。
- 版本号：发布版本在 `build/version.json` 的 `next`，`npm run dist`（scripts/dist.js）用它打包（electron-builder `-c.extraMetadata.version`），成功后第三位 +1。`package.json` 的 version 固定 1.0.0，不随打包变（用户定：与 package 分离）。
- 分类树默认全展开：store 只记 `collapsed`；表头有全部展开/折叠按钮，树空白处右键也有。
- Scan Rules 页（Libraries 标题栏进入）：规则文本是 `docs/library-standard.md?raw` 打包进来，不另存副本；流程图和 Mermaid 文本都由 `renderer/content/scanFlow.js` 生成。**改扫描逻辑（scanCore / coverPicker / trackBuilder / albumGrouper）时同步改 scanFlow.js**。复制走主进程 `CH.APP_COPY_TEXT`（electron clipboard）。
- 播放列表/队列存稳定键 `(library_id, rel_key, sub_index)`，查询时 JOIN；重映射只改 libraries 根字段。
- 库移除=软删除（removed_at），按卷序列号+卷内相对路径恢复原 ID。
- 盘符识别：卷序列号+容量；同程序卷的库用 `app_volume` 模式。
- 扫描器在 utilityProcess，自开 DB 连接；曲目每次按全库从 files 缓存重建（files 缓存标签与 CUE 解码文本 `cue_text`），只对变更文件读盘。
- 测试跑在 Electron 的 Node（`ELECTRON_RUN_AS_NODE=1`），better-sqlite3 只编 Electron ABI。
- 分发=仅 NSIS 安装程序（`npm run dist` → `dist/Fortizzimo-Setup-<ver>.exe`），不出 zip；禁用 `portable` target（会解压到 temp，破坏便携）。
- 安装程序强制按用户安装、不提权（Program Files 不可写会让启动检查失败）；`build/installer.nsh` 用 `customRemoveFiles` 替换默认的 `RMDir /r $INSTDIR`，否则升级（会先静默跑旧卸载程序）也会删掉 `data/`。
- 界面依赖（react 等）放 devDependencies，由 Vite 打包，不进 asar。
- 标题栏：`titleBarStyle: 'hidden'` + `titleBarOverlay`（系统画窗口按钮，保留贴靠布局），主题切换时渲染进程读 CSS 变量后经 IPC 调 `setTitleBarOverlay` 改色。
- 配色：曲库区用主题 token（`styles/themes.css` 按 `data-theme`）；播放栏/队列加 `.np-zone` 类，局部把 `--bg*` 重指向近黑色 `--np-*`，组件 CSS 不用分两套。
- 关闭按钮默认隐藏到托盘（设置可关）；`win.on('close')` 永远 preventDefault，由 app 决定 hide 或 shutdown。
- 任务栏悬浮预览：只用 Electron 原生 API（`setThumbarButtons` 上一首/播放暂停/下一首 + `setThumbnailToolTip` 曲目 + `setThumbnailClip` 裁到播放栏左侧 now-playing 区）；不自绘缩略图（需原生 DWM 代码）。按钮图标主进程用 sharp 从与渲染端相同的 SVG path 生成；clip 只裁 now-playing 文字（不含封面，裁得越小 Windows 缩得越少）。**坑**：Electron 只在首次 `ThumbBarAddButtons` 后置标志、之后只 Update；任务栏按钮重建（首次显示、隐藏到托盘再显示）后按钮丢失。绕法：hook `TaskbarButtonCreated`，由 helper 向本窗口 PostMessage `TaskbarCreated`，触发 Electron 的 RestoreThumbarButtons。托盘保持原生菜单（用户决定不做弹窗）。
- 图标源 `build/icons/icon.svg` → `node scripts/build-icons.js`（需 Electron Node 跑 sharp）生成 `build/icon.ico`；exe 嵌图标靠 `signExecutable: false`（不能用 `signAndEditExecutable: false`，那会连资源编辑一起跳过）。
- 文件夹视图（FR-48）已删除，不要恢复。
- 用户手工分类 `category_albums` 按 `(library_id, group_key)` 存，不用 `albums.id`（每次扫描重建）；改归类规则会让这类数据失联（旧行保留，规则回退即恢复）。
- 改标签读取/文本修复逻辑时把 `SCAN_PARSER_VERSION` +1，下次扫描强制重读全部文件（files 表缓存的是解码后的标签）。
- 专辑身份 = 专辑艺人+专辑名（不含路径）；同目录单元同名、艺人不一致记 Various Artists。不从目录名推断专辑名、不合并碟后缀专辑（docs/library-standard.md S-GEN-2、S-DISC-5）。
- 单曲 = 只有无 ALBUM 的曲目（S-SGL-1，用户 2026-12-20 定；一曲专辑照样进专辑列表，regroup 不再按曲目数设 is_single）。体检里单曲和一曲专辑同等对待（共享目录不报 W-DIR-MULTI-ALBUM、不查曲号）。单曲：不进 Albums/Artists/Uncategorized，在 Singles 页；仍是 albums 行，所以可归分类。
- 程序内不做手动换封面（用户 2026-12-29 要求移除）：封面只由文件/标签决定，改文件后重新扫描。
- 封面只认 cover/folder/front 标准名（`coverPicker.standardCovers`）；有 `AlbumArt*.jpg` 的目录其 Folder.jpg 视为 WMP 生成而忽略（Node 读不到隐藏属性）。兜底 S-COV-9（`soleImage`）：非共享目录（专辑根/碟目录/独占单曲目录）只有一张图时任意名都当封面，排在内嵌封面之后；不按名字/尺寸过滤——用户会按标准整理库，兜底宁宽，错误交给检查报告。改封面规则用迁移重置 `cover_checked`，不要提 SCAN_PARSER_VERSION（会重读全部标签）。碟封面存 `disc_covers`，与专辑封面相同则不存；孤儿封面清理要同时排除 disc_covers 引用。共享目录里的专辑另可用 `ALBUM` 同名图片（`albumNameImages`，排在曲名同名图片后），单曲不查这一级。
- 视频不入库（S-GEN-5）：按内容判（music-metadata `format.hasVideo`），不按扩展名；mp4/wma 保留在 `AUDIO_EXTENSIONS`。视频文件行保留为 `parse_status='video'`（避免每次重读），track 构建只取 `ok`。要让已入库文件重读，用迁移把 `mtime_ms` 置 -1，不提 SCAN_PARSER_VERSION。视频文件不报健康警告（用户定）。
- 检查规则只在 `src/checker/healthCheck.js`（纯函数，输入 `healthRepo.loadHealthData` 的行）；Health 页按需计算不落库。CLI `--check` 扫描到 `data/check-<pid>` 临时库再检查，入口在 `src/main/index.js`（单实例锁之前）。改扫描/检查规则须同步 `docs/library-standard.md`。
- 主进程与渲染进程共用的纯函数放 `src/shared/`（如 `categoryTree.js`）。
- 视图切换会卸载组件：要跨导航保留的状态用 `hooks/useSessionState`（会话内），滚动位置用 `hooks/useScrollMemory`（ViewHost 提供作用域，数据就绪后才恢复）。
- 全部重置在 `main/db/resetData.js`（表清单按外键子表在前）；新增用户数据表时要加进清单。重置后用 `app.relaunch()` 重启，而不是逐个清各服务的内存状态。
- 音质分级/文案只在 `src/shared/quality.js`；曲目 DTO 统一经 `trackSql.js` 的 `TRACK_COLS`/`toTrackDto`，播放器的当前曲目另在 `playerService.currentTrackDto` 拼。

## 用户偏好
- 音乐库方针：程序严格识别、不猜，只报警告；由用户/agent 把源文件改到符合标准。
- 代码/UI 文案英文；ai-docs 与对话中文。
- 先说明理解与方案，批准后再写代码。
- React 约定：CSS 走 className（运行时值用 CSS 变量）、常量在 `src/shared/constants/`、一个 JSX 文件一个渲染组件、弹窗 `ModalXxx`、图标 `IconXxx` SVG 组件、禁 emoji。
- git：自动 commit + push（项目 CLAUDE.md `git-mode: auto`）。

## 子文档（按需读）
- pitfalls.md — 改 mpv 探测、helper 构建、CUE 解析、打包前读
