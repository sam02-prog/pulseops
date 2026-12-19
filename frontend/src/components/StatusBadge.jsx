export default function StatusBadge({ status }) {
  const s = status || 'UNKNOWN';
  return <span className={`badge badge-${s.toLowerCase()}`}>{s}</span>;
}
