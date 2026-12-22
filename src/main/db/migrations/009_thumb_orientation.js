// Thumbnails now follow the EXIF orientation tag. Covers made before carry thumb_version 1;
// the cover phase rebuilds them when it next meets them, so re-pick every album once.
export default `
ALTER TABLE covers ADD COLUMN thumb_version INTEGER NOT NULL DEFAULT 1;
UPDATE albums SET cover_checked = 0;
`;
