// Playlists get an order of their own (drag in the sidebar), starting from the name order used before.
export default `
ALTER TABLE playlists ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
UPDATE playlists SET position = (
  SELECT count(*) FROM playlists p
  WHERE p.name < playlists.name COLLATE NOCASE
     OR (p.name = playlists.name COLLATE NOCASE AND p.id < playlists.id)
);
`;
