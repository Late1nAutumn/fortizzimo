// Change Cover was removed: covers come from the files only. Albums that had a chosen cover
// get theirs picked again by the next scan.
export default `
UPDATE albums SET cover_checked = 0
WHERE EXISTS (SELECT 1 FROM cover_overrides o WHERE o.library_id = albums.library_id AND o.group_key = albums.group_key);
DROP TABLE cover_overrides;
`;
