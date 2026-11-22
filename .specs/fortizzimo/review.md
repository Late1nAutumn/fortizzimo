# Review: Fortizzimo

## Summary
整体实现完整度高：便携引导、稳定引用模型（`library_id + rel_key + sub_index`）、CUE run 合并 gapless、软删除/按卷恢复、自动重映射、音量记忆都按设计落地，代码结构清晰。主要问题集中在播放状态机对“播放中修改队列”的处理（会导致自动续播中断，且存在时序竞争），以及几个 UI/扫描层面的真实缺陷（专辑墙双击无法播放、解析失败的文件永不重试且从报告中消失）。计数：0 blockers，4 majors，14 minors。

## A. Requirement Coverage
- **FR-50（播放/暂停/停止）：** Partial。UI 中没有 Stop 按钮，`player.stop()` 只在 `src/renderer/components/MediaSessionBridge.jsx:52`（SMTC）被调用；`IconStop.jsx` 已存在但未使用。`src/renderer/components/PlayerBar.jsx` 只有 shuffle/prev/play-pause/next/repeat。
- **FR-60（双击专辑播放）：** Partial。专辑墙中双击专辑卡片实际不会播放，见 C-3。曲目表双击正常。
- **FR-18（扫描后可查看失败文件列表）：** Partial。报告只取最近一次 scan run（`src/main/db/repos/scanRepo.js` `errors()`），而解析失败的文件在后续增量扫描中不会被重新解析，也就不会再次写入错误，见 C-4。
- **FR-38（按碟号、曲目号排序）：** Partial。没有碟号标签、靠 `CD1`/`CD2` 目录合并的专辑，两张碟的曲目会交错排序，见 C-5。
- **FR-63/FR-59（从队列移除、自动续播）：** Partial。移除正在播放的曲目后，当前曲目播完即停止，不再续播，见 C-1。
- **NFR-17（日志总量上限，如 50 MB）：** Partial。4 个 scope × (1 + 3 个归档) × 4 MB = 64 MB，另有 `logs/electron`，见 C-13。
- **FR-21（长路径）：** Unclear。播放（`longPathPrefix`）和 mpv 探测都做了处理，Node `fs` 会自动处理长路径；但 `src/scanner/thumbnailer.js:41` 的 `sharp(absPath)`（用于 dir_image 候选取尺寸）直接把路径交给 libvips，超过 260 字符时能否打开需实测。

其余 FR（含 FR-3/3a、FR-9~12、FR-22~32、FR-41~43、FR-86~93）从代码看均已实现。

## B. Design Consistency
- **（significant，已声明）** 每次扫描都对整个库重建 tracks/cue_sheets，并在一个大事务里写入（`src/scanner/scanCore.js:204-229`、`src/scanner/dbWriter.js:56-98`），而不是按脏目录处理。好处是跨目录 CUE 引用天然正确；代价是增量扫描即使无变化也要重写全库约 1 万行 tracks 并重建 FTS。按实现者报告的耗时，目前仍满足 NFR-2，但 `writeTracks` 期间主进程写操作（settings、queue）只能依赖 5 s 的 `busy_timeout` 排队等待。
- **（minor，未声明）** 设计中的 `changeDetector.js`、`embeddedCue.js`、`bootstrap/singleInstance.js` 没有单独成模块，逻辑分别并入了 `scanCore.js`、`tagReader.js`/`trackBuilder.js` 和 `src/main/index.js`。功能等价。
- **（minor，未声明）** `src/main/fsGuard.js` 的 `assertInsideDataDir` 从未被调用（`thumbnailer.js:27` 的 mkdir/toFile、`scanCore.js:387` 和 `app.js:219` 的删除都没有经过它）。NFR-9 的兜底防护没有生效。
- **（minor，未声明）** Helper 不可用时，设计要求设备列表退化为 mpv 的 `audio-device-list`（§6）；`src/main/audio/audioOutputService.js:22-32` 在这种情况下直接返回空列表。
- **（minor，未声明）** 移除正在播放的库时，设计要求“停止播放并跳到下一首可播放曲目”（§5.2a 第 4 步）；`playerService.onLibraryGone`（`src/main/player/playerService.js:459-462`）只停止。
- **（minor，未声明）** FR-67/§5.1 第 8 步要求启动后恢复为“暂停状态”；`playerService` 初始 `status = STOPPED`（`playerService.js:29`），SMTC 的 `playbackState` 为 `none`。位置和索引恢复正确，只是状态显示不同。
- **（minor，未声明）** `legacyText` 的修复范围比设计宽：设计只针对 ID3v1/ID3v2.3 中 encoding=0 的字段，实现对 music-metadata 返回的所有字段都尝试修复（`src/scanner/tagReader.js:36`），见 C-14。
- **（minor，偏正面）** `FILENAME_ARTIST_TITLE_RE` 要求 `-` 两侧有空白（`src/shared/constants/library.js`），比设计的 `\s*-\s*` 严格，可以避免误拆 `AC-DC.mp3` 这类文件名。建议回写到设计文档。
- **（minor，已声明）** 驱动器监测改为每 2 s 轮询 `GetLogicalDrives`；拖拽改用原生 HTML5 DnD；e2e 改为 `scripts/smoke.mjs`；没有夹具生成脚本。注意 `package.json` 中的 `"fixtures": "node scripts/make-fixtures.js"` 仍然指向一个不存在的文件。

