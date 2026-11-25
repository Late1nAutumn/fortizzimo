import { CH } from '../../shared/channels.js';
import { DEFAULT_THEME, DEFAULT_CJK_FONT } from '../../shared/constants/index.js';
import { invoke } from '../api/fz.js';

const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Applies theme / CJK font to <html> and recolors the native caption buttons to match.
export function applyAppearance({ theme, cjkFont }) {
  const root = document.documentElement;
  if (theme) root.dataset.theme = theme;
  if (cjkFont) root.dataset.cjkFont = cjkFont;
  invoke(CH.WINDOW_SET_TITLEBAR_COLORS, { color: cssVar('--backdrop'), symbolColor: cssVar('--text') }).catch(() => {});
}

export function loadAppearance() {
  return invoke(CH.SETTINGS_GET_ALL).then((s) => applyAppearance({ theme: s.theme || DEFAULT_THEME, cjkFont: s.cjkFont || DEFAULT_CJK_FONT }));
}
