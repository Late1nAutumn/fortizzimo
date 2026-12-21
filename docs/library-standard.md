# Fortizzimo 音乐库标准

本文档定义 Fortizzimo 能**确定识别**的音乐库格式。三方共用：

- **Fortizzimo 扫描器**：按本标准识别专辑、碟、封面；不符合标准的地方不猜，只发警告。
- **整理音乐库的 agent / 脚本**：把音乐库改到符合本标准。
- **用户**：手工整理时的依据。

约定：
- 规则编号 `S-<领域>-<序号>`，警告代码 `W-<名称>`。程序、报告、agent 均用此编号引用。
- 标签字段名使用通用名（Vorbis 风格），各格式对应关系见 §9。
- 路径分隔符写作 `/`，文件名匹配一律不区分大小写。
- “目录单元”：一个目录；若其子目录是碟目录（§3），父目录与这些碟目录合为一个单元。

---

## 1. 总原则

- **S-GEN-1** 专辑身份只由标签决定：`ALBUMARTIST` + `ALBUM`。目录名、文件名、封面图不参与判定。
- **S-GEN-2** 程序不补全、不推断专辑名和专辑艺人。缺失即报警告，由用户或 agent 修正源文件。
- **S-GEN-3** 程序只读音乐库，不改写任何文件。修正一律在源文件上进行。
- **S-GEN-4** 修改 `ALBUM` / `ALBUMARTIST`（含大小写以外的任何字符变化）会改变专辑身份，导致该专辑的分类归属和手选封面失效（§10）。
- **S-GEN-5** 音乐库只收音频。含视频流的文件（PV、MV 等）扫描时忽略，判断依据是文件内容而不是扩展名：带视频的 `.mp4` 被忽略，纯音频的 `.mp4` / `.wma` 照常收录。`.mkv`、`.wmv`、`.avi` 等视频扩展名本来就不扫描。检查报告以 `W-VIDEO-FILE`（按目录汇总）列出被忽略的视频，建议移出音乐库。

---

## 2. 目录结构

推荐结构：

```
<库根>/<分类自定>/<专辑艺人> - <专辑名>/
    01 曲名.flac
    02 曲名.flac
    cover.jpg
```

多碟：

```
<专辑目录>/
    cover.jpg            ← 专辑封面
    Disc 1/
        cover.jpg        ← 碟封面（可选）
        01 曲名.flac
    Disc 2/
        01 曲名.flac
```

单曲集中目录：

```
<库根>/singles/
    艺人 - 曲名.mp3      ← 内嵌封面
    艺人 - 曲名2.wav
    艺人 - 曲名2.jpg     ← 同名封面（§6.3）
```

- **S-DIR-1** 一个专辑目录（单元）只放一张专辑的曲目。
- **S-DIR-2** 一张专辑的全部曲目放在同一个目录单元内。
- **S-DIR-3** 可以有专门存放单曲的共享目录（§7）。共享目录里只放单曲和一曲专辑（S-SGL-3），不放多曲专辑。
- **S-DIR-4** 扫描件、歌词本等放在专辑目录的子目录中（如 `Scans/`），不参与封面选择。
- **S-DIR-5** 目录名、文件名没有强制格式；推荐 `专辑艺人 - 专辑名`、`NN 曲名`，便于人工浏览。

| 警告 | 条件 |
|---|---|
| `W-DIR-MULTI-ALBUM` | 一个目录单元内有 2 个及以上专辑或单曲，且其中有多曲专辑（单曲和一曲专辑之间不报） |
| `W-ALBUM-SPLIT-DIRS` | 同一专辑身份的曲目分布在多个目录单元 |

> 说明：`W-DIR-MULTI-ALBUM` 是“同一文件夹、同一封面却被拆成多张专辑”的直接信号，通常因为个别曲目的 `ALBUM` / `ALBUMARTIST` 写法不一致（全角/半角、多余空格、版本后缀、艺人写法不同）。

---

## 3. 多碟专辑

