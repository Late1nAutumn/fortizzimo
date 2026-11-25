# 手动分类（Categories）— 需求与设计

> 状态：已实现（V1.1）。requirements.md 4.y 节引用本文件。

## 1. 需求

### 1.1 目标
用户自建多层分类树（类似 `G:\music` 下按字母、系列整理的文件夹结构），把专辑放进分类；选中某个分类时，列出该分类及其所有子分类里的曲目。分类与磁盘目录无关，不移动、不改写任何文件。

### 1.2 功能需求
- FR-94：边栏新增 **Categories** 入口，进入分类视图。
- FR-94a：分类可多层嵌套，层数不限。用户可以：
  - 新建顶层分类，或在某分类下新建子分类；
  - 重命名、删除分类；
  - 拖动分类调整顺序，或把它拖进另一个分类，改变层级。
  - 同级分类可以重名，顺序由用户手动决定（新建的排在末尾）。
- FR-94b：一张专辑最多属于一个分类（也可以不属于任何分类）。把专辑放进新的分类，等于从原分类移出。
- FR-94c：把专辑放进分类的方式：
  - 在任意视图（Albums、Artists、搜索结果、分类视图）右键专辑，选 **Move to Category…**，弹出分类选择框（可在框里直接新建分类）；
  - 在分类视图中，把专辑卡片拖到分类树的节点上；支持 Ctrl/Shift 多选后一起拖。
  - 右键菜单另有 **Remove from Category**。
- FR-94d：分类树顶部固定显示一个虚拟节点 **Uncategorized**，带计数，列出尚未归类的专辑，方便逐个整理。只有一首曲目的专辑不列入（与 Albums 视图一致，FR-36c），但仍可通过右键归类。把专辑拖到 Uncategorized 上等于移出分类。
- FR-94e：每个分类节点显示其子树内的专辑总数。
- FR-94f：选中分类时，右侧默认显示曲目列表，包含该分类及全部子分类的曲目。
  - 排序：先按子分类在树中的顺序（深度优先），再按专辑排序（专辑艺人、专辑名），最后按碟号、曲号。
  - 列表上方显示分类路径（面包屑）、专辑数、曲目数、总时长，以及 Play、Shuffle、Add to Queue 按钮。
  - 可切换为专辑网格显示（Tracks / Albums），专辑网格里同样可以拖动、右键归类。Uncategorized 节点默认显示专辑网格。
- FR-94g：浏览分类不影响当前播放队列。点播放（行内播放按钮、双击、Play 按钮）时，才用当前显示的列表替换队列。
- FR-94h：删除分类前弹出确认框，说明会一并删除多少个子分类、多少张专辑会变为未归类。删除后这些专辑回到 Uncategorized，曲目文件不受影响。
- FR-94i：分类视图同样遵守顶部的库筛选（只看某个库）；库离线时，曲目照常列出并显示为不可用，与其他视图一致。
- FR-94j：归类关系在以下情况下保留：重新扫描、盘符重映射，以及移除库后再加回（按 FR-3a 恢复原库 ID）。专辑因标签修改而改名，或因归类规则变化而拆分、合并时，归类可能丢失；旧记录不删，若专辑恢复原样会自动重新出现。
- FR-94k：分类数据与其他数据一样存放在 `data/` 内（FR-80）。

### 1.3 不做（本版）
- 一张专辑属于多个分类、按曲目（而非专辑）归类。
- 从磁盘目录结构自动生成分类树（用户已明确不需要）。
- 分类树内搜索。

## 2. 设计

### 2.1 专辑的稳定标识
- 专辑在每次扫描后重建，`albums.id` 不稳定，所以归类关系用 `(library_id, group_key)` 作为键，与 `albums` 表的唯一键一致。
- 查询时通过 JOIN 关联到当前的 `albums` 行；关联不上的记录保留，但不显示。
- 依赖：本功能在“同目录同名专辑不再按艺人拆分”这项归类修复（见第 3 节）之后实现，避免修复改变 `group_key`，导致归类失效。

### 2.2 Schema（迁移 `003_categories.js`）
```sql
CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  parent_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL,          -- 同级排序，从 0 起连续
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_categories_parent ON categories(parent_id, position);

CREATE TABLE category_albums (
  library_id INTEGER NOT NULL,         -- 不加外键：库软删除后记录仍需保留
  group_key TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (library_id, group_key)  -- 保证一张专辑只属于一个分类（FR-94b）
);
CREATE INDEX idx_category_albums_cat ON category_albums(category_id);
```
- 删除分类依靠 `ON DELETE CASCADE` 级联删除子分类和归类记录，专辑自然变为未归类（FR-94h）。
- 移动分类时检测环：目标父节点不能是它自己或它的后代。

