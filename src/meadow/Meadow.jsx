import { useCallback, useEffect, useRef, useState } from 'react';
import { createMeadow, moodNow } from './scene';
import { setMeadow, useMeadow } from './store';

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

/** The field behind the whole app. Alive on Today and at sign-in, a soft still picture elsewhere. */
export default function Meadow() {
  const { flowers, live } = useMeadow();
  const back = useRef(null);
  const front = useRef(null);
  const scene = useRef(null);
  const [mood] = useState(() => moodNow());
  const [failed, setFailed] = useState(false);
  const slot = useCallback((el) => setMeadow({ slot: el }), []);

  useEffect(() => {
    try {
      scene.current = createMeadow(back.current, front.current, { onFail: () => setFailed(true) });
      scene.current.setMood(mood);
    } catch (err) {
      console.warn('The meadow could not be drawn; using a plain one:', err);
      setFailed(true); // eslint-disable-line react-hooks/set-state-in-effect -- only known once drawing is tried
    }
    return () => { scene.current?.destroy(); scene.current = null; };
  }, [mood]);

  useEffect(() => { scene.current?.setFlowers(flowers); }, [flowers]);

  // The wind blows only while someone can see it
  useEffect(() => {
    const check = () => scene.current?.setLive(live && !calm.matches && !document.hidden && window.scrollY < window.innerHeight * 0.55);
    const move = (e) => scene.current?.touch(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
    const leave = () => scene.current?.touch(null);
    check();
    const events = [[document, 'visibilitychange', check], [window, 'scroll', check], [calm, 'change', check]];
    if (live) events.push([window, 'pointermove', move], [window, 'pointerdown', move], [document, 'pointerleave', leave], [window, 'pointercancel', leave], [window, 'touchend', leave]);
    events.forEach(([on, name, fn]) => on.addEventListener(name, fn, { passive: true }));
    return () => events.forEach(([on, name, fn]) => on.removeEventListener(name, fn));
  }, [live]);

  return (
    <div className={`meadow ${mood}${live ? '' : ' still'}${failed ? ' plain' : ''}`}>
      <canvas ref={back} aria-hidden="true" />
      <div ref={slot} className="meadow-words" />
      <canvas ref={front} aria-hidden="true" />
    </div>
  );
}
