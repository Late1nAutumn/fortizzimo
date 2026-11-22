// Tests must run on Electron's Node so better-sqlite3 uses the same ABI as the app (design §7).
export default function setup() {
  if (!process.versions.electron) {
    throw new Error('Run tests with "npm test" (Electron as Node), not plain node/vitest.');
  }
}
