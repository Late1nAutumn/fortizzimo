import { COVER_SRC_KIND, COVER_SUBDIR_RE, DISC_DIR_RE, IMAGE_PROTOCOL, ERR } from '../../shared/constants/index.js';
import { baseOfRel, dirOfRel } from '../../shared/pathUtil.js';
import { AppError, invalidArg } from '../errors.js';
import { coverPhase } from '../../scanner/scanCore.js';

// "Change Cover..." (FR-41a): list every image of an album's folders plus the embedded
// picture, and store the user's choice as an override keyed like the album.
export function createCoverService({ db, dataDir, libraryService, scanController, log }) {
  const albumStmt = db.prepare(
    `SELECT a.id, a.library_id, a.group_key, a.primary_dir_key,
       (SELECT f.rel_path FROM tracks t JOIN files f ON f.id = t.file_id WHERE t.album_id = a.id ORDER BY t.sort_key LIMIT 1) AS first_rel
     FROM albums a WHERE a.id = ?`,
  );
  const imagesStmt = db.prepare(`SELECT rel_path FROM files WHERE library_id = ? AND kind = 'image' AND dir_key = ? ORDER BY rel_path`);
  const childDirsStmt = db.prepare(
    `SELECT DISTINCT dir_key FROM files WHERE library_id = ? AND kind = 'image' AND dir_key LIKE ? ESCAPE '!'`,
  );
  const overrideStmt = db.prepare('SELECT src_kind, src_rel_path FROM cover_overrides WHERE library_id = ? AND group_key = ?');
  const currentStmt = db.prepare('SELECT c.src_kind, c.src_rel_path FROM albums a JOIN covers c ON c.id = a.cover_id WHERE a.id = ?');
  const upsertOverride = db.prepare(
    `INSERT INTO cover_overrides (library_id, group_key, src_kind, src_rel_path, updated_at) VALUES (?,?,?,?,?)
     ON CONFLICT(library_id, group_key) DO UPDATE SET src_kind = excluded.src_kind, src_rel_path = excluded.src_rel_path, updated_at = excluded.updated_at`,
  );
  const deleteOverride = db.prepare('DELETE FROM cover_overrides WHERE library_id = ? AND group_key = ?');
  const uncheck = db.prepare('UPDATE albums SET cover_checked = 0 WHERE id = ?');

  function requireAlbum(albumId) {
    const a = albumStmt.get(albumId);
    if (!a) throw invalidArg('Unknown album');
    return a;
  }

  // LIKE escape char is '!' so the SQL and the JS need no backslashes.
  const escapeLike = (s) => s.replace(/[!%_]/g, (c) => `!${c}`);

  function candidatesFor(a) {
    const out = [];
    if (a.first_rel) out.push({ kind: COVER_SRC_KIND.EMBEDDED, relPath: a.first_rel });
    const dirKeys = [a.primary_dir_key];
    const name = baseOfRel(a.primary_dir_key);
    if (a.primary_dir_key && DISC_DIR_RE.test(name)) dirKeys.push(dirOfRel(a.primary_dir_key));
    for (const dk of dirKeys) {
      for (const r of imagesStmt.all(a.library_id, dk)) out.push({ kind: COVER_SRC_KIND.FOLDER, relPath: r.rel_path });
      const prefix = dk ? dk + '/' : '';
      for (const c of childDirsStmt.all(a.library_id, escapeLike(prefix) + '%')) {
        const rest = c.dir_key.slice(prefix.length);
        if (rest.includes('/') || !COVER_SUBDIR_RE.test(rest)) continue;
        for (const r of imagesStmt.all(a.library_id, c.dir_key)) out.push({ kind: COVER_SRC_KIND.FOLDER, relPath: r.rel_path });
      }
    }
    return out;
  }

  function urlFor(libraryId, c) {
    const host = c.kind === COVER_SRC_KIND.EMBEDDED ? 'embedded' : 'file';
    return `${IMAGE_PROTOCOL}://${host}/${libraryId}/${encodeURIComponent(c.relPath)}`;
  }

  async function applyNow(a) {
    uncheck.run(a.id);
    if (scanController.isRunning()) return { deferred: true };
    const lib = { id: a.library_id, root: libraryService.resolveRoot(db.prepare('SELECT * FROM libraries WHERE id = ?').get(a.library_id)) };
    await coverPhase({
      db, dataDir, lib, albumIds: [a.id],
      addError: (rel, stage, msg) => log.warn(`cover ${rel}: ${msg}`),
      onLog: (level, msg) => log[level]?.(msg),
    });
    return { deferred: false };
  }

  return {
    candidates(albumId) {
      const a = requireAlbum(albumId);
      if (!libraryService.isOnline(a.library_id)) throw new AppError(ERR.LIBRARY_OFFLINE, 'Library is offline');
      const cur = currentStmt.get(albumId);
      const ov = overrideStmt.get(a.library_id, a.group_key);
      return {
        hasOverride: !!ov,
        items: candidatesFor(a).map((c) => ({
          ...c,
          url: urlFor(a.library_id, c),
          name: c.kind === COVER_SRC_KIND.EMBEDDED ? 'Embedded picture' : c.relPath.split('/').slice(-2).join('/'),
          current: !!cur && cur.src_rel_path === c.relPath && (cur.src_kind === COVER_SRC_KIND.EMBEDDED) === (c.kind === COVER_SRC_KIND.EMBEDDED),
        })),
      };
    },
    async set(albumId, kind, relPath) {
      const a = requireAlbum(albumId);
      const ok = candidatesFor(a).some((c) => c.kind === kind && c.relPath === relPath);
      if (!ok) throw invalidArg('Not a cover candidate of this album');
      upsertOverride.run(a.library_id, a.group_key, kind, relPath, Date.now());
      return applyNow(a);
    },
    async reset(albumId) {
      const a = requireAlbum(albumId);
      deleteOverride.run(a.library_id, a.group_key);
      return applyNow(a);
    },
    // fzimg://file|embedded/<libId>/<rel>: only paths that are real library files of that kind.
    isServable(libraryId, relPath, embedded) {
      const kind = embedded ? 'audio' : 'image';
      return !!db.prepare('SELECT 1 FROM files WHERE library_id = ? AND rel_path = ? AND kind = ?').get(libraryId, relPath, kind);
    },
  };
}
