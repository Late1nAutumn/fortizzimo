// docs/library-standard.md: disc subtitles (S-DISC-4), legacy-encoding flag (W-LEGACY-ENCODING)
// and per-disc covers (§6.2). Covers are re-picked under the strict naming rules.
export default `
ALTER TABLE files ADD COLUMN t_disc_subtitle TEXT;
ALTER TABLE files ADD COLUMN t_legacy INTEGER;
ALTER TABLE tracks ADD COLUMN disc_subtitle TEXT;

CREATE TABLE disc_covers (
  album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  disc_no INTEGER NOT NULL,
  cover_id INTEGER NOT NULL REFERENCES covers(id),
  PRIMARY KEY (album_id, disc_no)
);

UPDATE albums SET cover_checked = 0;
`;
