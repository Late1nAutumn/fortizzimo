import m001 from './migrations/001_init.js';
import m002 from './migrations/002_cover_overrides.js';
import m003 from './migrations/003_categories.js';
import m004 from './migrations/004_library_standard.js';
import m005 from './migrations/005_sole_image_cover.js';
import m006 from './migrations/006_skip_video_files.js';
import m007 from './migrations/007_one_track_albums.js';
import m008 from './migrations/008_album_name_cover.js';
import m009 from './migrations/009_thumb_orientation.js';
import m010 from './migrations/010_drop_cover_overrides.js';
import m011 from './migrations/011_playlist_position.js';

const MIGRATIONS = [m001, m002, m003, m004, m005, m006, m007, m008, m009, m010, m011];

export function migrate(db) {
  const current = db.pragma('user_version', { simple: true });
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v]);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
}
