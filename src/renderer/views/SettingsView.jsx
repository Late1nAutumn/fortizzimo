import { useEffect, useRef, useState } from 'react';
import './SettingsView.css';
import { CH, EV } from '../../shared/channels.js';
import { SETTING, THEME, CJK_FONT, MODAL } from '../../shared/constants/index.js';
import { invoke, on } from '../api/fz.js';
import { useUiStore } from '../stores/uiStore.js';
import DeviceSelect from '../components/DeviceSelect.jsx';
import ThemeSwatch from '../components/ThemeSwatch.jsx';
import { applyAppearance } from '../util/appearance.js';
import { useScrollMemory } from '../hooks/useScrollMemory.js';

const THEME_OPTIONS = Object.freeze([
  { value: THEME.SLATE, label: 'Slate' },
  { value: THEME.OCEAN, label: 'Ocean' },
  { value: THEME.FOREST, label: 'Forest' },
  { value: THEME.PLUM, label: 'Plum' },
  { value: THEME.EMBER, label: 'Ember' },
]);
const CJK_FONT_OPTIONS = Object.freeze([
  { value: CJK_FONT.YAHEI, label: 'Microsoft YaHei (wide, Chinese glyph shapes)' },
  { value: CJK_FONT.MEIRYO, label: 'Meiryo (wide, Japanese glyph shapes)' },
  { value: CJK_FONT.YU_GOTHIC, label: 'Yu Gothic (narrow, Japanese glyph shapes)' },
]);
const CJK_FONT_SAMPLE = '汉字とかな 吉田拓郎 直骨 ABC 123';

export default function SettingsView() {
  const toast = useUiStore((s) => s.toast);
  const openModal = useUiStore((s) => s.openModal);
  const [settings, setSettings] = useState(null);
  const [devices, setDevices] = useState([]);
  const [info, setInfo] = useState(null);
  const scrollRef = useRef(null);
  useScrollMemory(scrollRef, { ready: !!settings });

  useEffect(() => {
    invoke(CH.SETTINGS_GET_ALL).then(setSettings);
    invoke(CH.AUDIO_LIST_DEVICES).then(setDevices).catch(() => setDevices([]));
    invoke(CH.APP_GET_INFO).then(setInfo);
    return on(EV.AUDIO_DEVICES_CHANGED, setDevices);
  }, []);

  if (!settings) return <div className="view" ref={scrollRef} />;
  const err = (p) => p.catch((e) => toast('error', e.message));

  function setSetting(key, field, value) {
    setSettings({ ...settings, [field]: value });
    err(invoke(CH.SETTINGS_SET, { key, value }));
  }
  function setAppearance(key, field, value) {
    setSetting(key, field, value);
    applyAppearance({ [field]: value });
  }

  function setOutput(followDefault, deviceId) {
    setSettings({ ...settings, followDefault, deviceId });
    err(invoke(CH.AUDIO_SET_OUTPUT, { followDefault, deviceId }));
  }

  return (
    <div className="view settings-view" ref={scrollRef}>
      <div className="view-header">
        <h1 className="view-title">Settings</h1>
      </div>

      <section className="settings-section">
        <h2 className="settings-heading">Appearance</h2>
        <div className="settings-themes">
          {THEME_OPTIONS.map((o) => (
            <ThemeSwatch
              key={o.value}
              theme={o.value}
              label={o.label}
              selected={settings.theme === o.value}
              onSelect={() => setAppearance(SETTING.UI_THEME, 'theme', o.value)}
            />
          ))}
        </div>
        <div className="settings-row">
          <span className="settings-label">Chinese / Japanese font</span>
          <select value={settings.cjkFont} onChange={(e) => setAppearance(SETTING.UI_CJK_FONT, 'cjkFont', e.target.value)}>
            {CJK_FONT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <p className="settings-font-sample">{CJK_FONT_SAMPLE}</p>
      </section>

      <section className="settings-section">
        <h2 className="settings-heading">Window</h2>
        <label className="settings-row">
          <input type="checkbox" checked={settings.closeToTray} onChange={(e) => setSetting(SETTING.CLOSE_TO_TRAY, 'closeToTray', e.target.checked)} />
          Closing the window keeps Fortizzimo running in the system tray
        </label>
      </section>

      <section className="settings-section">
        <h2 className="settings-heading">Audio Output</h2>
        <label className="settings-row">
          <input
            type="checkbox"
            checked={settings.followDefault}
            onChange={(e) => setOutput(e.target.checked, settings.deviceId ?? devices.find((d) => d.isDefault)?.id ?? null)}
          />
          Follow system default device
        </label>
        <div className="settings-row">
          <span className="settings-label">Output device</span>
          <DeviceSelect
            devices={devices}
            value={settings.followDefault ? null : settings.deviceId}
            disabled={settings.followDefault}
            onChange={(id) => setOutput(false, id)}
          />
        </div>
        <p className="settings-note muted">
          The in-app volume is remembered for each output device and system volume level, and restored automatically when that combination comes back.
        </p>
      </section>

      <section className="settings-section">
        <h2 className="settings-heading">Libraries</h2>
        <label className="settings-row">
          <input
            type="checkbox"
            checked={settings.autoRemap}
            onChange={(e) => setSetting(SETTING.AUTO_REMAP, 'autoRemap', e.target.checked)}
          />
          Automatically reconnect libraries when a drive comes back under a different letter
        </label>
      </section>

      <section className="settings-section">
        <h2 className="settings-heading">Storage</h2>
        {info && (
          <div className="settings-info">
            <div>
              <span className="settings-label">Version</span> {info.version}
            </div>
            <div>
              <span className="settings-label">Application folder</span> {info.appDir}
            </div>
            <div>
              <span className="settings-label">Data folder</span> {info.dataDir}
            </div>
          </div>
        )}
        <p className="settings-note muted">All library data, playlists and settings live in the data folder. Copy the whole application folder to move them to another computer.</p>
        <button className="btn" onClick={() => err(invoke(CH.APP_OPEN_LOGS_DIR))}>
          Open Log Folder
        </button>
      </section>

      <section className="settings-section">
        <h2 className="settings-heading">Reset</h2>
        <p className="settings-note muted">
          Remove all libraries, scan results, playlists, the queue, categories and custom covers. Music files are not touched.
        </p>
        <button className="btn btn--danger" onClick={() => openModal(MODAL.RESET_DATA)}>
          Reset All Data...
        </button>
      </section>
    </div>
  );
}
