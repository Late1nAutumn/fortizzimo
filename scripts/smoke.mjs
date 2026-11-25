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
  await shot('00-first-run');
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
await win.locator('.theme-swatch', { hasText: 'Plum' }).click();
await win.waitForTimeout(500);
await win.locator('.sidebar-item', { hasText: 'Albums' }).click();
await win.waitForTimeout(800);
await shot('07-theme-plum');
await win.locator('.sidebar-item', { hasText: 'Settings' }).click();
await win.locator('.theme-swatch', { hasText: 'Slate' }).click();
await call('player:pause');

// Grouping / text checks on the real library (FR-36b, FR-39).
const all = (await call('browse:albums', { sort: 'artist', dir: 'asc' })).data;
for (const re of [/steins/i, /love ?live/i]) {
  console.log('albums', re, all.filter((a) => re.test(a.title)).map((a) => `${a.title} | ${a.albumArtist} | ${a.trackCount}t ${a.discCount}d`));
}
const wavs = (await call('browse:tracks', { sort: 'title', dir: 'asc' })).data.filter((t) => t.format === 'wav');
console.log('wav titles', wavs.slice(0, 10).map((t) => `${t.title} / ${t.artist} / ${t.album}`));
const multiDisc = all.find((a) => a.discCount > 1 && a.trackCount > 1);

// Categories (FR-94): two levels; selecting the parent lists the child's tracks; the queue is untouched.
const multi = all.filter((a) => a.trackCount > 1);
const top = (await call('category:create', { parentId: null, name: 'Smoke Top' })).data.id;
const sub = (await call('category:create', { parentId: top, name: 'Smoke Sub' })).data.id;
await call('category:assign', { albumIds: [multi[0].id], categoryId: top });
await call('category:assign', { albumIds: [multi[1].id, multi[2].id], categoryId: sub });
const queueBefore = JSON.stringify((await call('queue:get')).data.items.map((i) => i.ref));
const catTracks = (await call('category:tracks', { categoryId: top })).data;
const expected = multi[0].trackCount + multi[1].trackCount + multi[2].trackCount;
console.log('category tracks', catTracks.length, 'expected', expected);
await win.locator('.sidebar-item', { hasText: 'Categories' }).click();
await win.waitForTimeout(600);
await shot('08-uncategorized');
await win.locator('.category-node-row', { hasText: 'Smoke Top' }).click();
await win.locator('.category-node-row', { hasText: 'Smoke Top' }).locator('.category-node-toggle').click();
await win.waitForTimeout(800);
await shot('09-category');
const queueAfter = JSON.stringify((await call('queue:get')).data.items.map((i) => i.ref));
console.log('queue untouched by browsing', queueBefore === queueAfter);
await call('category:delete', { id: top });
console.log('uncategorized after delete', (await call('category:tree', {})).data.uncategorized);
if (multiDisc) {
  await win.locator('.sidebar-item', { hasText: 'Albums' }).click();
  await win.locator('.searchbox-input').fill(multiDisc.title);
  await win.waitForTimeout(800);
  await win.locator('.album-card', { hasText: multiDisc.title }).first().click();
  await win.waitForTimeout(1000);
  await shot('10-multi-disc');
}

// Scroll memory: Albums -> album detail -> Back, and Tracks -> Settings -> Tracks keep their position.
await win.locator('.searchbox-input').fill('');
await win.locator('.sidebar-item', { hasText: 'Albums' }).click();
await win.waitForTimeout(800);
const gridTop = await win.locator('.album-grid').evaluate((el) => {
  el.scrollTop = 1500;
  return el.scrollTop;
});
await win.waitForTimeout(400);
await win.locator('.album-grid').evaluate((el) => {
  const top = el.getBoundingClientRect().top;
  [...el.querySelectorAll('.album-card')].find((c) => c.getBoundingClientRect().top > top + 100).click();
});
await win.waitForTimeout(800);
await win.locator('.topbar .icon-btn[title="Back"]').click();
await win.waitForTimeout(800);
console.log('albums scroll restored', gridTop, await win.locator('.album-grid').evaluate((el) => el.scrollTop));
await win.locator('.sidebar-item', { hasText: 'Tracks' }).click();
await win.waitForTimeout(1000);
const tableTop = await win.locator('.track-table').evaluate((el) => {
  el.scrollTop = 2400;
  return el.scrollTop;
});
await win.waitForTimeout(400);
await win.locator('.sidebar-item', { hasText: 'Settings' }).click();
await win.waitForTimeout(500);
await win.locator('.sidebar-item', { hasText: 'Tracks' }).click();
await win.waitForTimeout(1000);
console.log('tracks scroll restored', tableTop, await win.locator('.track-table').evaluate((el) => el.scrollTop));
const q = (await call('browse:tracks', { sort: 'title', dir: 'asc' })).data;
console.log('quality labels', [...new Set(q.map((t) => `${t.quality.tier} ${t.quality.label}`))].slice(0, 12));
const hiRes = q.find((t) => t.quality.tier === 'HI_RES');
if (hiRes) {
  await call('queue:replace', { refs: [hiRes.ref], startIndex: 0 });
  await win.waitForTimeout(1500);
  await call('player:pause');
}
await shot('11-tracks-quality');
await app.close();
console.log('done');
