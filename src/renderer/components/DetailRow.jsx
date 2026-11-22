import './DetailRow.css';

export default function DetailRow({ label, value }) {
  return (
    <div className="detail-row">
      <span className="detail-row-label">{label}</span>
      <span className="detail-row-value">{value || '-'}</span>
    </div>
  );
}
