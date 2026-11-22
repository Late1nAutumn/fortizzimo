export function createScanRepo(db) {
  return {
    // Errors of the most recent run for a library.
    errors(libraryId) {
      return db
        .prepare(
          `SELECT e.rel_path, e.stage, e.severity, e.message FROM scan_errors e
           WHERE e.scan_run_id = (SELECT max(id) FROM scan_runs WHERE library_id = ?)
           ORDER BY e.severity, e.rel_path`,
        )
        .all(libraryId);
    },
    lastRun(libraryId) {
      return db.prepare('SELECT * FROM scan_runs WHERE library_id = ? ORDER BY id DESC LIMIT 1').get(libraryId);
    },
    markRunningAsFailed() {
      db.prepare(`UPDATE scan_runs SET status = 'failed', finished_at = ? WHERE status = 'running'`).run(Date.now());
    },
  };
}
