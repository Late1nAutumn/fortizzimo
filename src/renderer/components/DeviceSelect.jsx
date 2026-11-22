import './DeviceSelect.css';

const NONE = '';

export default function DeviceSelect({ devices, value, disabled, onChange }) {
  const current = value ?? devices.find((d) => d.isDefault)?.id ?? NONE;
  return (
    <select className="device-select" value={current} disabled={disabled} onChange={(e) => onChange(e.target.value || null)}>
      {!devices.length && <option value={NONE}>No devices found</option>}
      {devices.map((d) => (
        <option key={d.id} value={d.id}>
          {d.name}
          {d.isDefault ? ' (system default)' : ''}
          {d.available === false ? ' (unavailable)' : ''}
        </option>
      ))}
    </select>
  );
}
