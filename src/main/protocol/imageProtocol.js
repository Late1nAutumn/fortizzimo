import fs from 'node:fs';
import path from 'node:path';
import { protocol, net } from 'electron';
import { pathToFileURL } from 'node:url';
import { parseFile } from 'music-metadata';
import { IMAGE_PROTOCOL, THUMB_SIZES, THUMB_SMALL, COVER_SRC_KIND } from '../../shared/constants/index.js';
import { thumbRelPath } from '../../scanner/thumbnailer.js';

const CACHE_HEADERS = Object.freeze({ 'Cache-Control': 'max-age=31536000, immutable' });

export function registerImageScheme() {
  protocol.registerSchemesAsPrivileged([
    { scheme: IMAGE_PROTOCOL, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  ]);
}

function notFound() {
  return new Response('Not found', { status: 404 });
}

// fzimg://thumb/<size>/<hash>, fzimg://full/<albumId> (design §3.1 imageProtocol).
// fzimg://file/<libId>/<rel> and fzimg://embedded/<libId>/<rel>: cover candidates (Change Cover...).
export function handleImageProtocol({ dataDir, browseRepo, libraryService, coverService }) {
  protocol.handle(IMAGE_PROTOCOL, async (req) => {
    const url = new URL(req.url);
    const parts = url.pathname.split('/').filter(Boolean);
    if (url.hostname === 'thumb' && parts.length === 2) {
      const size = Number(parts[0]);
      const hash = parts[1].replace(/[^0-9a-f]/g, '');
      if (!THUMB_SIZES.includes(size) || !hash) return notFound();
      let file = path.join(dataDir, ...thumbRelPath(hash, size).split('/'));
      if (!fs.existsSync(file)) file = path.join(dataDir, ...thumbRelPath(hash, THUMB_SMALL).split('/'));
      if (!fs.existsSync(file)) return notFound();
      const res = await net.fetch(pathToFileURL(file).toString());
      return new Response(res.body, { headers: { ...CACHE_HEADERS, 'Content-Type': 'image/webp' } });
    }
    if ((url.hostname === 'file' || url.hostname === 'embedded') && parts.length === 2) {
      const libId = Number(parts[0]);
      const rel = decodeURIComponent(parts[1]);
      const embedded = url.hostname === 'embedded';
      if (!libraryService.isOnline(libId) || !coverService.isServable(libId, rel, embedded)) return notFound();
      const abs = libraryService.resolveTrackPath(libId, rel);
      if (!abs) return notFound();
      try {
        if (embedded) {
          const mm = await parseFile(abs, { skipCovers: false, duration: false });
          const pics = mm.common.picture || [];
          const pic = pics.find((p) => /front/i.test(p.type || '')) || pics[0];
          if (!pic) return notFound();
          return new Response(Buffer.from(pic.data), { headers: { 'Content-Type': pic.format || 'image/jpeg' } });
        }
        return net.fetch(pathToFileURL(abs).toString());
      } catch {
        return notFound();
      }
    }
    if (url.hostname === 'full' && parts.length === 1) {
      const cover = browseRepo.coverForAlbum(Number(parts[0]));
      if (!cover || !cover.src_library_id || !libraryService.isOnline(cover.src_library_id)) return notFound();
      const abs = libraryService.resolveTrackPath(cover.src_library_id, cover.src_rel_path);
      if (!abs) return notFound();
      try {
        if (cover.src_kind === COVER_SRC_KIND.EMBEDDED) {
          const mm = await parseFile(abs, { skipCovers: false, duration: false });
          const pics = mm.common.picture || [];
          const pic = pics.find((p) => /front/i.test(p.type || '')) || pics[0];
          if (!pic) return notFound();
          return new Response(Buffer.from(pic.data), { headers: { 'Content-Type': pic.format || 'image/jpeg' } });
        }
        return net.fetch(pathToFileURL(abs).toString());
      } catch {
        return notFound();
      }
    }
    return notFound();
  });
}

// Small data URL of the album thumbnail, for navigator.mediaSession artwork.
export function coverDataUrlFactory({ dataDir, browseRepo }) {
  return (albumId) => {
    const c = browseRepo.coverForAlbum(albumId);
    if (!c) return null;
    try {
      const buf = fs.readFileSync(path.join(dataDir, ...c.thumb320_rel.split('/')));
      return 'data:image/webp;base64,' + buf.toString('base64');
    } catch {
      return null;
    }
  };
}
