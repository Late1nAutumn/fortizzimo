// docs/library-standard.md S-SGL-1: one-track albums are albums now, not singles; re-pick their covers.
// is_single itself is recomputed by the regroup step of every scan.
export default `
UPDATE albums SET cover_checked = 0 WHERE is_single = 1;
`;
