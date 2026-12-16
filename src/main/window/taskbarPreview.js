import { nativeImage } from 'electron';
import sharp from 'sharp';
import {
  APP_NAME,
  PLAYER_STATUS,
  TRAY_TOOLTIP_MAX,
  THUMBAR_ICON_SCALES,
  THUMBAR_ICON_DIP,
  THUMBAR_ICON_COLOR,
  THUMBAR_ICON_VIEWBOX,
} from '../../shared/constants/index.js';

// Same shapes as the renderer's IconPrev / IconPlay / IconPause / IconNext (24x24 viewBox).
const ICON_PATHS = Object.freeze({
  prev: ['M19 5v14L9 12z', 'M5 5h2v14H5z'],
  play: ['M7 4.5v15l13-7.5z'],
  pause: ['M6 4h4v16H6z', 'M14 4h4v16h-4z'],
  next: ['M5 5v14l10-7z', 'M17 5h2v14h-2z'],
});

async function renderIcon(paths) {
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${THUMBAR_ICON_VIEWBOX}" fill="${THUMBAR_ICON_COLOR}">${paths.map((d) => `<path d="${d}"/>`).join('')}</svg>`,
  );
  const img = nativeImage.createEmpty();
  for (const scale of THUMBAR_ICON_SCALES) {
    const px = Math.round(THUMBAR_ICON_DIP * scale);
    const buffer = await sharp(svg, { density: (72 * px) / Number(THUMBAR_ICON_VIEWBOX.split(" ")[2]) }).resize(px, px).png().toBuffer();
    img.addRepresentation({ scaleFactor: scale, buffer });
  }
  return img;
}

// HWND of a BrowserWindow as a decimal string (64-bit handle buffer).
function hwndOf(win) {
  return win.getNativeWindowHandle().readBigUInt64LE(0).toString();
}

/**
 * Taskbar hover preview of the main window: Previous / Play or Pause / Next buttons under the
 * thumbnail, the now-playing text as its tooltip, and the thumbnail clipped to the player bar's
 * now-playing text (rect sent by the renderer).
 *
 * Windows drops the thumbnail toolbar whenever the taskbar button is recreated (first show,
 * show after hide-to-tray), but Electron only re-adds its buttons on "TaskbarCreated". So on each
 * "TaskbarButtonCreated" the helper posts "TaskbarCreated" to this window (see WindowMessages.cs).
 */
export function createTaskbarPreview({ win, player, log }) {
  let icons = null;
  let state = { status: PLAYER_STATUS.STOPPED, track: null };
  let lastKey = null;
  let clip = null;

  function apply() {
    if (!icons || win.isDestroyed()) return;
    const t = state.track;
    const playing = state.status === PLAYER_STATUS.PLAYING;
    const flags = t ? [] : ['disabled'];
    const ok = win.setThumbarButtons([
      { tooltip: 'Previous', icon: icons.prev, flags, click: () => Promise.resolve(player.prev()).catch(() => {}) },
      // Play and Pause are separate buttons toggled by 'hidden': an open preview does not redraw a
      // swapped icon, but may relayout on visibility changes.
      { tooltip: 'Play', icon: icons.play, flags: playing ? [...flags, 'hidden'] : flags, click: () => Promise.resolve(player.toggle()).catch(() => {}) },
      { tooltip: 'Pause', icon: icons.pause, flags: playing ? flags : [...flags, 'hidden'], click: () => Promise.resolve(player.toggle()).catch(() => {}) },
      { tooltip: 'Next', icon: icons.next, flags, click: () => Promise.resolve(player.next()).catch(() => {}) },
    ]);
    if (!ok) log.warn('thumbar: setThumbarButtons failed');
    const text = t ? (t.artist ? `${t.title} - ${t.artist}` : t.title) : APP_NAME;
    win.setThumbnailToolTip(text.length > TRAY_TOOLTIP_MAX ? text.slice(0, TRAY_TOOLTIP_MAX - 1) + '…' : text);
    if (clip) win.setThumbnailClip(clip);
  }

  Promise.all(Object.entries(ICON_PATHS).map(async ([k, d]) => [k, await renderIcon(d)]))
    .then((list) => {
      icons = Object.fromEntries(list);
      apply();
      if (restore && win.isVisible()) restore();
    })
    .catch((e) => log.warn(`thumbar icons: ${e.message}`));

  let restore = null;
  // Called once the helper process is up; no-op without it (buttons then may not show).
  async function attachHelper(helper) {
    try {
      const [created, buttonCreated] = await Promise.all([
        helper.call('registerWindowMessage', { name: 'TaskbarCreated' }),
        helper.call('registerWindowMessage', { name: 'TaskbarButtonCreated' }),
      ]);
      const hwnd = hwndOf(win);
      restore = () => {
        if (!icons || win.isDestroyed()) return;
        apply();
        helper.call('postWindowMessage', { hwnd, msg: created.msg }).catch((e) => log.warn(`thumbar restore: ${e.message}`));
      };
      win.hookWindowMessage(buttonCreated.msg, () => restore());
      if (win.isVisible()) restore();
    } catch (e) {
      log.warn(`thumbar helper: ${e.message}`);
    }
  }

  return {
    attachHelper,
    // Player state push; only re-applies when status or track changes.
    update(s) {
      state = s;
      const key = `${s.status}|${s.track?.id ?? ''}|${s.track?.title ?? ''}`;
      if (key === lastKey) return;
      lastKey = key;
      apply();
    },
    // rect in window DIPs, or null for the whole window.
    setClip(rect) {
      clip = rect || { x: 0, y: 0, width: 0, height: 0 };
      if (!win.isDestroyed()) win.setThumbnailClip(clip);
    },
  };
}
