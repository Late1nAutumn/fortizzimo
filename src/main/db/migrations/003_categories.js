// User-built category tree (FR-94). Albums are keyed by (library_id, group_key) so the
// assignment survives rescans; no FK to libraries so removed libraries keep theirs.
export default `
CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  parent_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_categories_parent ON categories(parent_id, position);

CREATE TABLE category_albums (
  library_id INTEGER NOT NULL,
  group_key TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (library_id, group_key)
);
CREATE INDEX idx_category_albums_cat ON category_albums(category_id);
`;
