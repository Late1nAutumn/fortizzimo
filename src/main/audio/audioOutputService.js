import { EventEmitter } from 'node:events';
import { SETTING, MPV_AUTO_DEVICE, MPV_WASAPI_PREFIX } from '../../shared/constants/index.js';

const GUID_RE = /\{[0-9a-fA-F-]{36}\}$/;

export function guidOf(id) {
  const m = GUID_RE.exec(id || '');
  return m ? m[0].toLowerCase() : null;
}

// Output device selection with "Follow system default device" (FR-91, design §5.10).
export function createAudioOutputService({ helper, mpv, settings, volumeMemoryRepo, log, toast }) {
  const ev = new EventEmitter();
  let devices = []; // [{id, name, isDefault}]
  let defaultId = null;
  let effective = null; // {id, name}
  let fellBack = false;

  const followDefault = () => settings.get(SETTING.OUTPUT_FOLLOW_DEFAULT, true);
  const chosenId = () => settings.get(SETTING.OUTPUT_DEVICE_ID, null);

  async function refreshDevices() {
    try {
      devices = await helper.call('listAudioDevices');
      defaultId = devices.find((d) => d.isDefault)?.id ?? null;
      for (const d of devices) volumeMemoryRepo.rememberDevice(d.id, d.name);
    } catch (e) {
      // Helper unavailable: fall back to mpv's own device list (design §6).
      log.warn(`listAudioDevices failed: ${e.message}`);
      try {
        const list = await mpv.getProperty('audio-device-list');
        devices = list
          .filter((d) => d.name.startsWith(MPV_WASAPI_PREFIX))
          .map((d) => ({ id: d.name, name: d.description || d.name, isDefault: false }));
      } catch {
        devices = [];
      }
      defaultId = null;
    }
    return devices;
  }

  async function mpvDeviceFor(id) {
    const g = guidOf(id);
    if (!g) return MPV_AUTO_DEVICE;
    try {
      const list = await mpv.getProperty('audio-device-list');
      const hit = list.find((d) => d.name.startsWith(MPV_WASAPI_PREFIX) && d.name.toLowerCase().endsWith(g));
      return hit ? hit.name : MPV_WASAPI_PREFIX + g;
    } catch {
      return MPV_WASAPI_PREFIX + g;
    }
  }

  async function apply() {
    const prev = effective?.id ?? null;
    let target = null;
    if (!followDefault()) {
      const id = chosenId();
      const dev = devices.find((d) => d.id === id);
      if (id && dev) {
        target = dev;
        fellBack = false;
      } else if (id) {
        if (!fellBack) toast('warn', 'Selected output device unavailable, using system default');
        fellBack = true;
      }
    } else {
      fellBack = false;
    }
    try {
      if (target) await mpv.setProperty('audio-device', await mpvDeviceFor(target.id));
      else await mpv.setProperty('audio-device', MPV_AUTO_DEVICE);
    } catch (e) {
      log.warn(`set audio-device failed: ${e.message}`);
    }
    const def = devices.find((d) => d.id === defaultId);
    effective = target ? { id: target.id, name: target.name } : def ? { id: def.id, name: def.name } : null;
    if ((effective?.id ?? null) !== prev) {
      log.info(`effective output device: ${effective?.name ?? 'unknown'}`);
      ev.emit('effectiveDeviceChanged', effective);
    }
  }

  helper.on('defaultDeviceChanged', async ({ id }) => {
    defaultId = id;
    devices = devices.map((d) => ({ ...d, isDefault: d.id === id }));
    if (followDefault() || fellBack) {
      await mpv.command(['ao-reload']).catch(() => {});
    }
    await apply();
    ev.emit('devicesChanged', listDto());
  });
  helper.on('devicesChanged', async () => {
    await refreshDevices();
    await apply();
    ev.emit('devicesChanged', listDto());
  });

  function listDto() {
    const known = new Map(devices.map((d) => [d.id, { ...d, available: true }]));
    const chosen = chosenId();
    if (chosen && !known.has(chosen)) {
      const k = volumeMemoryRepo.knownDevices().find((d) => d.device_id === chosen);
      known.set(chosen, { id: chosen, name: k?.friendly_name || 'Unknown device', isDefault: false, available: false });
    }
    return [...known.values()];
  }

  return {
    on: (e, cb) => ev.on(e, cb),
    async init() {
      await refreshDevices();
      await apply();
    },
    async listDevices() {
      await refreshDevices();
      return listDto();
    },
    async setOutput({ followDefault: fd, deviceId }) {
      settings.set(SETTING.OUTPUT_FOLLOW_DEFAULT, !!fd);
      if (deviceId !== undefined) settings.set(SETTING.OUTPUT_DEVICE_ID, deviceId);
      await apply();
    },
    effectiveDevice: () => effective,
    reapply: apply,
  };
}