- **S-DISC-1** 多碟专辑：所有碟的 `ALBUM`、`ALBUMARTIST` 完全相同，用 `DISCNUMBER` 区分碟号（从 1 开始）。推荐同时写 `DISCTOTAL`。
- **S-DISC-2** 碟目录名匹配 `^(cd|disc|disk)[\s._-]*\d{1,2}\b.*$`（例：`Disc 1`、`CD2`、`disk_3 Bonus`）。推荐 `Disc N`。
- **S-DISC-3** 所有碟也可以放在同一个目录，只靠 `DISCNUMBER` 区分。此时无法放置碟封面文件（碟封面只能内嵌，§6.2）。
- **S-DISC-4** 碟副标题写在 `DISCSUBTITLE`，程序在专辑详情里作为碟分区标题显示，例如 `Disc 2 · Character Songs`。同一碟内各曲的 `DISCSUBTITLE` 必须一致。
- **S-DISC-5** 碟号不写进 `ALBUM`。`Album (Disc 1)`、`Album CD2`、`Album (Crèer disc)` 这类写法不会被合并成一张专辑。
- **S-DISC-6** 系列 / 套装中每碟想作为**独立专辑**显示时，各碟使用不同的 `ALBUM`（如 `Series OST Vol.1`、`Series OST Vol.2`），且各自 `DISCNUMBER` 为 1 或留空。需要归在一起时用程序的分类功能。
- **S-DISC-7** 同一专辑内 `(DISCNUMBER, TRACKNUMBER)` 不重复。

| 警告 | 条件 |
|---|---|
| `W-DISC-IN-TITLE` | `ALBUM` 末尾带碟标记（`disc/disk/cd + 数字`，可带括号） |
| `W-DISC-DIR-MISMATCH` | 碟目录名中的数字与曲目 `DISCNUMBER` 不一致，或碟目录内曲目缺 `DISCNUMBER` |
| `W-DISC-TRACK-DUP` | 同一专辑内 `(DISCNUMBER, TRACKNUMBER)` 重复 |
| `W-DISC-SUBTITLE-MIXED` | 同一碟内 `DISCSUBTITLE` 不一致 |

---

## 4. 专辑身份与标签

### 4.1 专辑身份

- **S-ALB-1** 专辑身份 = 规范化后的 `ALBUMARTIST` + 规范化后的 `ALBUM`。规范化：Unicode NFKC、去首尾空白、连续空白合并、不区分大小写。
- **S-ALB-2** `ALBUMARTIST` 缺失时，用曲目的 `ARTIST`。
- **S-ALB-3** 同一目录单元内 `ALBUM` 相同、但有效专辑艺人（S-ALB-2）不一致的曲目，合为一张专辑，专辑艺人记为 `Various Artists`。推荐直接把 `ALBUMARTIST` 写成 `Various Artists`。
- **S-ALB-4** 只有一首曲目的专辑仍是专辑，显示在专辑列表中（S-SGL-3）。

### 4.2 字段要求

| 字段 | 级别 | 说明 |
|---|---|---|
| `TITLE` | 必填 | 缺失时显示文件名（去扩展名） |
| `ARTIST` | 必填 | 缺失时显示 `Unknown Artist` |
| `ALBUM` | 专辑曲目必填 | 缺失即为单曲 |
| `ALBUMARTIST` | 推荐 | 合辑写 `Various Artists` |
| `TRACKNUMBER` | 专辑曲目必填 | 纯数字；`3/12` 形式可接受 |
| `DISCNUMBER` | 多碟必填 | 纯数字；`2/3` 形式可接受 |
| `DISCTOTAL` | 推荐 | |
| `DISCSUBTITLE` | 可选 | §3 |
| `DATE` | 推荐 | `YYYY` 或 `YYYY-MM-DD` |
| `GENRE` | 可选 | |

- **S-TAG-1** 一张专辑内所有曲目的 `ALBUM`、`ALBUMARTIST` 写法完全一致。`DATE` 可以不同（如合辑每首写出处的年份），专辑年份取最大值。
- **S-TAG-2** 不在 `ALBUM` 中写格式、码率、发布组等信息（如 `[FLAC]`、`(320K)`）。版本区分（如 `Remastered`、`Deluxe Edition`）可以写，但全专辑一致。
- **S-TAG-3** `TITLE` 不带曲号前缀和艺人前缀。

| 警告 | 条件 |
|---|---|
| `W-NO-ALBUM` | 曲目无 `ALBUM`，且所在目录不是单曲共享目录（目录内多数文件有曲号或文件名带曲号前缀） |
| `W-NO-TITLE` | 无 `TITLE` |
| `W-NO-ARTIST` | 无 `ARTIST` |
| `W-NO-TRACKNO` | 多曲专辑的曲目无 `TRACKNUMBER` |
| `W-ALBUM-FIELD-MIXED` | 同一专辑内 `ALBUM` 规范化后相同、原文不同（`DATE` 不同不报） |

---

## 5. 文本编码

