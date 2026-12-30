import { useEffect, useId, useRef, useState } from 'react';

// Only Chromium can bend what is behind an element; other browsers show frosted glass
const canBend = Boolean(navigator.userAgentData?.brands?.some(b => b.brand === 'Chromium'));
const RIM = 20;

/** Which way light turns at each point: straight in the middle, inwards along the curved rim. */
function rimMap(width, height, radius) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d');
  const image = pen.createImageData(width, height);
  const r = Math.min(radius, width / 2, height / 2);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = x + 0.5 - width / 2;
      const py = y + 0.5 - height / 2;
      const qx = Math.abs(px) - (width / 2 - r);
      const qy = Math.abs(py) - (height / 2 - r);
      const corner = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const inside = r - corner - Math.min(Math.max(qx, qy), 0);
      const [nx, ny] = corner > 0 ? [Math.max(qx, 0) / corner * Math.sign(px), Math.max(qy, 0) / corner * Math.sign(py)] : qx > qy ? [Math.sign(px), 0] : [0, Math.sign(py)];
      const turn = Math.max(0, 1 - Math.max(0, inside) / RIM) ** 2.2;
      image.data.set([128 + nx * turn * 127, 128 + ny * turn * 127, 128, 255], (y * width + x) * 4);
    }
  }
  pen.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

/** A sheet of liquid glass filling its parent, which needs a position and a border-radius. */
export default function Lens({ strength = 58, blur = 3 }) {
  const id = `lens${useId().replace(/\W/g, '')}`;
  const glass = useRef(null);
  const [shape, setShape] = useState(null);
  useEffect(() => {
    if (!canBend) return undefined;
    const el = glass.current;
    let timer;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const [width, height] = [el.offsetWidth, el.offsetHeight];
        if (width && height) setShape({ width, height, map: rimMap(width, height, parseFloat(getComputedStyle(el).borderTopLeftRadius)) });
      }, 60);
    });
    observer.observe(el);
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, []);
  return (
    <span ref={glass} className="lens" aria-hidden="true" style={shape ? { backdropFilter: `url(#${id})` } : undefined}>
      {shape && (
        <svg width="0" height="0">
          <filter id={id} x="0" y="0" width={shape.width} height={shape.height} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="soft" />
            <feImage href={shape.map} x="0" y="0" width={shape.width} height={shape.height} preserveAspectRatio="none" result="rim" />
            <feDisplacementMap in="soft" in2="rim" scale={-strength} xChannelSelector="R" yChannelSelector="G" result="bent" />
            <feColorMatrix in="bent" type="saturate" values="1.5" />
          </filter>
        </svg>
      )}
    </span>
  );
}
