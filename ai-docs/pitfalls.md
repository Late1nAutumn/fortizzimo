# 踩过的坑

- mpv 探测（mpvProbe）：改 `--msg-level` 会吞掉 `--term-playing-msg` 输出 → 保持默认级别，靠 FZPROBE 标记过滤 stdout；`--length` 太短（0.01）也不输出；必须先去掉 `\r` 再解析。用 `mpv.com`（控制台版），`mpv.exe` 管道无输出。字段分隔用 `\t`（控制字符参数在 Windows 被破坏）。
- NativeAOT helper 构建：ILCompiler 找链接器要调 vswhere.exe，默认不在 PATH → `scripts/build-helper.js` 已把 VS Installer 目录加入 PATH。
- better-sqlite3 在事务里 `.iterate()` 时再执行其它语句会报 "connection is busy" → 用 `.all()`。
- CUE "gaps appended"（EAC 每轨一文件）：TRACK 在上一 FILE 给 INDEX 00，INDEX 01 出现在下一 FILE 行之后 → 解析器把未完成曲目带到新 FILE。
- 部分 TAK（旧 codec type 0）FFmpeg 无法解码 → 扫描报错属正常。
- registerSchemesAsPrivileged 必须在 ready 前，放在 `src/main/index.js` 引导里；`app.setPath` 必须在 `requestSingleInstanceLock` 之前。
- tanstack virtual 列表上方有 header 时要设 `scrollMargin`，且 `getTotalSize()` 已扣除 margin，translateY 用 `row.start - margin`。
- music-metadata 把 WAV 的 RIFF INFO 报成 tag type `exif` 并按 win1252 解码，0x81/0x8D/0x8F/0x90/0x9D 会丢 → `scanner/riffInfo.js` 自己读 LIST/INFO 原始字节再检测编码。
- GBK 与 EUC-JP 码位重叠，打分常把 GBK 判成 EUC-JP（'恋'→'禅'）→ `isStructurallyEuc` 结构检查不过的 EUC 候选直接淘汰。
- 用 bash heredoc / python 字符串写 JS 时反斜杠会被吃掉 → 含反斜杠的代码用 Write/Edit 工具写；SQL LIKE 的 ESCAPE 用 `!` 避开反斜杠。
- PowerShell `Set-Content -Encoding utf8` 会写 BOM → 不用它写项目文件。
