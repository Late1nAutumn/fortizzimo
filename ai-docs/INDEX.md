# Fortizzimo

## 项目
Windows 便携本地音乐播放/整理器。Electron 45 + React 19（JS，非 TS）+ mpv 子进程 + C# NativeAOT 辅助进程 + better-sqlite3。

## 目标
多库文件夹扫描 → 按专辑归类；CUE 整轨拆虚拟曲目（不切文件）；封面/标签展示；移动硬盘盘符变化可重映射；全部数据在程序目录 `data/`。

## 规范文档（改需求/架构前先读）
- `.specs/fortizzimo/requirements.md`（FR/NFR/AC 编号）
- `.specs/fortizzimo/design.md`（模块、Schema、IPC、流程）

## 状态
- 完成：V1 全部模块；28 个单元/集成测试；打包 `dir` 版冒烟通过（G:\music\Lossless\anime）。
- 待办：后续版本—专辑缺失信息提示、托盘、ReplayGain 不做。

## 关键决策（已定，不要重评）
- mpv 用子进程 + 命名管道 JSON IPC，不用 libmpv：免 Electron ABI 原生模块，崩溃隔离。
- CUE gapless：同文件相邻 CUE 曲目合并成一个 mpv 条目（runPlanner），切曲由 time-pos 逻辑完成；队列变化改 `file-local-options/end`。
- 播放列表/队列存稳定键 `(library_id, rel_key, sub_index)`，查询时 JOIN；重映射只改 libraries 根字段。
- 库移除=软删除（removed_at），按卷序列号+卷内相对路径恢复原 ID。
- 盘符识别：卷序列号+容量；同程序卷的库用 `app_volume` 模式。
- 扫描器在 utilityProcess，自开 DB 连接；曲目每次按全库从 files 缓存重建（files 缓存标签与 CUE 解码文本 `cue_text`），只对变更文件读盘。
- 测试跑在 Electron 的 Node（`ELECTRON_RUN_AS_NODE=1`），better-sqlite3 只编 Electron ABI。
- 打包只用 electron-builder `dir`/`zip`，禁用 `portable` target（会解压到 temp，破坏便携）。
- 界面依赖（react 等）放 devDependencies，由 Vite 打包，不进 asar。

## 用户偏好
- 代码/UI 文案英文；ai-docs 与对话中文。
- 先说明理解与方案，批准后再写代码。
- React 约定：CSS 走 className（运行时值用 CSS 变量）、常量在 `src/shared/constants/`、一个 JSX 文件一个渲染组件、弹窗 `ModalXxx`、图标 `IconXxx` SVG 组件、禁 emoji。
- git：只 stage 不 commit，commit message 草稿写 `.git/COMMIT_DRAFT.md`。

## 子文档（按需读）
- pitfalls.md — 改 mpv 探测、helper 构建、CUE 解析、打包前读
