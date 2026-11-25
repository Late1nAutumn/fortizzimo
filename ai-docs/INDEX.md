# Fortizzimo

## 项目
Windows 便携本地音乐播放/整理器。Electron 45 + React 19（JS，非 TS）+ mpv 子进程 + C# NativeAOT 辅助进程 + better-sqlite3。

## 目标
多库文件夹扫描 → 按专辑归类；CUE 整轨拆虚拟曲目（不切文件）；封面/标签展示；移动硬盘盘符变化可重映射；全部数据在程序目录 `data/`。

## 规范文档（改需求/架构前先读）
- `.specs/fortizzimo/requirements.md`（FR/NFR/AC 编号）
- `.specs/fortizzimo/design.md`（模块、Schema、IPC、流程）

## 状态
- 完成：V1 全部模块；V1.1 外观（圆角面板/主题/自绘标题栏/托盘）、同目录同名专辑合并、乱码修复、封面排序与手动换封面、手动分类（FR-94）；48 个单元/集成测试；冒烟样例库 G:\music\Lossless\anime。
- 进行中：媒体键与 Chrome 冲突（计划：关 Chromium 媒体键处理，helper 直连 SMTC；Stop 键后播放器小异常未查）。
- 待办：后续版本—专辑缺失信息提示；ReplayGain 不做。

## 关键决策（已定，不要重评）
- mpv 用子进程 + 命名管道 JSON IPC，不用 libmpv：免 Electron ABI 原生模块，崩溃隔离。
- CUE gapless：同文件相邻 CUE 曲目合并成一个 mpv 条目（runPlanner），切曲由 time-pos 逻辑完成；队列变化改 `file-local-options/end`。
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
- 图标源 `build/icons/icon.svg` → `node scripts/build-icons.js`（需 Electron Node 跑 sharp）生成 `build/icon.ico`；exe 嵌图标靠 `signExecutable: false`（不能用 `signAndEditExecutable: false`，那会连资源编辑一起跳过）。
- 文件夹视图（FR-48）已删除，不要恢复。
- 用户手选数据（封面覆盖 `cover_overrides`、分类 `category_albums`）按 `(library_id, group_key)` 存，不用 `albums.id`（每次扫描重建）；改归类规则会让这类数据失联（旧行保留，规则回退即恢复）。
- 改标签读取/文本修复逻辑时把 `SCAN_PARSER_VERSION` +1，下次扫描强制重读全部文件（files 表缓存的是解码后的标签）。
- 专辑归类以“目录单元”为界：同单元同名=一张专辑（艺人不一致记 Various Artists），跨目录仍按 专辑艺人+专辑名。
- 一首曲目的专辑：Albums 视图和 Uncategorized 都不显示。
- 主进程与渲染进程共用的纯函数放 `src/shared/`（如 `categoryTree.js`）。
- 视图切换会卸载组件：要跨导航保留的状态用 `hooks/useSessionState`（会话内），滚动位置用 `hooks/useScrollMemory`（ViewHost 提供作用域，数据就绪后才恢复）。
- 全部重置在 `main/db/resetData.js`（表清单按外键子表在前）；新增用户数据表时要加进清单。重置后用 `app.relaunch()` 重启，而不是逐个清各服务的内存状态。
- 音质分级/文案只在 `src/shared/quality.js`；曲目 DTO 统一经 `trackSql.js` 的 `TRACK_COLS`/`toTrackDto`，播放器的当前曲目另在 `playerService.currentTrackDto` 拼。

## 用户偏好
- 代码/UI 文案英文；ai-docs 与对话中文。
- 先说明理解与方案，批准后再写代码。
- React 约定：CSS 走 className（运行时值用 CSS 变量）、常量在 `src/shared/constants/`、一个 JSX 文件一个渲染组件、弹窗 `ModalXxx`、图标 `IconXxx` SVG 组件、禁 emoji。
- git：只 stage 不 commit，commit message 草稿写 `.git/COMMIT_DRAFT.md`。

## 子文档（按需读）
- pitfalls.md — 改 mpv 探测、helper 构建、CUE 解析、打包前读