- **S-ENC-1** 标签统一使用 Unicode：
  - MP3：ID3v2.4（UTF-8）或 ID3v2.3（UTF-16）。不使用 ID3v1。
  - FLAC / Ogg / Opus：Vorbis Comment（规范即 UTF-8）。
  - M4A：iTunes 标签（UTF-8）。
  - WMA：ASF 标签（UTF-16）。
  - WAV：不推荐用于需要标签的曲目；必须使用时写 ID3 chunk（UTF-8/UTF-16），RIFF INFO 只作兜底。
- **S-ENC-2** CUE 文件使用 UTF-8（可带 BOM）。
- **S-ENC-3** 旧式非 Unicode 文本（ID3v1、ID3v2 的 ISO-8859-1 帧、RIFF INFO、非 UTF-8 的 CUE）按系统代码页解码（简体中文系统为 GBK/CP936），并以同目录多数结果投票修正。这是兜底，不是标准。

| 警告 | 条件 |
|---|---|
| `W-LEGACY-ENCODING` | 曲目或 CUE 使用了非 Unicode 文本，且含非 ASCII 字符 |
| `W-MOJIBAKE` | 解码后仍疑似乱码（含大量 Latin-1 补充区字符、或替换字符 `U+FFFD`、或不可见控制字符如 `U+206E`） |

> 修复方式：用 Mp3tag / foobar2000 等工具按正确代码页读取后，以 Unicode 重新写入标签；CUE 另存为 UTF-8。

---

## 6. 封面

### 6.1 标准封面文件

- **S-COV-1** 标准封面文件名：`cover`、`folder`、`front`，扩展名 `jpg` / `jpeg` / `png` / `webp`，不区分大小写。
- **S-COV-2** 只有标准文件名的图片被当作封面（唯一图片兜底见 S-COV-9）。以下一律忽略：
  - 其他文件名的图片（如 `INTIR-004~5-front.jpg`、`a01.jpg`、`back.jpg`、`cd1.jpg`）；
  - 子目录中的图片（碟目录除外），如 `Scans/`、`booklet/`、`BK/`；
  - Windows Media Player 自动下载的图片：`AlbumArtSmall.jpg`、`AlbumArt_{GUID}_Large.jpg` / `_Small.jpg`；同目录存在这些文件时，该目录的 `Folder.jpg` 也视为 WMP 生成而忽略（程序无法读取文件的隐藏属性，以此判断）。
- **S-COV-3** 推荐封面：正方形，边长 ≥ 500px，JPEG 或 PNG。
- **S-COV-4** 盘面扫描（`cd1.jpg`、`disc.jpg`）、封底、侧标、歌词本**不是封面**，保留时放进 `Scans/` 等子目录。

### 6.2 专辑与碟的封面选择顺序

专辑封面，取第一个存在的：
1. 用户在程序中手选的封面；
2. 专辑目录（单元根目录）中的标准封面文件；
3. `Disc 1` 目录中的标准封面文件；
4. 专辑第一首曲目的内嵌封面（优先类型为 Front Cover 的图片）；
5. 专辑目录中的唯一图片（S-COV-9）；
6. `Disc 1` 目录中的唯一图片（S-COV-9）。

碟封面（仅多碟专辑），取第一个存在的：
1. `Disc N` 目录中的标准封面文件；
2. 该碟第一首曲目的内嵌封面；
3. `Disc N` 目录中的唯一图片（S-COV-9）。

结果与专辑封面相同时不单独显示。

都没有时，碟分区不显示单独封面。

- **S-COV-5** 同一目录有多个标准封面文件时，优先级 `cover` > `folder` > `front`，同名按扩展名 `jpg` > `jpeg` > `png` > `webp`。

### 6.3 共享目录与单曲

- **S-COV-6** 共享目录（含 2 个及以上专辑或单曲的目录单元）中的标准封面文件被忽略，因为无法确定属于哪首曲目。
- **S-COV-7** 单曲及共享目录中的一曲专辑，封面取第一个存在的：
  1. 用户手选的封面；
  2. 曲目内嵌封面；
  3. 与音频文件同名的图片（`曲名.mp3` 对应 `曲名.jpg` / `.png` / `.webp`）；
  4. 专辑（非单曲）还可用与 `ALBUM` 同名的图片（如 `Dark Passion Play.jpg`），同一专辑的几首共用一张。文件名中 `/ \ : * ? " < > |` 写成 `_`，去掉首尾空格和点；比较时按专辑身份规范化（忽略大小写、全角半角）。
- **S-COV-8** 单独占一个目录的单曲（一曲专辑单独占目录时按 §6.2 专辑顺序），该目录的标准封面文件也可使用（排在内嵌封面之后），再其次是该目录的唯一图片（S-COV-9）。

### 6.4 唯一图片兜底

