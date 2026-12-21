// docs/library-standard.md S-COV-7: albums in shared folders may take an image named after the album; re-pick.
export default `
UPDATE albums SET cover_checked = 0 WHERE is_single = 0;
`;
