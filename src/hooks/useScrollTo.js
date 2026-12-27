import { useEffect, useRef } from 'react';

/** Opens a sideways-scrolling area on the element matching `selector` rather than at its far left. */
export default function useScrollTo(selector, key) {
  const ref = useRef(null);
  useEffect(() => {
    const box = ref.current;
    const target = box?.querySelector(selector);
    if (target) box.scrollLeft += target.getBoundingClientRect().right - box.getBoundingClientRect().right + 60;
  }, [selector, key]);
  return ref;
}
