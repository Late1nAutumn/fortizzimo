import { useEffect, useState } from 'react';
import './SettingsView.css';
import { CH, EV } from '../../shared/channels.js';
import { SETTING } from '../../shared/constants/index.js';
import { invoke, on } from '../api/fz.js';
import { useUiStore } from '../stores/uiStore.js';
import DeviceSelect from '../components/DeviceSelect.jsx';

export default function SettingsView() {
  const toast = useUiStore((s) => s.toast);
  const [settings, setSettings] = useState(null);
  const [devices, setDevices] = useState([]);
  const [info, setInfo] = useState(null);

  useEffect(() => {
    invoke(CH.SETTINGS_GET_ALL).then(setSettings);
    invoke(CH.AUDIO_LIST_DEVICES).then(setDevices).catch(() => setDevices([]));
    invoke(CH.APP_GET_INFO).then(setInfo);
    return on(EV.AUDIO_DEVICES_CHANGED, setDevices);
  }, []);

  if (!settings) return <div className="view" />;
  const err = (p) => p.catch((e) => toast('error', e.message));

  function setOutput(followDefault, deviceId) {
    setSettings({ ...settings, followDefault, deviceId });
    err(invoke(CH.AUDIO_SET_OUTPUT, { followDefault, deviceId }));
  }

  return (
    <div className="view settings-view">
      <div className="view-header">
        <h1 className="view-title">Settings</h1>
      </div>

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
            onChange={(e) => {
              setSettings({ ...settings, autoRemap: e.target.checked });
              err(invoke(CH.SETTINGS_SET, { key: SETTING.AUTO_REMAP, value: e.target.checked }));
            }}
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
    </div>
  );
}
