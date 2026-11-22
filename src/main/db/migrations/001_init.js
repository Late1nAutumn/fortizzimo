// Initial schema. Kept as a JS string so it bundles without asset handling.
export default `
CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL);

CREATE TABLE libraries (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  root_mode TEXT NOT NULL CHECK (root_mode IN ('absolute','app_volume')),
  root_path TEXT,
  vol_rel_path TEXT NOT NULL,
  vol_serial TEXT,
  vol_label TEXT, vol_fs TEXT, vol_capacity INTEGER,
  vol_rel_key TEXT NOT NULL,
  last_scan_at INTEGER, last_scan_status TEXT,
  created_at INTEGER NOT NULL,
  removed_at INTEGER
);
CREATE INDEX ix_lib_identity ON libraries(vol_serial, vol_rel_key) WHERE removed_at IS NOT NULL;

CREATE TABLE library_exclusions (
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  rel_key TEXT NOT NULL, rel_path TEXT NOT NULL,
  PRIMARY KEY (library_id, rel_key)
);

CREATE TABLE files (
  id INTEGER PRIMARY KEY,
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  rel_path TEXT NOT NULL, rel_key TEXT NOT NULL, dir_key TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('audio','cue','image')),
  ext TEXT NOT NULL, size INTEGER NOT NULL, mtime_ms INTEGER NOT NULL,
  parse_status TEXT NOT NULL DEFAULT 'ok',
  t_title TEXT, t_artist TEXT, t_album TEXT, t_album_artist TEXT,
  t_track_no INTEGER, t_track_total INTEGER, t_disc_no INTEGER, t_disc_total INTEGER,
  t_year INTEGER, t_genre TEXT, t_compilation INTEGER,
  duration_sec REAL, codec TEXT, container TEXT, sample_rate INTEGER, bit_depth INTEGER,
  channels INTEGER, bitrate INTEGER, has_embedded_cover INTEGER, embedded_cue TEXT,
  cue_text TEXT, cue_enc_detected TEXT, cue_enc_used TEXT,
  img_width INTEGER, img_height INTEGER,
  error_message TEXT,
  scanned_at INTEGER NOT NULL,
  UNIQUE (library_id, rel_key)
);
CREATE INDEX ix_files_dir ON files(library_id, dir_key);

CREATE TABLE cue_sheets (
  id INTEGER PRIMARY KEY,
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  cue_file_id INTEGER REFERENCES files(id) ON DELETE CASCADE,
  host_file_id INTEGER REFERENCES files(id) ON DELETE CASCADE,
  dir_key TEXT NOT NULL,
  ref_dir_keys TEXT,
  encoding_detected TEXT, encoding_used TEXT, mojibake_score REAL,
  status TEXT NOT NULL,
  reject_reason TEXT,
  album_title TEXT, album_performer TEXT, genre TEXT, date TEXT, comment TEXT
);
CREATE INDEX ix_cue_dir ON cue_sheets(library_id, dir_key);

CREATE TABLE cue_encoding_overrides (
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  cue_rel_key TEXT NOT NULL, encoding TEXT NOT NULL, updated_at INTEGER NOT NULL,
  PRIMARY KEY (library_id, cue_rel_key)
);

CREATE TABLE covers (
  id INTEGER PRIMARY KEY,
  hash TEXT NOT NULL UNIQUE,
  thumb320_rel TEXT NOT NULL,
  thumb512_rel TEXT NOT NULL,
  src_kind TEXT NOT NULL,
  src_library_id INTEGER, src_rel_path TEXT,
  width INTEGER, height INTEGER, created_at INTEGER NOT NULL
);

CREATE TABLE albums (
  id INTEGER PRIMARY KEY,
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  group_key TEXT NOT NULL,
  title TEXT NOT NULL, album_artist TEXT NOT NULL, year INTEGER, genre TEXT,
  is_single INTEGER NOT NULL DEFAULT 0,
  track_count INTEGER NOT NULL, disc_count INTEGER NOT NULL, total_duration_sec REAL,
  primary_dir_key TEXT NOT NULL,
  cover_id INTEGER REFERENCES covers(id) ON DELETE SET NULL,
  cover_checked INTEGER NOT NULL DEFAULT 0,
  sort_title TEXT NOT NULL, sort_artist TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  UNIQUE (library_id, group_key)
);

CREATE TABLE tracks (
  id INTEGER PRIMARY KEY,
  library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  rel_key TEXT NOT NULL,
  sub_index INTEGER NOT NULL,
  cue_sheet_id INTEGER REFERENCES cue_sheets(id) ON DELETE SET NULL,
  start_sec REAL NOT NULL DEFAULT 0, end_sec REAL,
  title TEXT NOT NULL, artist TEXT, album TEXT, album_artist TEXT,
  disc_no INTEGER, track_no INTEGER, year INTEGER, genre TEXT,
  duration_sec REAL, dir_key TEXT NOT NULL,
  is_single INTEGER NOT NULL DEFAULT 0,
  group_key TEXT,
  album_id INTEGER REFERENCES albums(id) ON DELETE SET NULL,
  sort_key TEXT NOT NULL,
  UNIQUE (library_id, rel_key, sub_index)
);
CREATE INDEX ix_tracks_album ON tracks(album_id, sort_key);
CREATE INDEX ix_tracks_lib_dir ON tracks(library_id, dir_key);

CREATE TABLE playlists (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);

CREATE TABLE playlist_entries (
  id INTEGER PRIMARY KEY,
  playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  library_id INTEGER NOT NULL,
  rel_key TEXT NOT NULL, sub_index INTEGER NOT NULL,
  snap_title TEXT, snap_artist TEXT, snap_album TEXT, snap_duration_sec REAL,
  added_at INTEGER NOT NULL
);
CREATE INDEX ix_pe_playlist ON playlist_entries(playlist_id, position);
CREATE INDEX ix_pe_ref ON playlist_entries(library_id, rel_key, sub_index);

CREATE TABLE queue_items (
  position INTEGER PRIMARY KEY,
  library_id INTEGER NOT NULL, rel_key TEXT NOT NULL, sub_index INTEGER NOT NULL,
  snap_title TEXT, snap_artist TEXT, snap_album TEXT, snap_duration_sec REAL
);

CREATE TABLE audio_devices (device_id TEXT PRIMARY KEY, friendly_name TEXT, last_seen_at INTEGER);
CREATE TABLE volume_memory (
  device_id TEXT NOT NULL,
  system_volume INTEGER NOT NULL CHECK (system_volume BETWEEN 0 AND 100),
  app_volume INTEGER NOT NULL CHECK (app_volume BETWEEN 0 AND 100),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (device_id, system_volume)
);

CREATE TABLE scan_runs (
  id INTEGER PRIMARY KEY, library_id INTEGER NOT NULL REFERENCES libraries(id) ON DELETE CASCADE,
  mode TEXT NOT NULL, started_at INTEGER NOT NULL, finished_at INTEGER,
  status TEXT NOT NULL,
  files_seen INTEGER, files_parsed INTEGER, files_removed INTEGER, error_count INTEGER
);
CREATE TABLE scan_errors (
  id INTEGER PRIMARY KEY, scan_run_id INTEGER NOT NULL REFERENCES scan_runs(id) ON DELETE CASCADE,
  library_id INTEGER NOT NULL, rel_path TEXT NOT NULL,
  stage TEXT NOT NULL, severity TEXT NOT NULL, message TEXT NOT NULL
);

CREATE VIRTUAL TABLE search_fts USING fts5(
  text, kind UNINDEXED, ref_id UNINDEXED, library_id UNINDEXED,
  tokenize = 'trigram case_sensitive 0'
);
`;
