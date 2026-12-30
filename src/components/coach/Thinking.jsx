import Orb from '../Orb';

export default function Thinking({ children = 'Thinking…' }) {
  return <p className="thinking" role="status"><Orb busy />{children}</p>;
}