## C. Defects

1. **Severity:** major
   **Location:** `src/main/player/playerService.js:238-268`（关键行 255）
   **Issue:** `replan()` 一开始就删除了预取条目，但在 `it.fileKey !== cur.fileKey` 或 `it.missing` 时直接 `return`，没有调用 `prefetchNext()`。场景：正在播放队列第 3 首（普通文件），用户在 QueuePanel 中移除第 3 首。`queue.remove` 把 `currentIndex` 指向原第 4 首（另一个文件），`replan` 删掉预取后提前返回。被移除的曲目继续播完，收到 `end-file eof` 时 `prefetchEntryId == null`，进入 `stopState()`，播放停止，不再续播。另外，`idx` 是在 `await mpv.getProperty('playlist')` 之后才读取的（第 253 行）；这段等待期间如果有 `time-pos` 事件，会按旧的 `entry.items[].queueIndex` 调用 `setCurrentIndex`，从而把 `currentIndex` 改成编辑后已经错位的值。
   **Suggested fix:** 在 `replan` 的同步部分先保存 `idx`/`it`。当前项已经换成另一个文件时，或者立即 `loadAt(idx)`，或者至少在所有分支上都执行 `prefetchNext()`。

2. **Severity:** major（取决于时序，未复现）
   **Location:** `src/main/player/playerService.js:189-235, 238-268`；`src/main/app.js:334-337`
   **Issue:** `QUEUE_REPLACE` 先调用 `queue.replace()`，这会同步触发 `changed`，进而异步启动 `replan()`；随后又调用 `player.play()`，进入 `loadAt()`。两者并发执行，而 `replan`/`prefetchNext` 只在开头检查 `generation`，每次 `await` 之后都不再检查。可能的序列（同一 CUE 整轨、repeat=all，或队列中该专辑后面还有曲目）如下：`replan` 中的 `prefetchNext` 先发出 `loadfile append`；`loadAt` 随后发出 `loadfile replace`，把这条预取条目一起清掉；而 `prefetchEntryId` 却被设成了已经不存在的 id。之后 `loadAt` 自己的 `prefetchNext()` 和 `file-loaded` 都因为 `prefetchEntryId != null` 直接返回。run 结束时，`end-file eof` 和 `idle` 分支都因为 `prefetchEntryId != null` 不执行 `stopState`，播放器停在 `playing` 状态但没有声音，也不前进。另外，mpv 新版本是否还会发出 `idle` 事件不确定（该事件已被标记为 deprecated），这一兜底分支可能根本不会触发。
   **Suggested fix:** 让 `replan`/`prefetchNext` 在每次 `await` 之后都检查进入时保存的 `generation` 和 `curEntryId`；`loadAt` 递增 generation 时同时重置 `prefetching`；`queue.replace` 后紧接着会 `play` 时，跳过 `replan`（例如在事件中带 `{replaced:true}`）；在 `end-file` 中确认 `prefetchEntryId` 确实还在 mpv 的 playlist 中。

