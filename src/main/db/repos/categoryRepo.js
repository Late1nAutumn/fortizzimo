import { invalidArg } from '../../errors.js';
import { preorder, subtreeIds, pathOf } from '../../../shared/categoryTree.js';
import { TRACK_COLS, toTrackDto } from './trackSql.js';
import { albumDto, ALBUM_COLS } from './browseRepo.js';

// Manual category tree (FR-94). Albums are referenced by (library_id, group_key).

export function createCategoryRepo(db, isOnline) {
  const libFilter = (alias, libraryId) => (libraryId ? ` AND ${alias}.library_id = ${Number(libraryId)}` : '');
  const activeLibs = (alias) => ` AND ${alias}.library_id IN (SELECT id FROM libraries WHERE removed_at IS NULL)`;
  // Uncategorized lists real albums only; one-track albums stay out (same rule as the Albums view).
  const uncategorizedWhere = (libraryId) =>
    `a.track_count > 1 AND NOT EXISTS (SELECT 1 FROM category_albums ca WHERE ca.library_id = a.library_id AND ca.group_key = a.group_key)
     ${libFilter('a', libraryId)}${activeLibs('a')}`;

  const nodes = () =>
    db
      .prepare('SELECT id, parent_id, name, position FROM categories')
      .all()
      .map((r) => ({ id: r.id, parentId: r.parent_id, name: r.name, position: r.position }));

  const exists = (id) => !!db.prepare('SELECT 1 FROM categories WHERE id = ?').get(id);
  const requireNode = (id) => {
    if (!exists(id)) throw invalidArg('Unknown category');
  };

  // Rewrite positions of one sibling list as 0..n-1 in the given order.
  const writeOrder = (ids) => {
    const upd = db.prepare('UPDATE categories SET position = ? WHERE id = ?');
    ids.forEach((id, i) => upd.run(i, id));
  };
  const siblingIds = (parentId, exceptId = null) =>
    db
      .prepare('SELECT id FROM categories WHERE parent_id IS ? AND id IS NOT ? ORDER BY position, id')
      .all(parentId, exceptId)
      .map((r) => r.id);

  // Category ids in pre-order, as a JSON array for json_each (its key is the order).
  const orderJson = (rootId) => JSON.stringify(subtreeIds(nodes(), rootId));

  return {
    tree({ libraryId = null } = {}) {
      const all = nodes();
      const direct = new Map(
        db
          .prepare(
            `SELECT ca.category_id AS id, count(*) AS n FROM category_albums ca
             JOIN albums a ON a.library_id = ca.library_id AND a.group_key = ca.group_key
             WHERE 1=1 ${libFilter('a', libraryId)}${activeLibs('a')} GROUP BY ca.category_id`,
          )
          .all()
          .map((r) => [r.id, r.n]),
      );
      // Subtree totals: walk pre-order backwards so children are summed before parents.
      const total = new Map(all.map((n) => [n.id, direct.get(n.id) || 0]));
      for (const { node } of preorder(all).reverse()) {
        if (node.parentId != null) total.set(node.parentId, total.get(node.parentId) + total.get(node.id));
      }
      const uncategorized = db.prepare(`SELECT count(*) AS n FROM albums a WHERE ${uncategorizedWhere(libraryId)}`).get().n;
      return {
        nodes: all.map((n) => ({ ...n, albumCount: direct.get(n.id) || 0, totalCount: total.get(n.id) })),
        uncategorized,
      };
    },

    create(parentId, name) {
      if (parentId != null) requireNode(parentId);
      const pos = siblingIds(parentId).length;
      return Number(
        db.prepare('INSERT INTO categories (parent_id, name, position, created_at) VALUES (?,?,?,?)').run(parentId, name, pos, Date.now())
          .lastInsertRowid,
      );
    },

    rename(id, name) {
      requireNode(id);
      db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(name, id);
    },

    // Move under newParentId (null = top level) at sibling index (clamped).
    move: db.transaction((id, newParentId, index) => {
      requireNode(id);
      if (newParentId != null) {
        requireNode(newParentId);
        if (subtreeIds(nodes(), id).includes(newParentId)) throw invalidArg('A category cannot be moved into itself');
      }
      const old = db.prepare('SELECT parent_id FROM categories WHERE id = ?').get(id).parent_id;
      db.prepare('UPDATE categories SET parent_id = ? WHERE id = ?').run(newParentId, id);
      if (old !== newParentId) writeOrder(siblingIds(old, id));
      const sibs = siblingIds(newParentId, id);
      sibs.splice(Math.max(0, Math.min(index, sibs.length)), 0, id);
      writeOrder(sibs);
    }),

    removalImpact(id) {
      requireNode(id);
      const ids = subtreeIds(nodes(), id);
      const albums = db
        .prepare(
          `SELECT count(*) AS n FROM category_albums ca JOIN json_each(?) o ON o.value = ca.category_id
           JOIN albums a ON a.library_id = ca.library_id AND a.group_key = ca.group_key`,
        )
        .get(JSON.stringify(ids)).n;
      return { subcategories: ids.length - 1, albums };
    },

    // Children and assignments go with it (ON DELETE CASCADE); albums become uncategorized.
    remove: db.transaction((id) => {
      requireNode(id);
      const parent = db.prepare('SELECT parent_id FROM categories WHERE id = ?').get(id).parent_id;
      db.prepare('DELETE FROM categories WHERE id = ?').run(id);
      writeOrder(siblingIds(parent));
    }),

    // categoryId null removes the albums from their category.
    assign: db.transaction((albumIds, categoryId) => {
      if (categoryId != null) requireNode(categoryId);
      const get = db.prepare('SELECT library_id, group_key FROM albums WHERE id = ?');
      const del = db.prepare('DELETE FROM category_albums WHERE library_id = ? AND group_key = ?');
      const put = db.prepare(
        `INSERT INTO category_albums (library_id, group_key, category_id, added_at) VALUES (?,?,?,?)
         ON CONFLICT (library_id, group_key) DO UPDATE SET category_id = excluded.category_id, added_at = excluded.added_at`,
      );
      const now = Date.now();
      let n = 0;
      for (const albumId of albumIds) {
        const a = get.get(albumId);
        if (!a) continue;
        if (categoryId == null) del.run(a.library_id, a.group_key);
        else put.run(a.library_id, a.group_key, categoryId, now);
        n++;
      }
      return n;
    }),

    // Albums of a category subtree (tree order, then artist / title), or the uncategorized ones.
    albums(categoryId, { libraryId = null } = {}) {
      if (categoryId == null) {
        return db
          .prepare(
            `SELECT ${ALBUM_COLS} FROM albums a LEFT JOIN covers c ON c.id = a.cover_id
             WHERE ${uncategorizedWhere(libraryId)} ORDER BY a.sort_artist, a.sort_title`,
          )
          .all()
          .map((r) => albumDto(r, isOnline));
      }
      requireNode(categoryId);
      return db
        .prepare(
          `SELECT ${ALBUM_COLS} FROM category_albums ca
           JOIN json_each(?) o ON o.value = ca.category_id
           JOIN albums a ON a.library_id = ca.library_id AND a.group_key = ca.group_key
           LEFT JOIN covers c ON c.id = a.cover_id
           WHERE 1=1 ${libFilter('a', libraryId)}${activeLibs('a')}
           ORDER BY o.key, a.sort_artist, a.sort_title`,
        )
        .all(orderJson(categoryId))
        .map((r) => albumDto(r, isOnline));
    },

    // Tracks of a category subtree in FR-94f order; each carries its categoryId.
    tracks(categoryId, { libraryId = null } = {}) {
      if (categoryId == null) {
        return db
          .prepare(
            `SELECT ${TRACK_COLS} FROM albums a JOIN tracks t ON t.album_id = a.id JOIN files f ON f.id = t.file_id
             WHERE ${uncategorizedWhere(libraryId)} ORDER BY a.sort_artist, a.sort_title, t.sort_key`,
          )
          .all()
          .map((r) => ({ ...toTrackDto(r, isOnline), categoryId: null }));
      }
      requireNode(categoryId);
      return db
        .prepare(
          `SELECT ${TRACK_COLS}, ca.category_id FROM category_albums ca
           JOIN json_each(?) o ON o.value = ca.category_id
           JOIN albums a ON a.library_id = ca.library_id AND a.group_key = ca.group_key
           JOIN tracks t ON t.album_id = a.id JOIN files f ON f.id = t.file_id
           WHERE 1=1 ${libFilter('a', libraryId)}${activeLibs('a')}
           ORDER BY o.key, a.sort_artist, a.sort_title, t.sort_key`,
        )
        .all(orderJson(categoryId))
        .map((r) => ({ ...toTrackDto(r, isOnline), categoryId: r.category_id }));
    },

    path(id) {
      return pathOf(nodes(), id);
    },
  };
}
