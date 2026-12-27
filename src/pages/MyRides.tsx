import { useState, useEffect, useCallback, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '../lib/supabase';
import { MapPin, Clock, Users, Car, Phone, RefreshCw, ChevronDown, ChevronUp, UserCheck, Presentation, MessageCircle, Share2, Send, Mail, Copy, FileText } from 'lucide-react';
import NameBoard from '../components/NameBoard';
import type { DriverCtx } from '../App';
import TextoConEnlaces from '../components/TextoConEnlaces';

interface Assignment {
  id: string;
  assignment_status: string;
  driver_cost: number;
  driver_name: string | null;
  awaiting_acceptance: boolean;
  company_commission: number | null;
  is_assignee: boolean;
  can_return: boolean;
  change_pending: boolean;
  payment_status: string | null;
  company_name: string | null;
  welcome_sign_name: string | null;
  cancel_notice: boolean;
  rejected_by_name: string | null;
  can_respond: boolean;
  reservation: {
    id: string;
    guest_name: string | null;
    guest_phone: string | null;
    pickup_location: string;
    dropoff_location: string;
    pickup_datetime: string;
    return_datetime: string | null;
    pax: number;
    vehicle_type: string;
    flight_number: string | null;
    notes: string | null;
    price_total: number;
    payment_method: string;
    extras: { name: string; price: number; quantity?: number }[] | null;
  };
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    pending:   { label: 'Asignado',   cls: 'badge-pending' },
    completed: { label: 'Completado', cls: 'badge-done' },
    invoiced:  { label: 'Facturado',  cls: 'badge-paid' },
    cancelled: { label: 'Cancelado',  cls: 'badge-done' },
    unassigned: { label: 'Sin asignar', cls: 'badge-unassigned' },
  };
  const { label, cls } = map[status] || { label: status, cls: 'badge-done' };
  return <span className={`badge ${cls}`}>{label}</span>;
}

// wa.me quiere solo cifras; el número se usa tal cual, sin añadir prefijo.
function whatsappUrl(phone: string) {
  return `https://wa.me/${phone.replace(/\D/g, '').replace(/^00/, '')}`;
}

interface FlightLive { status: string; delay_min: number | null; arr_time: string | null; dep_time: string | null; arr_iata: string | null }

const FLIGHT_LOOK: Record<string, { label: string; bg: string; fg: string }> = {
  en_vuelo:   { label: 'En vuelo',   bg: '#052e16', fg: '#4ade80' },
  retrasado:  { label: 'Retrasado',  bg: '#451a03', fg: '#fbbf24' },
  aterrizado: { label: 'Aterrizado', bg: '#172554', fg: '#93c5fd' },
  cancelado:  { label: 'Cancelado',  bg: '#4a1d1d', fg: '#f87171' },
  desviado:   { label: 'Desviado',   bg: '#4a1d1d', fg: '#f87171' },
  programado: { label: 'Programado', bg: '#1f1f3a', fg: '#c7d2fe' },
};

interface FlightDetalle extends FlightLive {
  arr_scheduled: string | null; dep_scheduled?: string | null; dep_iata: string | null;
  number?: string | null; airline?: string | null; dep_city?: string | null; arr_city?: string | null;
  dep_terminal?: string | null; arr_terminal?: string | null;
}

const madridDia = (d: Date | string) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

// Flightradar24 solo encuentra el vuelo por el código comercial (U2 1847), no por el de control aéreo (EJU1847),
// y solo merece la pena con el avión en el aire: por eso el enlace sale únicamente con el vuelo en vuelo.
function flightradarUrl(numero: string) {
  return `https://www.flightradar24.com/data/flights/${numero.replace(/\s+/g, '').toLowerCase()}`;
}

function FilaVuelo({ etiqueta, valor }: { etiqueta: string; valor: ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '0.35rem 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
      <span style={{ color: '#9ca3af' }}>{etiqueta}</span>
      <span style={{ color: '#f3f4f6', fontWeight: 600, textAlign: 'right' }}>{valor}</span>
    </div>
  );
}

