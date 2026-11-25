import path from 'node:path';
import { BrowserWindow, shell } from 'electron';
import {
  APP_NAME,
  WINDOW_WIDTH,
  WINDOW_HEIGHT,
  WINDOW_MIN_WIDTH,
  WINDOW_MIN_HEIGHT,
  WINDOW_BACKGROUND,
  TITLEBAR_HEIGHT,
  TITLEBAR_SYMBOL_COLOR,
} from '../../shared/constants/index.js';

// The renderer draws its own title bar; Windows still draws the caption buttons (overlay),
// recolored to the theme via setTitleBarOverlay.
export function createMainWindow({ preloadPath, rendererUrl, rendererFile, iconFile, onCloseRequested }) {
  const win = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    minWidth: WINDOW_MIN_WIDTH,
    minHeight: WINDOW_MIN_HEIGHT,
    title: APP_NAME,
    backgroundColor: WINDOW_BACKGROUND,
    icon: iconFile,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: WINDOW_BACKGROUND, symbolColor: TITLEBAR_SYMBOL_COLOR, height: TITLEBAR_HEIGHT },
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  win.setMenu(null);
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // The app decides between hiding to the tray and quitting; quitting destroys the window.
  win.on('close', (e) => {
    e.preventDefault();
    onCloseRequested();
  });
  if (rendererUrl) win.loadURL(rendererUrl);
  else win.loadFile(path.resolve(rendererFile));
  return win;
}