3. **Severity:** major
   **Location:** `src/renderer/components/AlbumCard.jsx:22-23`
   **Issue:** 卡片的 `onClick` 会立即调用 `navigate(ALBUM_DETAIL)`。双击时，第一次单击就会切换视图并卸载 AlbumsView，第二次点击落在详情页上，卡片的 `onDoubleClick` 不会触发。结果是 FR-60 要求的“双击专辑播放”在专辑墙上不可用，只能用悬停时出现的播放按钮或右键菜单 `Play` 绕过。
   **Suggested fix:** 单击时只选中卡片，通过播放按钮或 Enter 进入详情；或者用约 250 ms 的单击延迟来区分单击和双击。

4. **Severity:** major
   **Location:** `src/scanner/scanCore.js:127-129, 204-209`；`src/main/db/repos/scanRepo.js` `errors()`
   **Issue:** 读取失败的文件会被写成 `parse_status='error'`，并且被排除在 tracks 之外。之后的增量扫描只看 size/mtime，所以这类文件永远不会被重新解析。在 USB 机械盘上，瞬时 I/O 错误或超时并不少见，一次偶发失败就会让文件长期从库中消失。同时扫描报告只显示最近一次 run 的错误，下一次增量扫描后这些文件也会从报告中消失（FR-18）。只有 Full Rescan 才能恢复，而用户无从得知需要这样做。
   **Suggested fix:** 在 diff 阶段把 `ex.parse_status === 'error'` 视为 changed，让它们重新解析；或者在 `scan:getErrors` 中额外合并当前 `files.parse_status='error'` 的文件及其 `error_message`。

5. **Severity:** minor
   **Location:** `src/scanner/trackBuilder.js:20-27, 93, 248`
   **Issue:** `sort_key` 中的碟号取 `discNo || 1`。CD1/CD2 两个目录按专辑键合并（FR-36）但都没有 disc 标签时（常见于整轨 + CUE、没有 `REM DISCNUMBER` 的情况），两张碟都按 001 排序，曲目会交错成 1-01、2-01、1-02……
   **Suggested fix:** disc 缺失且所在目录名匹配 `DISC_DIR_RE` 时，从目录名中解析碟号作为回退。

6. **Severity:** minor
   **Location:** `src/scanner/albumGrouper.js:56-65`；`src/scanner/trackBuilder.js:33, 259-262`
   **Issue:** (a) CUE 曲目没有 `TITLE` 时，`inferFallback` 会用整轨音频文件的主文件名（如 `CDImage`）作为标题，导致整张专辑所有曲目同名；第 261 行的 `Track NN` 回退对 CUE 曲目永远执行不到。文件名如果匹配 `Artist - Album`，还会被拆成 artist/title。(b) 库根目录含 `.cue` 时命中 R1，但根目录在 `buildDirContexts` 中的 `name` 为 `''`，导致根目录下无 album 标签的曲目（包括散放的单曲）专辑名都变成空字符串，并被合并成一张无名专辑。
   **Suggested fix:** 对 `subIndex > 0` 的曲目跳过文件名回退，直接使用 `Track NN`；根目录的 `albumNameSource` 改用库根目录名，或者让根目录不参与 R1 命名。

7. **Severity:** minor
   **Location:** `src/scanner/cueParser.js:122`
   **Issue:** 遇到非 AUDIO 的 `TRACK nn MODE1/2352`（混合模式 CD）时，代码直接 `break`，`curTrack` 为 null。紧随其后的 `TITLE`/`PERFORMER` 会被当作专辑级字段，覆盖 `sheet.title`/`sheet.performer`。
   **Suggested fix:** 用一个 `skipTrack` 标志吸收该 TRACK 下的子命令，直到遇到下一个 TRACK/FILE。

