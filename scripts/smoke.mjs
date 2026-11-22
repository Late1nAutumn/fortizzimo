// Dev smoke test: launch the built app with a temporary app dir, add a library, scan,
// play an album and take screenshots. Usage: node scripts/smoke.mjs <appDir> <libraryRoot> <shotsDir>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright-core';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const [appDir, libRoot, shots] = process.argv.slice(2);
fs.mkdirSync(shots, { recursive: true });
// SMOKE_EXE: test a packaged build (its app dir is the exe folder; appDir arg is ignored).
const packaged = process.env.SMOKE_EXE;
const exe = packaged || path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
const app = await electron.launch({
  executablePath: exe,
  args: packaged ? [] : [root],
  env: { ...process.env, FORTIZZIMO_APP_DIR: appDir },
});
const win = await app.firstWindow();
win.on('console', (m) => m.type() === 'error' && console.log('[renderer]', m.text()));
win.on('pageerror', (e) => console.log('[pageerror]', e.message));
await win.waitForLoadState('domcontentloaded');
await win.waitForTimeout(1500);
const call = (ch, p) => win.evaluate(([c, x]) => window.fz.invoke(c, x), [ch, p]);
const shot = (n) => win.screenshot({ path: path.join(shots, n + '.png') });

let libs = (await call('library:list')).data;
if (!libs.length) {
  const r = await call('library:add', { path: libRoot });
  console.log('add', JSON.stringify(r).slice(0, 300));
  await win.evaluate(() => window.location.reload());
  await win.waitForTimeout(1000);
  const t0 = Date.now();
  await call('scan:start', { libraryIds: null, mode: 'incremental' });
  await win.evaluate(
    () => new Promise((res) => window.fz.on('scan:finished', (r) => res(r))),
  ).then((r) => console.log('scan finished', JSON.stringify(r), (Date.now() - t0) / 1000, 's'));
}
libs = (await call('library:list')).data;
console.log('libraries', JSON.stringify(libs));
await win.waitForTimeout(1500);
await shot('01-albums');

const albums = (await call('browse:albums', { sort: 'artist', dir: 'asc' })).data;
console.log('albums', albums.length);
const cueAlbum = albums.find((a) => a.trackCount > 5 && !a.isSingle && a.coverHash);
const detail = (await call('browse:album', { albumId: cueAlbum.id })).data;
console.log('album', cueAlbum.title, detail.tracks.slice(0, 3).map((t) => `${t.trackNo} ${t.title} ${t.durationSec?.toFixed(2)} cue=${t.isCue}`));
await win.evaluate((id) => {
  // navigate through the UI store is not exposed; click the first card instead
  void id;
}, cueAlbum.id);
await win.locator('.album-card').first().click();
await win.waitForTimeout(800);
await shot('02-album-detail');

// Play track 3 of the album and check timing.
const r = await call('queue:replace', { albumId: cueAlbum.id, startIndex: 2 });
console.log('replace', JSON.stringify(r));
await win.waitForTimeout(3000);
let st = (await call('player:getState')).data;
console.log('state', st.status, st.currentIndex, st.track?.title, st.positionSec?.toFixed(2), '/', st.durationSec?.toFixed(2));
await call('player:seek', { positionSec: Math.max(0, (st.durationSec || 10) - 3) });
await win.waitForTimeout(5000);
st = (await call('player:getState')).data;
console.log('after boundary', st.status, st.currentIndex, st.track?.title, st.positionSec?.toFixed(2));
await shot('03-playing');

// Removing the playing track must continue with the next one (review C-1).
const before = (await call('player:getState')).data;
await call('queue:remove', { indices: [before.currentIndex] });
await win.waitForTimeout(2000);
st = (await call('player:getState')).data;
console.log('after remove current', st.status, st.currentIndex, st.track?.title, st.positionSec?.toFixed(2));

// Double-click on an album card plays it (review C-3).
await win.locator('.sidebar-item', { hasText: 'Albums' }).click();
await win.waitForTimeout(800);
await win.locator('.album-card').nth(1).dblclick();
await win.waitForTimeout(2500);
st = (await call('player:getState')).data;
console.log('after dblclick', st.status, st.track?.album, st.track?.title);

const s = (await call('search:query', { q: process.env.SMOKE_QUERY || 'bang' })).data;
console.log('search', s.albums.length, s.artists.length, s.tracks.length);
await win.locator('.searchbox-input').fill(process.env.SMOKE_QUERY || 'bang');
await win.waitForTimeout(800);
await shot('04-search');

await win.locator('.sidebar-item', { hasText: 'Libraries' }).click();
await win.waitForTimeout(500);
await shot('05-libraries');
await win.locator('.sidebar-item', { hasText: 'Settings' }).click();
await win.waitForTimeout(800);
await shot('06-settings');
await call('player:pause');
await app.close();
console.log('done');