- **S-COV-9** 目录不含标准封面文件、曲目也没有内嵌封面时，目录中**唯一的一张图片**（任意文件名）作为封面。条件：
  - 目录是专辑目录（单元根目录）、碟目录，或单独占一个目录的单曲所在目录；子目录（`Scans/` 等）不算；
  - 目录单元只属于一张专辑或一首单曲（共享目录不适用，同 S-COV-6）；
  - 排除 WMP 图片（S-COV-2）后只剩一张图，且扩展名为 `jpg` / `jpeg` / `png` / `webp`。
  - 不按文件名或尺寸过滤；放错或太小由检查报告提示（`W-COVER-NAME`、`W-COVER-SMALL`）。
  - 这是兜底：目录里再加一张图片，兜底即失效。整理时仍应改名为 `cover.*`。

| 警告 | 条件 |
|---|---|
| `W-NO-COVER` | 专辑或单曲按上述顺序找不到任何封面 |
| `W-COVER-NAME` | 专辑目录中有图片但没有标准封面文件；报告列出候选图片。只有一张图时（S-COV-9 兜底生效），只建议把它改名为 `cover.*` |
| `W-COVER-WMP` | 存在 WMP 生成的 `AlbumArt*.jpg`（同目录通常还有隐藏的 `Folder.jpg` 和带 `MusicBuyUrl` 的 `desktop.ini`） |
| `W-COVER-SMALL` | 选中的封面短边 < 300px |

> 修复方式：把正面封面复制或改名为 `cover.jpg`。例：`INTIR-004~5-front.jpg` → `cover.jpg`；`booklet/cover.jpg` → 复制到专辑目录根；`a01.jpg` 这类编号扫描件需要人工确认哪张是正面。

---

## 7. 单曲

- **S-SGL-1** 单曲：没有 `ALBUM` 的曲目。
- **S-SGL-2** 单曲不出现在专辑列表中；在曲目列表和程序的 “Singles” 合集中显示，可以单独加入分类。
- **S-SGL-3** 一曲专辑：有 `ALBUM` 的曲目，即使整个库里这张专辑只有这一首，也按 `ALBUMARTIST` + `ALBUM` 归为专辑，显示在专辑列表中。放在单曲共享目录里时，封面按 S-COV-7 取。
- **S-SGL-4** 单曲推荐放在单曲共享目录，封面内嵌（§6.3）。

---

## 8. CUE 整轨

- **S-CUE-1** 一个整轨音频文件配一个 CUE 文件，放在同一目录，推荐同名（`Album.flac` + `Album.cue`）。
- **S-CUE-2** CUE 中 `FILE` 指向的文件名与实际文件一致（含扩展名）。整轨转码后（如 APE → FLAC）需同步修改 `FILE`。
- **S-CUE-3** 专辑级 `TITLE` / `PERFORMER` 作为 `ALBUM` / `ALBUMARTIST`；曲目级 `TITLE` / `PERFORMER` 作为曲名 / 艺人；`REM DATE`、`REM GENRE`、`REM DISCNUMBER` 同标签含义。
- **S-CUE-4** FLAC 内嵌 cuesheet 也被识别；外部 CUE 与内嵌 cuesheet 同时存在时以外部 CUE 为准。
- **S-CUE-5** CUE 编码见 §5。
- **S-CUE-6** 多碟整轨：每碟一个整轨文件和 CUE，放在各自的碟目录中，或 CUE 中写 `REM DISCNUMBER`。

| 警告 | 条件 |
|---|---|
| `W-CUE-MISSING-FILE` | `FILE` 指向的音频不存在 |
| `W-CUE-ORPHAN-AUDIO` | 疑似整轨音频没有对应 CUE：时长 ≥ 20 分钟、是所在目录唯一的音频文件，且 `TITLE` 为空或与 `ALBUM` 相同（自带曲名的长单曲，如广播剧、DJ 混音，不报） |

---

## 9. 标签字段对照

