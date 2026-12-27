export default function Thinking({ children = 'Thinking…' }) {
  return <p className="thinking" role="status"><span aria-hidden="true"><i /><i /><i /></span>{children}</p>;
}
