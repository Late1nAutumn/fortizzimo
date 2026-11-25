// Covers chosen by the user (Change Cover...). Keyed like albums so they survive rescans.
export default `
CREATE TABLE cover_overrides (
  library_id INTEGER NOT NULL,
  group_key TEXT NOT NULL,
  src_kind TEXT NOT NULL,
  src_rel_path TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (library_id, group_key)
);
`;
