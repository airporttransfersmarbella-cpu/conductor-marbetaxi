import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// Cartel de recogida: el nombre en blanco sobre negro, del mayor tamaño que quepa en la pantalla.
export default function NameBoard({ name, onClose }: { name: string; onClose: () => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(40);
  const [screen, setScreen] = useState({ w: window.innerWidth, h: window.innerHeight });

  useEffect(() => {
    const el = document.documentElement as any;
    el.requestFullscreen?.().then(() => (window.screen.orientation as any)?.lock?.('landscape')).catch(() => {});
    const onResize = () => setScreen({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      (window.screen.orientation as any)?.unlock?.();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  useLayoutEffect(() => {
    const box = boxRef.current, text = textRef.current;
    if (!box || !text) return;
    let lo = 10, hi = 600;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      text.style.fontSize = `${mid}px`;
      if (text.scrollWidth <= box.clientWidth && text.scrollHeight <= box.clientHeight) lo = mid; else hi = mid;
    }
    setSize(lo);
  }, [name, screen]);

  return createPortal(
    <div
      ref={boxRef}
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 100000, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4vmin', boxSizing: 'border-box' }}
    >
      <div
        ref={textRef}
        style={{ color: '#fff', fontWeight: 900, fontSize: size, lineHeight: 1.05, textAlign: 'center', textTransform: 'uppercase', wordBreak: 'break-word', fontFamily: 'Arial Black, Arial, sans-serif' }}
      >
        {name}
      </div>
    </div>,
    document.body
  );
}