8. **Severity:** minor
   **Location:** `src/main/library/libraryService.js:52-58`；`src/main/library/remapService.js:71-90`
   **Issue:** 启动时 USB 机械盘可能还在起转，`fs.stat` 超过 2 s 就会被判为离线。随后 `autoRemapOffline` 在同一盘符上找到序列号相同的卷，`newRoot` 与当前根相同，于是执行 remap，并弹出 `Library "music" remapped: G:\music -> G:\music`。这条通知是误报。
   **Suggested fix:** 在 `autoRemapOffline` 中，如果 `newRoot` 与 `resolveRoot(lib)` 相同（不区分大小写），只把库标为在线，不发 toast。

9. **Severity:** minor
   **Location:** `src/main/library/remapService.js:42-54`；`src/main/library/libraryService.js:85-100`
   **Issue:** (a) Helper 不可用时 `volumeFields()` 返回的 `serial/capacity` 为 null，`remap` 会用 null 覆盖原有的 `vol_serial`/`vol_capacity`，之后 FR-3a 恢复和 FR-87 自动重映射对这个库都失效。(b) `force` remap 不检查 newRoot 是否存在或是否为目录，却直接 `setStatus(online:true)`。
   **Suggested fix:** 卷信息取不到时保留原有的 `vol_*` 字段；remap 前先 `stat(newRoot)`，确认是目录。

10. **Severity:** minor
    **Location:** `src/main/app.js:202-209`
    **Issue:** `LIBRARY_ADD` 命中已移除的库时，库已经恢复，但随后的 `scanController.start()` 如果遇到扫描正在进行，会抛出 `ERR_SCAN_RUNNING`，导致整个 IPC 返回失败。渲染端显示错误，并且不会执行 `useLibraryStore.load()`（`LibrariesView.jsx:24`），实际上库已经恢复，只是没有扫描。
    **Suggested fix:** 对 `start` 单独 try/catch，失败时 toast 提示稍后扫描，然后仍然返回 `{library, restored}`。

11. **Severity:** minor
    **Location:** `src/main/app.js:229, 284-292`；`src/main/library/libraryService.js:151-157`
    **Issue:** `library:listSubdirs` 的 `dirRel` 和 `cue:preview` 的 `cueRelPath` 都没有校验，`../..` 可以列出或读取库外任意目录和文件（cue:preview 会返回前 4 KB 文本）。渲染端开了 sandbox，也不加载远程内容，所以实际风险低，但不符合设计 §6 “只接受已知库内路径”的要求。
    **Suggested fix:** 解析后用 `isSameOrInside(root, abs)` 校验。

12. **Severity:** minor
    **Location:** `src/renderer/components/SeekBar.jsx:24-32`
    **Issue:** 只在 `onMouseUp`/`onKeyUp` 时提交 seek。拖动时如果在 input 外松开鼠标，`drag` 状态会一直保留，进度条冻结在拖动位置，不再跟随播放。
    **Suggested fix:** 改用 `onPointerUp` 配合 `setPointerCapture`，或者在 `onChange` 之后用 `onPointerCancel`/`blur` 兜底提交。

13. **Severity:** minor
    **Location:** `src/main/log/logger.js:22-31`；`src/shared/constants/app.js:11-18`
    **Issue:** 4 个 scope（多了一个 audio）× 4 个文件 × 4 MB = 64 MB，超出 NFR-17 约 50 MB 的上限；`logs/electron` 也没有纳入计算。
    **Suggested fix:** 把 `LOG_MAX_BYTES` 降到 3 MB，或者把归档数减到 2。