| 本文 | ID3v2 (MP3/WAV) | Vorbis (FLAC/Ogg) | MP4 (M4A) | ASF (WMA) |
|---|---|---|---|---|
| `TITLE` | `TIT2` | `TITLE` | `©nam` | `Title` |
| `ARTIST` | `TPE1` | `ARTIST` | `©ART` | `Author` |
| `ALBUM` | `TALB` | `ALBUM` | `©alb` | `WM/AlbumTitle` |
| `ALBUMARTIST` | `TPE2` | `ALBUMARTIST` | `aART` | `WM/AlbumArtist` |
| `TRACKNUMBER` | `TRCK` | `TRACKNUMBER` | `trkn` | `WM/TrackNumber` |
| `DISCNUMBER` | `TPOS` | `DISCNUMBER` | `disk` | `WM/PartOfSet` |
| `DISCTOTAL` | `TPOS`（`n/总数`） | `DISCTOTAL` / `TOTALDISCS` | `disk`（总数） | — |
| `DISCSUBTITLE` | `TSST` | `DISCSUBTITLE` | `----:com.apple.iTunes:DISCSUBTITLE` | `WM/SetSubTitle` |
| `DATE` | `TDRC`（v2.4）/ `TYER`（v2.3） | `DATE` | `©day` | `WM/Year` |
| `GENRE` | `TCON` | `GENRE` | `©gen` | `WM/Genre` |
| 内嵌封面 | `APIC`（类型 3 = Front Cover） | `METADATA_BLOCK_PICTURE` / FLAC PICTURE 块 | `covr` | `WM/Picture` |

---

## 10. 与程序内用户数据的关系

程序中的分类归属、手选封面按“音乐库 + 专辑身份”保存。

| 修改 | 影响 |
|---|---|
| 改曲名、曲号、碟号、封面文件、编码修复（结果文字不变） | 无影响 |
| 改 `ALBUM` 或 `ALBUMARTIST`（规范化后变化） | 该专辑的分类归属、手选封面丢失，需重新设置 |
| 编码修复导致专辑名文字变化（乱码 → 正确文字） | 同上 |
| 移动目录（库内） | 无影响（身份不含路径） |
| 单曲补上 `ALBUM` 变为专辑，或删去 `ALBUM` 变为单曲 | 同上，需重新设置 |

> 批量整理建议：先修专辑名、专辑艺人和编码，再在程序里设置分类和手选封面。

---

## 11. 检查报告

程序提供只读检查，输出所有警告。两种入口共用同一套规则：

- 程序内 “Library Health” 页面：按警告代码分组显示，可导出 JSON / Markdown。
- 命令行（供 agent 使用）：扫描指定目录到临时数据库后检查，不影响程序内的音乐库。
  - 开发环境：`npm run check:cli -- <目录> [--out <文件>] [--format json|md]`（无 `--out` 时输出到标准输出）
  - 安装版：`Fortizzimo.exe --check <目录> --out <文件> [--format json|md]`（图形程序没有控制台输出，必须指定 `--out`；`--format` 缺省时按扩展名 `.md` 判断，否则为 JSON）
  - 退出码：0 成功，1 检查失败，2 参数错误；失败时输出文件内容为 `{"error": "..."}`。

JSON 结构：

```json
{
  "standardVersion": 1,
  "root": "G:/music",
  "checkedAt": "2026-11-28T12:00:00Z",
  "summary": { "W-NO-COVER": 12, "W-DISC-IN-TITLE": 3 },
  "findings": [
    {
      "code": "W-COVER-NAME",
      "rule": "S-COV-1",
      "severity": "warning",
      "path": "game/rockman/ZeroOST/REMASTERED TRACKS ROCKMAN ZERO - Telos",
      "album": "REMASTERED TRACKS ROCKMAN ZERO Telos (Crèer disc)",
      "message": "No cover.jpg / folder.jpg / front.jpg in the album folder.",
      "candidates": ["INTIR-004~5-back.jpg", "INTIR-004~5-cd1.jpg", "INTIR-004~5-front.jpg"],
      "suggestion": { "action": "copy", "from": "INTIR-004~5-front.jpg", "to": "cover.jpg" }
    }
  ]
}
```

- `path` 相对于检查根目录，`""` 表示根目录本身。
- `items`：涉及的文件或说明（最多 20 条，其余计数）；`candidates`：`W-COVER-NAME` 的候选图片，相对于专辑目录。
- `suggestion`：`action` 取值 `copy`、`rename`、`set-tag`、`delete`、`manual`；`copy` / `rename` 带 `from`、`to`（相对于 `path`），其余带 `detail` 说明。`copy` 建议来自文件名推断（如含 `front`），执行前应确认。

---

## 12. 给整理 agent 的约束

- 只修改标签和图片文件名/位置；不删除、不转码、不改名音频文件，除非用户明确要求。
- 删除文件一律移到回收站。
- 修改前先运行检查并保存报告；修改后再运行一次，确认相关警告消失、未产生新警告。
- 修改 `ALBUM` / `ALBUMARTIST` 前告知用户 §10 的影响。
- `manual` 类建议（如编号扫描件选封面、多碟/系列归属）交给用户决定，不自行判断。
