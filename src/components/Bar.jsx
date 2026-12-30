/** A level from 0 to 1. The words around it carry the number. */
export default function Bar({ value, label, className = '' }) {
  const v = Math.max(0, Math.min(1, value || 0));
  return <span className={`bar ${className}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}><i style={{ '--v': v }} /></span>;
}
