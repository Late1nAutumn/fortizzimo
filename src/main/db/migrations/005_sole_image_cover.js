// docs/library-standard.md S-COV-8: a directory's only image is now a cover fallback; re-pick covers.
export default `
UPDATE albums SET cover_checked = 0;
`;
