import { useSyncExternalStore } from 'react';

/**
 * One meadow stays mounted behind every page, so moving around never rebuilds
 * it. Pages tell it what to show through here.
 * slot: an element between the sky and the grass, for words that stand in the field.
 */
let state = { flowers: [], live: false, slot: null };
const listeners = new Set();
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export function setMeadow(part) {
  state = { ...state, ...part };
  listeners.forEach(fn => fn());
}
export const useMeadow = () => useSyncExternalStore(subscribe, () => state);
