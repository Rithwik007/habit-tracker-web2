/** The coach: a small sun that breathes, and stirs while it thinks. */
export default function Orb({ busy = false, large = false }) {
  return <span className={`orb${busy ? ' busy' : ''}${large ? ' large' : ''}`} aria-hidden="true"><i /><i /></span>;
}
