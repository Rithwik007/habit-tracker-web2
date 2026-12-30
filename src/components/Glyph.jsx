import { createElement } from 'react';
import { hueOf, symbolFor } from '../habitLook';

/** A habit's symbol on a disc of its own colour. */
export default function Glyph({ habit, little = false }) {
  const { Icon, text } = symbolFor(habit);
  return <span className={`glyph ${hueOf(habit)}${little ? ' little' : ''}`} aria-hidden="true">{Icon ? createElement(Icon, { size: little ? 19 : 23, strokeWidth: 2.3 }) : text}</span>;
}
