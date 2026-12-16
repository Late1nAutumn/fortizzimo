// docs/library-standard.md S-GEN-5: files with a video stream are no longer tracks.
// Re-read files in containers that can hold video on the next scan (a stale mtime marks them changed).
export default `
UPDATE files SET mtime_ms = -1 WHERE kind = 'audio' AND ext IN ('mp4', 'm4a', 'mka', 'ogg', 'oga', 'wma');
`;
