import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

declare const __BUILD_ID__: string;

// version.json no entra en la caché del service worker: siempre dice qué versión hay publicada.
async function publishedBuild(): Promise<string | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()).build ?? null;
  } catch {
    return null;
  }
}

async function clearAndReload() {
  if ('caches' in window) {
    const keys = await caches.keys();
    await Promise.all(keys.map(k => caches.delete(k)));
  }
  if ('serviceWorker' in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map(r => r.unregister()));
  }
  window.location.reload();
}

export default function UpdateGate() {
  const [outdated, setOutdated] = useState(false);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    const check = () => publishedBuild().then(b => { if (b && b !== __BUILD_ID__) setOutdated(true); });
    check();
    const timer = setInterval(check, 5 * 60 * 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  if (!outdated) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(15,15,30,0.97)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
      <div style={{ maxWidth: 360, width: '100%', textAlign: 'center', color: 'white' }}>
        <RefreshCw size={44} color="#4ade80" style={{ marginBottom: '1rem' }} />
        <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.3rem' }}>Hay una versión nueva</h2>
        <p style={{ margin: '0 0 1.5rem', color: '#9ca3af', fontSize: '0.9rem' }}>
          Para seguir usando la app tienes que borrar la caché. Solo tarda unos segundos.
        </p>
        <button
          className="btn-primary"
          disabled={working}
          onClick={() => { setWorking(true); clearAndReload(); }}
          style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
        >
          <RefreshCw size={16} /> {working ? 'Actualizando…' : 'Borrar caché y actualizar'}
        </button>
      </div>
    </div>
  );
}