function VentanaVuelo({ flight, pickup, onClose }: { flight: string; pickup: string; onClose: () => void }) {
  const [info, setInfo] = useState<FlightDetalle | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let stop = false;
    supabase.functions.invoke('flight-live', { body: { flight, date: madridDia(pickup) } }).then(({ data, error: err }) => {
      if (stop) return;
      if (err || !data || data.error) setError(data?.error || 'No se ha podido consultar el vuelo.');
      else setInfo(data);
    });
    return () => { stop = true; };
  }, [flight, pickup]);

  const look = info && FLIGHT_LOOK[info.status];
  const hora = (real?: string | null, prevista?: string | null) =>
    real && prevista && real !== prevista ? <><s style={{ color: '#6b7280', fontWeight: 400 }}>{prevista}</s> {real}</> : real || prevista || '—';
  const retraso = info?.delay_min ?? 0;
  const aviso = !info ? null
    : info.status === 'cancelado' ? { texto: '⛔ VUELO CANCELADO', bg: '#7f1d1d', fg: '#fecaca' }
    : info.status === 'desviado' ? { texto: '⚠️ VUELO DESVIADO: no llega a la hora prevista, llama a la oficina', bg: '#7f1d1d', fg: '#fecaca' }
    : retraso >= 15 ? { texto: `⏱ RETRASO DE ${retraso >= 60 ? `${Math.floor(retraso / 60)} h ${retraso % 60} min` : `${retraso} min`}`, bg: '#78350f', fg: '#fde68a' }
    : retraso <= -15 ? { texto: `⏩ LLEGA ${-retraso} MIN ANTES DE LO PREVISTO`, bg: '#14532d', fg: '#bbf7d0' }
    : null;

  // En document.body: dentro de la tarjeta la ventana quedaba más alta que la pantalla y se cortaba la llegada.
  return createPortal(
    <div onClick={e => { e.stopPropagation(); onClose(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={e => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 480, maxHeight: '85dvh', overflowY: 'auto', background: '#1a1a2e', borderRadius: '16px 16px 0 0', padding: '1.1rem 1.1rem calc(1.6rem + env(safe-area-inset-bottom))', fontSize: '0.95rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <strong style={{ fontSize: '1.15rem', color: '#f3f4f6' }}>✈ {info?.number || flight}</strong>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#9ca3af', fontSize: '1.4rem', cursor: 'pointer' }}>×</button>
        </div>
        {!info && !error && <p style={{ color: '#9ca3af' }}>Consultando el vuelo…</p>}
        {error && <p style={{ color: '#f87171' }}>{error}</p>}
        {info && info.status === 'desconocido' && <p style={{ color: '#fbbf24' }}>No se encuentra el vuelo {flight} ese día. Revisa el número con la oficina.</p>}
        {info && info.status !== 'desconocido' && (
          <>
            {aviso && (
              <div style={{ marginBottom: '0.75rem', padding: '0.7rem 0.85rem', borderRadius: 10, background: aviso.bg, color: aviso.fg, fontWeight: 800, fontSize: '1.05rem', textAlign: 'center' }}>
                {aviso.texto}
              </div>
            )}
            <div style={{ textAlign: 'center', padding: '0.85rem', marginBottom: '0.75rem', borderRadius: 12, background: 'rgba(255,255,255,0.05)', border: `1px solid ${look ? look.fg : '#2d2d45'}` }}>
              <div style={{ color: '#9ca3af', fontSize: '0.9rem', fontWeight: 600 }}>
                {info.status === 'aterrizado' ? 'Aterrizó en' : 'Llegada a'} {info.arr_city || info.arr_iata || '—'}{info.arr_terminal ? ` · Terminal ${info.arr_terminal}` : ''}
              </div>
              <div style={{ fontSize: '2.6rem', fontWeight: 800, lineHeight: 1.1, color: look ? look.fg : '#f3f4f6' }}>
                {info.status === 'cancelado' ? '—' : info.arr_time || info.arr_scheduled || '—'}
              </div>
              {info.arr_scheduled && info.arr_time && info.arr_time !== info.arr_scheduled && info.status !== 'cancelado' && (
                <div style={{ color: '#9ca3af', fontSize: '0.9rem' }}>Prevista: <s>{info.arr_scheduled}</s></div>
              )}
              {look && <div style={{ marginTop: 4, color: look.fg, fontWeight: 700 }}>{look.label}</div>}
            </div>
            {info.airline && <FilaVuelo etiqueta="Aerolínea" valor={info.airline} />}
            <FilaVuelo etiqueta="Origen" valor={`${info.dep_city || ''} ${info.dep_iata ? `(${info.dep_iata})` : ''}`.trim() || '—'} />
            <FilaVuelo etiqueta="Salida" valor={hora(info.dep_time, info.dep_scheduled)} />
            {info.status === 'en_vuelo' && info.number && (
              <a href={flightradarUrl(info.number)} target="_blank" rel="noopener noreferrer"
                style={{ display: 'block', marginTop: '1rem', padding: '0.75rem', borderRadius: 10, background: '#052e16', color: '#4ade80', textAlign: 'center', fontWeight: 700, textDecoration: 'none' }}>
                Ver en directo en Flightradar24
              </a>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

// Estado del vuelo solo el día del servicio, desde 4 h antes de la recogida; se repite cada 10 min hasta que aterriza.
function FlightStatus({ flight, pickup }: { flight: string; pickup: string }) {
  const [info, setInfo] = useState<FlightLive | null>(null);
  const [abierta, setAbierta] = useState(false);
  const madrid = madridDia;
  const active = madrid(pickup) === madrid(new Date()) && Date.now() >= new Date(pickup).getTime() - 4 * 3600000;

  useEffect(() => {
    if (!active) return;
    let stop = false;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      const { data } = await supabase.functions.invoke('flight-live', { body: { flight } });
      if (stop || !data || data.error) return;
      setInfo(data);
      if (data.status === 'aterrizado' || data.status === 'cancelado') clearInterval(timer);
    };
    check();
    const timer = setInterval(check, 10 * 60 * 1000);
    return () => { stop = true; clearInterval(timer); };
  }, [flight, active]);

  const look = info && FLIGHT_LOOK[info.status];
  const time = info && (info.status === 'aterrizado' ? info.arr_time : info.arr_iata === 'AGP' ? info.arr_time && `llega ${info.arr_time}` : info.dep_time && `sale ${info.dep_time}`);
  return (
    <>
      <button onClick={e => { e.stopPropagation(); setAbierta(true); }}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit', color: look ? look.fg : '#93c5fd', fontWeight: 600 }}>
        ✈ {flight}
        {look && (
          <span style={{ padding: '0.1rem 0.5rem', borderRadius: 999, background: look.bg, color: look.fg, fontSize: '0.75rem' }}>
            {look.label}{time ? ` · ${time}` : ''}
          </span>
        )}
      </button>
      {abierta && <VentanaVuelo flight={flight} pickup={pickup} onClose={() => setAbierta(false)} />}
    </>
  );
}

function mapsUrl(place: string) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;
}

const eur = (n: number) => `${n.toFixed(2).replace('.', ',')} €`;

// Mensaje para WhatsApp: los *asteriscos* salen en negrita. El PDF usa el mismo texto sin ellos.
function shareText(a: Assignment) {
  const r = a.reservation;
  const paid = r.payment_method === 'PAO' || a.payment_status === 'paid';
  const price = Number(r.price_total || 0);
  const commission = Number(a.company_commission || 0);
  const mine = paid ? price - commission : Number(a.driver_cost || 0);
  const date = fmtDate(r.pickup_datetime);
  const extras = (r.extras || []).filter(e => e.name !== '__hide_tolls__').map(e => `• ${e.quantity ?? 1}× ${e.name}`);
  const sign = a.welcome_sign_name?.trim();
  const place = (p: string) => p.replace(/,\s*(Spain|España)\s*$/i, '');
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return [
    `🚖 *SERVICIO${a.company_name ? ` · ${a.company_name.toUpperCase()}` : ''}*`,
    `📅 *${cap(date)}*`,
    '',
    '📍 *RECOGIDA*',
    place(r.pickup_location),
    r.flight_number && `✈️ Vuelo: *${r.flight_number}*`,
    '',
    '🏁 *DESTINO*',
    place(r.dropoff_location),
    ...(r.return_datetime ? ['', '↩️ *VUELTA*', cap(fmtDate(r.return_datetime))] : []),
    '',
    '👤 *PASAJERO*',
    r.guest_name,
    r.guest_phone && `📞 ${r.guest_phone}`,
    sign && sign !== r.guest_name && `🪧 Cartel: ${sign}`,
    `👥 ${r.pax} pax · 🚗 ${r.vehicle_type}`,
    ...(extras.length ? ['', '🧳 *EXTRAS*', ...extras] : []),
    ...(r.notes?.trim() ? ['', '📝 *NOTAS*', r.notes.trim()] : []),
    ...(a.driver_name ? ['', '🚘 *CONDUCTOR*', a.driver_name] : []),
    '',
    '💶 *PAGO*',
    paid ? '⚠️ *YA PAGADO · NO COBRAR AL CLIENTE*' : `💰 *Cobrar al cliente: ${eur(price)}*`,
    `• Precio del servicio: ${eur(price)}`,
    commission !== 0 && `• Comisión empresa: ${eur(commission)}`,
    mine > 0 && `• *Importe conductor: ${eur(mine)}*`,
  ].filter((l): l is string => typeof l === 'string').join('\n');
}

// El PDF usa la fuente estándar (Helvetica), que no tiene emojis: se quitan, igual que los asteriscos de negrita.
async function sharePdf(a: Assignment) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF();
  const lines = shareText(a).replace(/\*/g, '').split('\n').map(l => l.replace(/·/g, '-').replace(/•/g, '-').replace(/[^\x20-\xFF€]/g, '').trim());
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(lines[0], 20, 25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  let y = 40;
  for (const l of lines.slice(1)) {
    const wrapped = doc.splitTextToSize(l, 170);
    doc.text(wrapped, 20, y);
    y += wrapped.length * 7 + 2;
  }
  const name = `servicio-${new Date(a.reservation.pickup_datetime).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })}.pdf`;
  const file = new File([doc.output('blob')], name, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => {});
  } else {
    doc.save(name);
  }
}

function ShareMenu({ a, onClose }: { a: Assignment; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = shareText(a);
  const t = encodeURIComponent(text);
  const subject = encodeURIComponent(`Servicio ${fmtDate(a.reservation.pickup_datetime)}`);
  const options: [string, string, string, ReactNode][] = [
    ['WhatsApp', `https://wa.me/?text=${t}`, '#16a34a', <MessageCircle size={16} />],
    ['Telegram', `https://t.me/share/url?url=${t}`, '#0088cc', <Send size={16} />],
    ['Correo', `mailto:?subject=${subject}&body=${t}`, '#4b5563', <Mail size={16} />],
    ['Gmail', `https://mail.google.com/mail/?view=cm&fs=1&su=${subject}&body=${t}`, '#dc2626', <Mail size={16} />],
  ];
  const btn = { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0.6rem', borderRadius: 10, color: 'white', textDecoration: 'none', fontWeight: 700, border: 'none', cursor: 'pointer', fontSize: '0.85rem' } as const;

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
  }

  return (
    <div onClick={e => e.stopPropagation()} style={{ cursor: 'default', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, margin: '0 0 0.75rem' }}>
      {options.map(([label, href, bg, icon]) => (
        <a key={label} href={href} target="_blank" rel="noopener noreferrer" onClick={onClose} style={{ ...btn, background: bg }}>
          {icon} {label}
        </a>
      ))}
      <button type="button" onClick={copy} style={{ ...btn, background: '#1f1f3a', border: '1px solid #4f46e5' }}>
        <Copy size={16} /> {copied ? 'Copiado' : 'Copiar'}
      </button>
      <button type="button" onClick={() => sharePdf(a).then(onClose)} style={{ ...btn, background: '#7c3aed' }}>
        <FileText size={16} /> PDF
      </button>
      {'share' in navigator && (
        <button type="button" onClick={() => navigator.share({ text }).then(onClose).catch(() => {})}
          style={{ ...btn, background: '#1f1f3a', border: '1px solid #4f46e5' }}>
          <Share2 size={16} /> Más…
        </button>
      )}
    </div>
  );
}

function RideCard({ a, onChanged }: { a: Assignment; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [board, setBoard] = useState(false);
  const [phoneMenu, setPhoneMenu] = useState(false);
  const [shareMenu, setShareMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const r = a.reservation;
  const isPast = new Date(r.pickup_datetime) < new Date();
  const cancelled = a.cancel_notice;
  const waitingOther = a.awaiting_acceptance && !a.can_respond && !cancelled;
  const waiting = (a.awaiting_acceptance && !waitingOther) || cancelled;
  const toAssign = a.can_respond && !!a.rejected_by_name;
  const paid = r.payment_method === 'PAO' || a.payment_status === 'paid';

  async function respond(accept: boolean) {
    if (!accept && !confirm(toAssign ? `¿Devolver este servicio a ${a.company_name || 'la empresa'}?` : '¿Rechazar este servicio?')) return;
    setBusy(true);
    setError('');
    const { data, error: err } = await supabase.rpc('respond_assignment', { p_assignment_id: a.id, p_accept: accept });
    if (err || !data?.ok) { setError(err?.message || data?.error || 'No se pudo responder'); setBusy(false); return; }
    await supabase.functions.invoke('calendar-update-event', { body: { reservation_id: r.id } });
    setBusy(false);
    onChanged();
  }

  async function ackCancel() {
    setBusy(true);
    setError('');
    const { data, error: err } = await supabase.rpc('ack_cancellation', { p_assignment_id: a.id });
    if (err || !data?.ok) { setError(err?.message || data?.error || 'No se pudo confirmar'); setBusy(false); return; }
    await supabase.functions.invoke('calendar-update-event', { body: { reservation_id: r.id } });
    setBusy(false);
    onChanged();
  }

  async function giveBack() {
    if (!confirm(`¿Seguro que quieres devolver este servicio a ${a.company_name || 'la empresa'}? Dejará de ser tuyo${a.driver_name && !a.is_assignee ? ` y de ${a.driver_name}` : ''}.`)) return;
    setBusy(true);
    setError('');
    const { data, error: err } = await supabase.rpc('return_assignment', { p_assignment_id: a.id });
    if (err || !data?.ok) { setError(err?.message || data?.error || 'No se pudo devolver'); setBusy(false); return; }
    await supabase.functions.invoke('calendar-update-event', { body: { reservation_id: r.id } });
    setBusy(false);
    onChanged();
  }

  return (
    <div
      className="card"
      onClick={() => setOpen(v => !v)}
      style={{
        cursor: 'pointer',
        borderLeft: `3px solid ${waiting ? '#ef4444' : waitingOther ? '#f59e0b' : isPast ? '#374151' : '#6366f1'}`,
        ...(waiting ? { background: 'rgba(239,68,68,0.12)', borderColor: 'rgba(239,68,68,0.5)' } : {}),
        ...(waitingOther ? { background: 'rgba(245,158,11,0.10)', borderColor: 'rgba(245,158,11,0.45)' } : {}),
      }}
    >
      {/* Top row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: isPast ? '#6b7280' : '#6366f1', fontSize: '0.78rem', fontWeight: 600 }}>
          <Clock size={11} /> {fmtDate(r.pickup_datetime)}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button type="button" title="Compartir servicio" onClick={e => { e.stopPropagation(); setShareMenu(v => !v); }}
          style={{ display: 'flex', alignItems: 'center', padding: '0.25rem 0.45rem', borderRadius: 8, border: '1px solid #4f46e5', background: shareMenu ? '#4f46e5' : '#1f1f3a', color: shareMenu ? 'white' : '#a5b4fc', cursor: 'pointer' }}>
          <Share2 size={15} />
        </button>
        {waitingOther
          ? <span className="badge" style={{ background: '#451a03', color: '#fbbf24' }}>Esperando a {a.driver_name || 'tu conductor'}</span>
          : waiting
          ? <span className="badge" style={{ background: '#4a1d1d', color: '#f87171' }}>{cancelled ? 'Cancelado' : toAssign ? 'Pendiente de asignar' : a.change_pending ? 'Aceptar cambio' : 'Pendiente de aceptar'}</span>
          : <StatusBadge status={a.assignment_status} />}
        </span>
      </div>

      {shareMenu && <ShareMenu a={a} onClose={() => setShareMenu(false)} />}

      {a.driver_name && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: '0.5rem', fontSize: '0.82rem', color: isPast ? '#6b7280' : '#a5b4fc', fontWeight: 600 }}>
          <UserCheck size={13} /> {a.driver_name}
        </div>
      )}

      {/* Route */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginBottom: '0.5rem' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <MapPin size={13} color="#4ade80" style={{ marginTop: 2, flexShrink: 0 }} />
          <a href={mapsUrl(r.pickup_location)} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} style={{ fontSize: '0.82rem', lineHeight: 1.3, color: 'inherit', textDecoration: 'underline', textDecorationColor: '#4b5563', textUnderlineOffset: 3 }}>{r.pickup_location}</a>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <MapPin size={13} color="#f87171" style={{ marginTop: 2, flexShrink: 0 }} />
          <a href={mapsUrl(r.dropoff_location)} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()} style={{ fontSize: '0.82rem', lineHeight: 1.3, color: 'inherit', textDecoration: 'underline', textDecorationColor: '#4b5563', textUnderlineOffset: 3 }}>{r.dropoff_location}</a>
        </div>
      </div>

      {/* Pax & vehicle */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem 1rem', fontSize: '0.78rem', color: '#9ca3af', marginBottom: '0.5rem' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Users size={11} /> {r.pax} pax</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Car size={11} /> {r.vehicle_type}</span>
        {r.flight_number && <FlightStatus flight={r.flight_number} pickup={r.pickup_datetime} />}
      </div>

      {/* Expand toggle */}
      <button
        style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', color: '#6b7280', fontSize: '0.78rem', cursor: 'pointer', padding: 0, marginTop: '0.25rem' }}
      >
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        {open ? 'Menos detalles' : 'Ver detalles'}
      </button>

      {open && (
        <div onClick={e => e.stopPropagation()} style={{ cursor: 'default', marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.82rem' }}>
          <hr className="divider" style={{ margin: '0 0 0.5rem' }} />
          {r.guest_name && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '1.05rem' }}>
              <span>👤 <strong>Pasajero:</strong> <strong>{r.guest_name}</strong></span>
              <button type="button" title="Cartel con el nombre" onClick={() => setBoard(true)}
                style={{ display: 'flex', alignItems: 'center', padding: '0.3rem 0.5rem', borderRadius: 8, border: '1px solid #4f46e5', background: '#1f1f3a', color: '#a5b4fc', cursor: 'pointer' }}>
                <Presentation size={18} />
              </button>
            </div>
          )}
          {board && r.guest_name && <NameBoard name={a.welcome_sign_name?.trim() || r.guest_name} onClose={() => setBoard(false)} />}
          {r.guest_phone && (
            <div>
              <button type="button" onClick={() => setPhoneMenu(v => !v)}
                style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#60a5fa', background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: '1.05rem', fontWeight: 600 }}>
                <Phone size={16} /> {r.guest_phone}
              </button>
              {phoneMenu && (
                <div style={{ display: 'flex', gap: 8, marginTop: '0.5rem' }}>
                  <a href={`tel:${r.guest_phone}`} onClick={() => setPhoneMenu(false)}
                    style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0.6rem', borderRadius: 10, background: '#2563eb', color: 'white', textDecoration: 'none', fontWeight: 700 }}>
                    <Phone size={16} /> Llamar
                  </a>
                  <a href={whatsappUrl(r.guest_phone)} target="_blank" rel="noopener noreferrer" onClick={() => setPhoneMenu(false)}
                    style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0.6rem', borderRadius: 10, background: '#16a34a', color: 'white', textDecoration: 'none', fontWeight: 700 }}>
                    <MessageCircle size={16} /> WhatsApp
                  </a>
                </div>
              )}
            </div>
          )}
          {r.return_datetime && <p style={{ margin: 0 }}>↩ Vuelta: {fmtDate(r.return_datetime)}</p>}
          {r.notes && <p style={{ margin: '0.25rem 0', padding: '0.75rem 0.9rem', fontSize: '1.15rem', lineHeight: 1.45, fontWeight: 600, color: '#fef3c7', background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.5)', borderRadius: 10, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>📝 <TextoConEnlaces texto={r.notes} /></p>}
          {r.extras && r.extras.filter(e => e.name !== '__hide_tolls__').length > 0 && (
            <div>
              <p style={{ margin: '0 0 0.25rem', fontWeight: 600 }}>Extras:</p>
              {r.extras.filter(e => e.name !== '__hide_tolls__').map((e, i) => (
                <p key={i} style={{ margin: '0 0 0.1rem', color: '#9ca3af' }}>• {e.name} ×{e.quantity ?? 1}</p>
              ))}
            </div>
          )}
          {paid ? (
            <div style={{ marginTop: '0.25rem', padding: '0.6rem 0.75rem', borderRadius: 8, background: 'rgba(239,68,68,0.15)', border: '1px solid #ef4444', color: '#f87171', fontWeight: 700 }}>
              <div>⚠️ NO COBRAR AL CLIENTE, YA ESTÁ PAGADO ⚠️</div>
              <div style={{ fontSize: '1.1rem' }}>{a.is_assignee ? 'Tu importe' : 'Importe conductor'}: {(Number(r.price_total || 0) - Number(a.company_commission || 0)).toFixed(2).replace('.', ',')} €</div>
            </div>
          ) : (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.25rem' }}>
              <span>Pago cliente:</span>
              <strong style={{ color: '#f59e0b' }}>Cobrar en destino</strong>
            </div>
          )}
          {!paid && r.price_total != null && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Precio del servicio:</span>
              <strong>{Number(r.price_total).toFixed(2)} €</strong>
            </div>
          )}
          {!paid && a.company_commission != null && Number(a.company_commission) !== 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Comisión empresa:</span>
              <strong style={{ color: '#f59e0b' }}>{Number(a.company_commission).toFixed(2)} €</strong>
            </div>
          )}
          {!paid && a.driver_cost > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{a.is_assignee ? 'Tu importe' : 'Importe conductor'}:</span>
              <strong style={{ color: '#4ade80' }}>{a.driver_cost.toFixed(2)} €</strong>
            </div>
          )}
          {cancelled && (
            <p style={{ margin: '0.5rem 0 0', color: '#f87171', fontWeight: 700 }}>
              ⚠️ {a.company_name || 'La empresa'} ha cancelado este servicio.
            </p>
          )}
          {cancelled && a.is_assignee && (
            <button className="btn-primary" disabled={busy} onClick={ackCancel}
              style={{ marginTop: '0.75rem', width: '100%', background: '#dc2626' }}>
              Entendido, borrar servicio
            </button>
          )}
          {cancelled && !a.is_assignee && (
            <p style={{ margin: '0.5rem 0 0', color: '#f87171', fontWeight: 600 }}>
              Esperando a que {a.driver_name || 'el conductor'} confirme la cancelación.
            </p>
          )}
          {waitingOther && (
            <p style={{ margin: '0.5rem 0 0', color: '#fbbf24', fontWeight: 600 }}>
              Esperando a que {a.driver_name || 'el conductor'} {a.change_pending ? 'acepte el cambio' : 'lo acepte'}.
            </p>
          )}
          {toAssign && (
            <p style={{ margin: '0.5rem 0 0', color: '#f87171', fontWeight: 600 }}>
              {a.rejected_by_name} lo ha rechazado. Hazlo tú, pásaselo a otro conductor desde la web o devuélvelo a {a.company_name || 'la empresa'}.
            </p>
          )}
          {a.can_respond && a.change_pending && (
            <p style={{ margin: '0.5rem 0 0', color: '#f87171', fontWeight: 600 }}>
              Han cambiado datos de este servicio. Revísalos y acepta el cambio o rechaza el servicio.
            </p>
          )}
          {a.can_respond && (
            <div style={{ display: 'flex', gap: 8, marginTop: '0.75rem' }} onClick={e => e.stopPropagation()}>
              <button className="btn-primary" disabled={busy} onClick={() => respond(true)}
                style={{ flex: 1, background: '#16a34a' }}>
                {toAssign ? 'Lo hago yo' : a.change_pending ? 'Aceptar cambio' : 'Aceptar servicio'}
              </button>
              <button className="btn-ghost" disabled={busy} onClick={() => respond(false)}
                style={{ flex: 1, color: '#f87171', borderColor: '#f87171' }}>
                {toAssign ? `Devolver a ${a.company_name || 'la empresa'}` : a.change_pending ? 'Rechazar servicio' : 'Rechazar'}
              </button>
            </div>
          )}
          {!a.can_respond && a.can_return && a.assignment_status === 'pending' && !isPast && (
            <button className="btn-ghost" disabled={busy} onClick={giveBack}
              style={{ marginTop: '0.75rem', width: '100%', color: '#f87171', borderColor: '#f87171' }}>
              Cancelar y devolver servicio
            </button>
          )}
          {error && <p style={{ margin: '0.5rem 0 0', color: '#f87171' }}>{error}</p>}
        </div>
      )}
    </div>
  );
}

export default function MyRides({ driver }: { driver: DriverCtx }) {
  const [upcoming, setUpcoming] = useState<Assignment[]>([]);
  const [past, setPast]         = useState<Assignment[]>([]);
  const [loading, setLoading]   = useState(true);
  const [showPast, setShowPast] = useState(false);
  const [onlyDriver, setOnlyDriver] = useState<string>('');
  const [day, setDay] = useState<string>('');

  // Con conductores a su cargo (cuenta de autónomo o empresa) puede ver los viajes de cada uno. Se agrupa
  // por nombre: el dueño tiene una ficha en su cuenta y otra como colaborador de cada empresa.
  const team = Array.from(new Set([...upcoming, ...past].map(a => a.driver_name).filter((n): n is string => !!n)))
    .sort((x, y) => x.localeCompare(y)).map(n => [n, n] as [string, string]);
  const byDriver = (list: Assignment[]) => onlyDriver ? list.filter(a => a.driver_name === onlyDriver) : list;
  const shownUpcoming = byDriver(upcoming);
  const shownPast = byDriver(past);

  // Filtro por día (hoy, mañana o cualquier fecha, pasada o futura), en hora de España.
  const dayKey = (d: Date | string) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  const today = dayKey(new Date());
  const tomorrow = dayKey(new Date(Date.now() + 86400000));
  const ofDay = day
    ? [...shownPast, ...shownUpcoming].filter(a => dayKey(a.reservation.pickup_datetime) === day)
        .sort((x, y) => new Date(x.reservation.pickup_datetime).getTime() - new Date(y.reservation.pickup_datetime).getTime())
    : [];
  const dayLabel = day === today ? 'hoy' : day === tomorrow ? 'mañana'
    : day ? new Date(`${day}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }) : '';

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data, error } = await supabase.rpc('get_fleet_rides', { p_driver_id: driver.driverId });
      if (error) { console.error('get_my_rides error:', error); return; }
      const all: Assignment[] = (data || []).map((row: any) => ({
        id: row.assignment_id,
        assignment_status: row.assignment_status,
        driver_cost: row.driver_cost,
        driver_name: row.driver_name ?? null,
        awaiting_acceptance: !!row.awaiting_acceptance,
        company_commission: row.company_commission ?? null,
        is_assignee: !!row.is_assignee,
        can_return: !!row.can_return,
        change_pending: !!row.change_pending,
        payment_status: row.payment_status ?? null,
        company_name: row.company_name ?? null,
        welcome_sign_name: row.welcome_sign_name ?? null,
        cancel_notice: !!row.cancel_notice,
        rejected_by_name: row.rejected_by_name || null,
        can_respond: !!row.can_respond,
        reservation: {
          id: row.reservation_id,
          guest_name: row.guest_name,
          guest_phone: row.guest_phone,
          pickup_location: row.pickup_location,
          dropoff_location: row.dropoff_location,
          pickup_datetime: row.pickup_datetime,
          return_datetime: row.return_datetime,
          pax: row.pax,
          vehicle_type: row.vehicle_type,
          flight_number: row.flight_number,
          notes: row.notes,
          price_total: row.price_total,
          payment_method: row.payment_method,
          extras: row.extras,
        },
      }));
      setUpcoming(all.filter(a => new Date(a.reservation.pickup_datetime) >= new Date()).reverse());
      setPast(all.filter(a => new Date(a.reservation.pickup_datetime) < new Date()));
    } finally {
      setLoading(false);
    }
  }, [driver.driverId]);

  useEffect(() => { load(); }, [load]);

  // Los servicios que asigna la oficina aparecen al momento: la base de datos avisa de cada cambio en
  // las asignaciones del conductor. Al volver a la app y cada 2 min se recarga por si se perdió algún aviso.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') load(true); };
    const channel = supabase.channel(`rides-${driver.driverId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'driver_assignments' }, () => load(true))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, () => load(true))
      .subscribe();
    const timer = setInterval(refresh, 2 * 60 * 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      supabase.removeChannel(channel);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load, driver.driverId]);

  return (
    <div className="safe-top safe-bottom page-content">
      <div style={{ padding: '1rem 1rem 0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0 }}>Mis viajes</h1>
          <p style={{ color: '#6b7280', fontSize: '0.8rem', margin: '2px 0 0' }}>
            {day ? `${ofDay.length} ${ofDay.length === 1 ? 'viaje' : 'viajes'} ${dayLabel}` : `${shownUpcoming.length} próximos · ${shownPast.length} realizados`}
          </p>
        </div>
        <button className="btn-ghost" onClick={() => load()} style={{ padding: '0.4rem 0.75rem' }}>
          <RefreshCw size={14} />
        </button>
      </div>
      <hr className="divider" style={{ margin: '0.5rem 1rem' }} />

      {team.length > 1 && (
        <div style={{ padding: '0 1rem 0.75rem' }}>
          <select
            value={onlyDriver}
            onChange={e => setOnlyDriver(e.target.value)}
            style={{
              width: '100%', padding: '0.6rem 0.8rem', borderRadius: 10, fontSize: '0.9rem', fontWeight: 600,
              background: '#1f1f3a', color: 'white', border: '1px solid #4f46e5', outline: 'none',
            }}
          >
            <option value="">Todos los conductores ({upcoming.length + past.length})</option>
            {team.map(([id, name]) => (
              <option key={id} value={id}>
                {name} ({[...upcoming, ...past].filter(a => a.driver_name === id).length})
              </option>
            ))}
          </select>
        </div>
      )}


      <div style={{ padding: '0 1rem 0.75rem', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        {([[today, 'Hoy'], [tomorrow, 'Mañana']] as const).map(([v, label]) => (
          <button key={label} onClick={() => setDay(d => d === v ? '' : v)}
            style={{
              padding: '0.45rem 0.9rem', borderRadius: 999, fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer',
              background: day === v ? '#4f46e5' : '#1f1f3a', color: day === v ? 'white' : '#c7d2fe',
              border: `1px solid ${day === v ? '#4f46e5' : '#3730a3'}`,
            }}>
            {label}
          </button>
        ))}
        {/* En iPhone el campo de fecha vacío no se ve: botón visible con el selector nativo transparente encima. */}
        <label style={{
          position: 'relative', overflow: 'hidden', display: 'inline-flex', alignItems: 'center', gap: 6,
          padding: '0.45rem 0.9rem', borderRadius: 999, fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer',
          background: day && day !== today && day !== tomorrow ? '#4f46e5' : '#1f1f3a',
          color: day && day !== today && day !== tomorrow ? 'white' : '#c7d2fe', border: '1px solid #3730a3',
        }}>
          📅 {day && day !== today && day !== tomorrow
            ? new Date(`${day}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: '2-digit' })
            : 'Fecha'}
          <input type="date" value={day} onChange={e => setDay(e.target.value)} aria-label="Buscar por fecha"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', border: 'none' }} />
        </label>
      </div>

      {loading && <div className="spinner" />}

      {!loading && day && (
        <div style={{ padding: '0 1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {ofDay.length === 0 && (
            <div className="empty-state">
              <Calendar size={40} />
              <p>No hay viajes {dayLabel}</p>
            </div>
          )}
          {ofDay.map(a => <RideCard key={a.id} a={a} onChanged={load} />)}
        </div>
      )}

      {!loading && !day && (
        <div style={{ padding: '0 1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {shownUpcoming.length === 0 && !showPast && (
            <div className="empty-state">
              <Calendar size={40} />
              <p>No tienes viajes próximos asignados</p>
            </div>
          )}
          {shownUpcoming.map(a => <RideCard key={a.id} a={a} onChanged={load} />)}

          {shownPast.length > 0 && (
            <button
              className="btn-ghost"
              onClick={() => setShowPast(v => !v)}
              style={{ marginTop: '0.5rem' }}
            >
              {showPast ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              {showPast ? 'Ocultar realizados' : `Ver ${shownPast.length} viajes realizados`}
            </button>
          )}

          {showPast && shownPast.map(a => <RideCard key={a.id} a={a} onChanged={load} />)}
        </div>
      )}
    </div>
  );
}

function Calendar({ size }: { size: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>;
}