14. **Severity:** minor（Unclear）
    **Location:** `src/scanner/tagReader.js:36`；`src/scanner/legacyText.js:27-45`
    **Issue:** 所有码点 ≤ 0xFF 且含高位字符的字段都会尝试按 CJK 编码重新解码。真正的欧洲语言标签（如 `Björk`、`Guðmundsdóttir`）的 Latin-1 字节，在 GBK 下也可能解出合法汉字，比如 `ö` 和后面的 ASCII 字母可以组成一个 GBK 双字节字符。是否会被替换取决于 `REPAIR_MIN_SCORE` 打分，有单元测试覆盖了“纯拉丁不被改动”，但样本有限，需要用真实欧语标签实测。
    **Suggested fix:** 按设计收窄范围：只处理 ID3v1 和 ID3v2.3/2.2 中 encoding=0 的帧（可通过 music-metadata 的 `native` 判断）。

15. **Severity:** minor
    **Location:** `src/main/player/playerService.js:90-104`；`src/main/player/queueService.js:42-44, 134-141`；`src/renderer/components/QueuePanel.jsx:44`
    **Issue:** `nextIndex` 每次调用都会新建长度为 n 的 order 数组并做 `indexOf`，`findPlayable` 最多循环 n 次，整体是 O(n²)；每跳过一首还会发一次 toast 和一次 `player:error`。在 Tracks 视图双击会把全库约 1 万首放进队列，如果库离线，会产生约 1 万次 IPC 和 toast，并发生 1e8 级别的计算。QueuePanel 也没有做虚拟化，1 万个条目会直接渲染出 1 万个 DOM 节点。
    **Suggested fix:** 缓存 order 和它的反向索引；同一次播放请求中跳过多首时，合并成一条 toast；QueuePanel 改用 `useVirtualizer`。

16. **Severity:** minor
    **Location:** `src/main/scan/scanController.js:36-52`；`src/main/app.js:397-414`
    **Issue:** (a) 子进程发出 `finished` 后，`state` 已经清空，但 `child` 要等到 `exit` 才会置 null，这期间发起新扫描会报 `ERR_SCAN_RUNNING`。(b) 退出时 `waitIdle` 最多等 3 s，之后就 `db.close()`；如果扫描进程在那之后才退出且没有发 finished，`exit` 回调中的 `scanRepo.markRunningAsFailed()` 会对已关闭的 DB 抛异常（只会进入 uncaught 日志）。
    **Suggested fix:** 收到 finished 后立即释放 `child` 引用，或者让 `isRunning` 依据 `state` 判断；`exit` 回调中检查是否正在退出。

17. **Severity:** minor
    **Location:** `src/scanner/scanCore.js:231-237`
    **Issue:** 增量扫描只把 `primary_dir_key ∈ dirtyDirs` 的专辑重置为需要重新选封面。在多碟专辑（primary_dir 是 `CD1`）的父目录新增 `cover.jpg`，或者在 `scans/` 子目录中增删图片，都不会触发重新选封面，只能靠 Full Rescan。
    **Suggested fix:** 对每个脏目录，也把以该目录为父目录的碟片目录，以及该目录的父目录（当它是 scans/artwork 等封面子目录时）一并加入重置集合。

18. **Severity:** minor
    **Location:** `src/main/app.js:455-457`
    **Issue:** Helper 重启后只重新执行了 `audioOut.init()`，没有调用 `updateVolumeContext(false)`，所以音量记忆的 ctx 一直停留在重启前的设备和系统音量上，直到下一次设备或音量事件。
    **Suggested fix:** 在 `restarted` 回调中补上 `updateVolumeContext(false)`。