### 2.3 主进程
- 新增 `db/repos/categoryRepo.js`：
  - `tree()`：返回全部节点及每个节点子树内的专辑数（递归 CTE，并按当前库筛选、只计在库专辑）；另含 Uncategorized 计数。
  - `create(parentId, name)`、`rename(id, name)`、`move(id, newParentId, index)`、`remove(id)`、`removalImpact(id)`（统计将删除的子分类数和受影响的专辑数）。
  - `assign(albumIds, categoryId|null)`：把 albumId 转成 `(library_id, group_key)` 后执行 upsert，传 null 表示移出分类。
  - `albums(categoryId|UNCATEGORIZED, libraryId)`、`tracks(categoryId, libraryId)`：后者用递归 CTE 取子树，并按 FR-94f 排序（每个节点带树中先序序号）。
- IPC（`category:*`）：
  - `tree`、`create`、`rename`、`move`、`delete`、`deleteImpact`、`assign`、`albums`、`tracks`；
  - 事件 `category:changed`。
  - 参数用 `ipc/validate.js` 校验。
- 播放：复用 `queue:replace({refs})`，由渲染进程传入当前列表的引用，不新增队列来源。

### 2.4 渲染进程
- `VIEW.CATEGORIES` → `CategoriesView`，左右分栏：
  - 左栏 `CategoryTree`（固定 260px）：节点组件 `CategoryNode`（递归）、`CategoryUncategorized`，支持展开/折叠（方向键）、选中、右键菜单、F2 重命名、拖放（节点上下 1/4 为插到前/后，中间为放入）。选中、展开状态存在 `categoryStore`，不落库。
  - 右栏：头部 `CategoryHeader` 加内容区，内容为 `TrackTable`（加专辑列）或 `AlbumGrid`（复用现有组件，多选与拖动在 AlbumCard 上扩展）。
- 弹窗：
  - `ModalMoveToCategory`：树形选择，加“New Category”；
  - `ModalCategoryName`：新建 / 重命名；
  - 删除确认复用 `ModalConfirm`。
- 右键菜单：`albumMenu` 增加 Move to Category… 和 Remove from Category（后者仅在专辑已归类时出现）。
- 拖放数据格式：`application/x-fz-albums`（专辑 ID 列表），`application/x-fz-category`（分类 ID）。
- 新状态 `categoryStore`：树数据、选中节点、展开集合，订阅 `category:changed`；命令集中在 `actions/categoryActions.js`。
- 曲目列表按子分类插入分段标题（`TrackTable` 的 `sectionOf`，与多碟专辑分段共用）。
- 专辑归类后，专辑 DTO 带 `categoryId`（`browseRepo` 的 `ALBUM_COLS` 子查询），用于决定是否显示 Remove from Category。

### 2.5 测试
- 单元测试（`test/unit/categories.test.js`），覆盖：
  - 建树、移动（含环检测）、删除时的级联；
  - 归类唯一性；
  - 重新扫描后归类仍在（`group_key` 不变）；
  - 子树曲目的排序；
  - Uncategorized 计数。
- 冒烟测试：建两层分类，放入专辑，选中父分类后确认子分类曲目都已列出，并且没有改动播放队列。

## 3. 前置修复：同目录同名专辑不再按艺人拆分
- 现状：`group_key = 专辑艺人(无则曲目艺人) + 专辑名`。很多文件把每首曲目的“专辑艺人”标签写成了该曲目自己的艺人，导致同一张专辑被拆成多张。例如 STEINS;GATE OST 被拆成 Takeshi Abo / Jun Murakami / Jun Murakami, Yoshihiro Suda 三张。
- 修复：在同一个目录单元内（含 CD1/CD2 这类兄弟碟目录），专辑名相同的曲目一律合为一张专辑。
  - 这些曲目的专辑艺人一致时，沿用该专辑艺人；
  - 不一致时，统一设为 `Various Artists`。
  - 这一规则是现有 FR-36a 合辑规则的推广。
- 不同目录下的同名专辑仍按“专辑艺人 + 专辑名”判断，与现在相同。
