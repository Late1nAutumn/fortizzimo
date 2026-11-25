import { Menu, Tray, nativeImage } from 'electron';
import { APP_NAME, PLAYER_STATUS, TRAY_TOOLTIP_MAX } from '../../shared/constants/index.js';

// System tray icon: left click shows/hides the window; the menu controls playback.
export function createAppTray({ iconFile, isWindowVisible, showWindow, hideWindow, player, onQuit }) {
  const tray = new Tray(nativeImage.createFromPath(iconFile));
  let lastKey = null;
  let state = { status: PLAYER_STATUS.STOPPED, track: null };

  function nowPlayingText() {
    const t = state.track;
    if (!t) return null;
    return t.artist ? `${t.title} - ${t.artist}` : t.title;
  }

  function rebuild() {
    const playing = state.status === PLAYER_STATUS.PLAYING;
    const np = nowPlayingText();
    const tip = np ? `${APP_NAME}\n${np}` : APP_NAME;
    tray.setToolTip(tip.length > TRAY_TOOLTIP_MAX ? tip.slice(0, TRAY_TOOLTIP_MAX - 1) + '…' : tip);
    tray.setContextMenu(
      Menu.buildFromTemplate([
        ...(np ? [{ label: np, enabled: false }, { type: 'separator' }] : []),
        { label: playing ? 'Pause' : 'Play', enabled: !!state.track, click: () => player.toggle() },
        { label: 'Previous', enabled: !!state.track, click: () => player.prev() },
        { label: 'Next', enabled: !!state.track, click: () => player.next() },
        { type: 'separator' },
        { label: `Show ${APP_NAME}`, click: showWindow },
        { label: 'Quit', click: onQuit },
      ]),
    );
  }

  tray.on('click', () => (isWindowVisible() ? hideWindow() : showWindow()));
  rebuild();

  return {
    // Called on every player state push; only rebuilds when status or track changes.
    update(s) {
      state = s;
      const key = `${s.status}|${s.track?.id ?? ''}`;
      if (key === lastKey) return;
      lastKey = key;
      rebuild();
    },
    destroy() {
      tray.destroy();
    },
  };
}