## D. Quality Observations
- Helper 的请求循环是单线程的（`helper/FortizzimoHelper/Program.cs:21`）。对正在起转的机械盘调用 `getVolumeInfo` 可能阻塞数秒，期间 `getDeviceVolume` 等请求都要排队，容易触发 8 s 超时。可以考虑把卷相关的请求放到单独的线程处理。
- `browseRepo.trackByRef` 每次调用都会重新 `db.prepare`（`src/main/db/repos/browseRepo.js:137-144`），而 `playerService.getState()` 以 4 Hz 的频率调用它。建议把 statement 提到工厂函数里只准备一次，`albums`/`tracks` 等查询同理。
- `browseRepo.folder` 中的 `prefix.replace(/[%_]/g, (c) => c)` 是空操作（第 103 行），LIKE 实际上没有转义，靠后面的 `startsWith` 兜底才结果正确。建议删掉这行，或改用 `escapeLike` 加 `ESCAPE`。
- IPC 参数校验偏弱：`PLAYER_SET_REPEAT` 会接受任意字符串并持久化；`QUEUE_MOVE`/`QUEUE_REMOVE` 不检查类型；`PLAYLIST_RENAME` 允许空名。设计 §6 要求每个 handler 都做类型和范围检查。
- 约定“常量集中在 `src/shared/constants/`”有多处例外：`app.js` 的 `QUIT_SCAN_WAIT_MS`/`CUE_PREVIEW_BYTES`、`mainWindow.js` 的窗口尺寸、`trackBuilder.js` 的 `SORT_*_PAD`、`connection.js` 的 `BUSY_TIMEOUT_MS`、`encodingDetect.js` 的打分权重。其中打分权重放在模块内部是合理的，其余建议集中管理。这一条属于偏好与约定层面的问题。
- `scanCore.runScan` 和 `coverPhase` 都很长（各约 200 行和 100 行），每个阶段可以拆成独立函数，便于单元测试和按阶段计时。
- 测试覆盖低于设计 §7 的目标：`remapService.verify` 的多匹配、容量不一致、`app_volume` 情况，`searchRepo` 的全角半角和 2 字符查询，`textNormalize`、`thumbnailer`，以及 mpv 起点精度的集成测试都没有覆盖。`test/manual/acceptance.md`（AC-13~18 手工清单）也不存在。
- `scan:progress` 在 walk 阶段的 `total` 一直是 0（`scanCore.js:109`），渲染端无法显示百分比，只能显示文件计数。这本身合理，确认 UI 显示的是“已发现 N 个文件”即可。

## Notes
做得好、修改时应注意保留的部分：
- **稳定引用模型**：播放列表和队列只存 `(library_id, rel_key, sub_index)` 加 snap 快照，查询时现场解析（`src/main/db/repos/trackSql.js:30-52`）。重映射只改库根字段（`remapService.remap`）。软删除保留 ID、排除路径和 CUE 编码覆盖（`libraryRepo.softRemove`）。FR-3a/FR-10/FR-79 都靠这套模型自然成立。
- **gapless 的 run 合并**：`runPlanner` 是纯函数且有测试；同一整轨内的相邻 CUE 曲目只作为一个 mpv 条目，曲目切换完全由 `time-pos` + `locate` 在逻辑层完成，这是满足 AC-5 的关键。修改 C-1/C-2 时不要退化成逐曲 `loadfile`。
- **扫描的防误删**：根目录读失败时记为 `'.'`，此时跳过全部删除（`scanCore.js:135`）；walk 被取消（`walkComplete=false`）时也不做删除。这两处可以防止离线或拔盘时把整库清空。
- **引导顺序正确**：先做可写检查，失败时不调用任何 setPath 就退出；之后执行 `applyElectronPaths`，再获取单实例锁，再初始化 logger 和打开 DB（`src/main/index.js`）。
- `volumeMemoryService` 和 `queueService` 都采用依赖注入，可以脱离 Electron 做单元测试，AC-18 的推演已有测试覆盖。
- Helper 的 `JsonLineChannel` 对 stdout 串行加锁写入，COM 回调线程上的事件不会交错。
- 渲染端约定基本遵守：内联 style 只用于虚拟化定位和 CSS 变量，并有注释说明；每个 JSX 文件一个组件；`ModalXxx`/`IconXxx` 命名统一；UI 文案均为英文。
- 未实测的一点：`replan` 依赖运行时修改 `file-local-options/end` 来截短当前 run（`playerService.js:263`）。按 mpv 的实现应该会生效，建议在 mpv 精度集成测试中补一个用例确认。
