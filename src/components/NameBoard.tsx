import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

const FONT = '"Arial Black", Arial, sans-serif';
const LINE_HEIGHT = 1.05;
const MARGIN = 0.04;

// Ancho de un texto a 1px de letra, medido con la misma fuente que se pinta.
function widthPerPx(text: string): number {
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = `900 100px ${FONT}`;
  return ctx.measureText(text).width / 100;
}

// Reparte las palabras en líneas y da a cada línea su propio tamaño para que ocupe todo el ancho.
// De todos los repartos posibles se queda con el que deja la línea más pequeña lo más grande posible,
// y si las líneas no caben a lo alto las encoge todas en proporción.
function layout(words: string[], maxW: number, maxH: number): { text: string; size: number }[] {
  if (!words.length) return [];
  let best: { text: string; size: number }[] = [];
  let bestMin = -1;
  const n = words.length;
  for (let mask = 0; mask < 1 << (n - 1); mask++) {
    const lines: string[] = [];
    let cur = [words[0]];
    for (let i = 1; i < n; i++) {
      if (mask & (1 << (i - 1))) { lines.push(cur.join(' ')); cur = [words[i]]; } else cur.push(words[i]);
    }
    lines.push(cur.join(' '));
    let sizes = lines.map(l => Math.min(maxW / widthPerPx(l), maxH / LINE_HEIGHT));
    const height = sizes.reduce((h, s) => h + s * LINE_HEIGHT, 0);
    if (height > maxH) sizes = sizes.map(s => s * (maxH / height));
    const min = Math.min(...sizes);
    if (min > bestMin) { bestMin = min; best = lines.map((text, i) => ({ text, size: Math.floor(sizes[i]) })); }
  }
  return best;
}

// Cartel de recogida: el nombre en blanco sobre negro, lo más grande posible sin salirse de la pantalla.
export default function NameBoard({ name, onClose }: { name: string; onClose: () => void }) {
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

  const lines = useMemo(() => {
    const margin = Math.min(screen.w, screen.h) * MARGIN;
    const words = name.toUpperCase().split(/\s+/).filter(Boolean).slice(0, 8);
    return layout(words, screen.w - margin * 2, screen.h - margin * 2);
  }, [name, screen]);

  return createPortal(
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 100000, background: '#000', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
    >
      {lines.map((l, i) => (
        <div key={i} style={{ color: '#fff', fontWeight: 900, fontFamily: FONT, fontSize: l.size, lineHeight: LINE_HEIGHT, whiteSpace: 'nowrap' }}>
          {l.text}
        </div>
      ))}
    </div>,
    document.body
  );
}
