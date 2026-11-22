export function createVolumeMemoryRepo(db) {
  return {
    find(deviceId, sysPct) {
      return db.prepare('SELECT app_volume FROM volume_memory WHERE device_id = ? AND system_volume = ?').get(deviceId, sysPct) || null;
    },
    upsert(deviceId, sysPct, appVol) {
      db.prepare(
        `INSERT INTO volume_memory (device_id, system_volume, app_volume, updated_at) VALUES (?,?,?,?)
         ON CONFLICT(device_id, system_volume) DO UPDATE SET app_volume = excluded.app_volume, updated_at = excluded.updated_at`,
      ).run(deviceId, sysPct, appVol, Date.now());
    },
    rememberDevice(deviceId, name) {
      db.prepare(
        `INSERT INTO audio_devices (device_id, friendly_name, last_seen_at) VALUES (?,?,?)
         ON CONFLICT(device_id) DO UPDATE SET friendly_name = excluded.friendly_name, last_seen_at = excluded.last_seen_at`,
      ).run(deviceId, name, Date.now());
    },
    knownDevices() {
      return db.prepare('SELECT device_id, friendly_name FROM audio_devices').all();
    },
  };
}
