import { useEffect, useMemo, useState } from 'react';
import { Check as CheckIcon, X, Trash2, Pencil, Search, ExternalLink, Copy, ListChecks, Plus, Star } from 'lucide-react';
import { useStore } from '../lib/store';
import { api } from '../lib/backend';
import { Modal, PageHead, Seg, Text, Select } from '../components/ui';

// Reseñas que dejan los clientes en forwinnersec.com/resena. Entran como pendientes y solo se publican al aprobarlas.
// Aquí se ve el correo completo; la web nunca lo muestra.

const TABS = [
  { value: 'pending', label: 'Pendientes', tone: 'tag-warn' },
  { value: 'approved', label: 'Aprobadas', tone: 'tag-ok' },
  { value: 'rejected', label: 'Rechazadas', tone: 'tag-bad' },
];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const monthLabel = (k) => { const m = +String(k || '').slice(5, 7); return m ? `${MESES[m - 1]} ${String(k).slice(0, 4)}` : '—'; };
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const fmt = (d) => (d ? new Date(d.replace(' ', 'T') + 'Z').toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

function MonthPicker({ label, hint, value, onChange }) {
  const [y, m] = String(value || '').split('-');
  const now = new Date().getFullYear();
  const years = Array.from({ length: now - 1999 }, (_, i) => String(now - i));
  return (
    <label className="field">
      <span>{label}</span>
      <div className="row" style={{ gap: 8 }}>
        <select value={m || ''} onChange={(e) => onChange(`${y || now}-${e.target.value}`)} style={{ flex: 1.3 }}>
          {MESES.map((x, i) => <option key={x} value={String(i + 1).padStart(2, '0')}>{x[0].toUpperCase() + x.slice(1)}</option>)}
        </select>
        <select value={y || ''} onChange={(e) => onChange(`${e.target.value}-${m || '01'}`)} style={{ flex: 1 }}>
          {years.map((x) => <option key={x}>{x}</option>)}
        </select>
      </div>
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export default function Reviews() {
  const { notify, siteUrl } = useStore();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('pending');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [svc, setSvc] = useState(null);

  const load = () => api.get('reviews').then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.value, (rows || []).filter((r) => r.status === t.value).length])), [rows]);
  const list = useMemo(() => {
    const s = q.toLowerCase();
    return (rows || [])
      .filter((r) => r.status === tab)
      .filter((r) => !s || `${r.name} ${r.email} ${r.service} ${r.body}`.toLowerCase().includes(s))
      .sort((a, b) => (tab === 'approved' ? String(b.shown_month).localeCompare(String(a.shown_month)) : 0) || b.id - a.id);
  }, [rows, tab, q]);
  const approved = (rows || []).filter((r) => r.status === 'approved');
  const avg = approved.length ? (approved.reduce((s, r) => s + r.rating, 0) / approved.length).toFixed(1) : '—';
  const nTest = (rows || []).filter((r) => r.is_test).length;

  async function patch(r, data, msg) {
    try {
      const out = await api.patch(`reviews/${r.id}`, data);
      setRows((rs) => rs.map((x) => (x.id === r.id ? out : x)));
      if (msg) notify(msg);
      return out;
    } catch (e) { notify(e.message, 'bad'); return null; }
  }
  async function remove(r) {
    try {
      await api.del(`reviews/${r.id}`);
      setRows((rs) => rs.filter((x) => x.id !== r.id));
      notify('Reseña eliminada');
    } catch (e) { notify(e.message, 'bad'); }
    setDel(null);
  }
  async function saveEdit() {
    const { id, name, email, service, rating, body, service_month, shown_month, status } = edit;
    const out = await patch({ id }, { name, email, service, rating: Number(rating), body, service_month, shown_month, status }, 'Cambios guardados');
    if (out) setEdit(null);
  }

  const formUrl = `${(siteUrl || 'https://forwinnersec.com').replace(/\/$/, '')}/resena`;

  if (error) return <div className="alert bad">{error}</div>;
  if (!rows) return <div className="empty">Cargando…</div>;

  return (
    <>
      <PageHead title="Reseñas" desc="Lo que dejan tus clientes en el formulario de la web. Nada se publica hasta que lo apruebas. El correo solo se ve aquí.">
        <button className="btn" onClick={() => api.get('reviews/config').then(setSvc).catch((e) => notify(e.message, 'bad'))}><ListChecks size={16} /> Servicios del formulario</button>
        <button className="btn primary" onClick={() => navigator.clipboard.writeText(formUrl).then(() => notify('Enlace copiado: pégalo en WhatsApp para tus clientes'))}><Copy size={16} /> Copiar enlace del formulario</button>
      </PageHead>

      <div className="grid g4 kpis" style={{ marginBottom: 14 }}>
        <div className="card kpi"><div className="l">Pendientes</div><div className="v">{counts.pending}</div></div>
        <div className="card kpi"><div className="l">Publicadas</div><div className="v">{counts.approved}</div></div>
        <div className="card kpi"><div className="l">Promedio publicado</div><div className="v">{avg} <Star size={18} style={{ verticalAlign: '-2px', color: '#c9a13b' }} /></div></div>
        <div className="card kpi"><div className="l">Formulario</div><div className="small" style={{ marginTop: 6 }}><a href={formUrl} target="_blank" rel="noopener">{formUrl.replace(/^https?:\/\//, '')} <ExternalLink size={12} /></a></div></div>
      </div>

      {nTest > 0 && <div className="alert" style={{ marginBottom: 14 }}>Hay {nTest} reseñas de prueba (su nombre termina en «(prueba)»). Para borrarlas todas, ejecuta en la carpeta del sitio:<code style={{ display: 'block', marginTop: 6, overflowWrap: 'anywhere' }}>npx wrangler d1 execute for-winners-db --remote --command="DELETE FROM reviews WHERE is_test = 1"</code></div>}

      <div className="card" style={{ marginBottom: 14 }}>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <Seg value={tab} onChange={setTab} options={TABS.map((t) => ({ value: t.value, label: `${t.label} (${counts[t.value]})` }))} />
          <div className="row grow" style={{ maxWidth: 380 }}>
            <Search size={16} className="muted" />
            <input className="input grow" placeholder="Buscar nombre, correo, servicio…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
      </div>

      {!list.length && <div className="empty">{q ? `Nada coincide con «${q}».` : tab === 'pending' ? 'No hay reseñas por revisar. Comparte el enlace del formulario con tus clientes.' : 'No hay reseñas aquí.'}</div>}

      <div className="rv-admin">
        {list.map((r) => (
          <div key={r.id} className="card rv-item">
            <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
              {r.has_photo
                ? <a href={`/api/reviews/${r.id}/photo?v=${encodeURIComponent(r.photo_at || '')}`} target="_blank" rel="noopener"><img className="rv-photo" src={`/api/reviews/${r.id}/photo?v=${encodeURIComponent(r.photo_at || '')}`} alt={`Foto de ${r.name}`} /></a>
                : <span className="rv-photo rv-photo-none" aria-hidden="true">{String(r.name || '?').trim()[0]?.toUpperCase()}</span>}
              <div className="grow" style={{ minWidth: 200 }}>
                <b>{r.name}</b> {r.is_test ? <span className="chip tag-mut">prueba</span> : null}
                <div className="small"><a href={`mailto:${r.email}`}>{r.email}</a></div>
                <div className="small muted">{r.service || 'Sin servicio'} · servicio en {monthLabel(r.service_month)} · recibida {fmt(r.created_at)}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="rv-stars" aria-label={`${r.rating} de 5`}>{stars(r.rating)}</div>
                <div className="small">Se muestra: <b>{monthLabel(r.shown_month)}</b></div>
              </div>
            </div>
            <p className="rv-body">{r.body}</p>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {r.status !== 'approved' && <button className="btn sm primary" onClick={() => patch(r, { status: 'approved' }, 'Publicada en la web')}><CheckIcon size={14} /> Aprobar</button>}
              {r.status !== 'rejected' && <button className="btn sm" onClick={() => patch(r, { status: 'rejected' }, 'Reseña rechazada')}><X size={14} /> Rechazar</button>}
              {r.status !== 'pending' && <button className="btn sm ghost" onClick={() => patch(r, { status: 'pending' }, 'Vuelta a pendientes')}>Pasar a pendiente</button>}
              <span className="grow" />
              {r.has_photo ? <button className="btn sm ghost" onClick={() => patch(r, { photo: null }, 'Foto quitada')}>Quitar foto</button> : null}
              <button className="btn sm" onClick={() => setEdit({ ...r })}><Pencil size={14} /> Editar</button>
              <button className="btn sm danger" onClick={() => setDel(r)}><Trash2 size={14} /> Eliminar</button>
            </div>
          </div>
        ))}
      </div>

      {edit && (
        <Modal title="Editar reseña" onClose={() => setEdit(null)} wide
          footer={<><button className="btn" onClick={() => setEdit(null)}>Cancelar</button><button className="btn primary" onClick={saveEdit}>Guardar</button></>}>
          <div className="grid g2">
            <Text label="Nombre (se publica)" value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} maxLength={80} />
            <Text label="Correo (no se publica)" value={edit.email} onChange={(v) => setEdit({ ...edit, email: v })} type="email" />
            <Text label="Servicio (no se publica)" value={edit.service} onChange={(v) => setEdit({ ...edit, service: v })} maxLength={80} />
            <Select label="Calificación" value={String(edit.rating)} onChange={(v) => setEdit({ ...edit, rating: Number(v) })}
              options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${stars(n)}  (${n})` }))} />
            <MonthPicker label="Mes del servicio (lo indicó el cliente)" value={edit.service_month} onChange={(v) => setEdit({ ...edit, service_month: v })} />
            <MonthPicker label="Fecha que se muestra en la web" hint="Por defecto, el mes del servicio. Corrígela si el cliente se equivocó." value={edit.shown_month} onChange={(v) => setEdit({ ...edit, shown_month: v })} />
            <Select label="Estado" value={edit.status} onChange={(v) => setEdit({ ...edit, status: v })} options={TABS.map((t) => ({ value: t.value, label: t.label.replace(/s$/, '') }))} />
          </div>
          <Text label="Reseña (se publica)" area rows={6} value={edit.body} onChange={(v) => setEdit({ ...edit, body: v })} maxLength={1500} hint={`${String(edit.body || '').trim().length} / 1500 · mínimo 20`} />
        </Modal>
      )}

      {del && (
        <Modal title="¿Eliminar esta reseña?" onClose={() => setDel(null)}
          footer={<><button className="btn" onClick={() => setDel(null)}>Cancelar</button><button className="btn danger" onClick={() => remove(del)}><Trash2 size={14} /> Eliminar</button></>}>
          <p>Se borrará para siempre la reseña de <b>{del.name}</b>. Si solo quieres que no se vea en la web, usa «Rechazar».</p>
        </Modal>
      )}

      {svc && <ServicesDialog value={svc} onClose={() => setSvc(null)} notify={notify} />}
    </>
  );
}

function ServicesDialog({ value, onClose, notify }) {
  const [list, setList] = useState(value.services);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await api.put('reviews/config', { services: list });
      notify('Lista de servicios guardada');
      onClose();
    } catch (e) { notify(e.message, 'bad'); }
    setBusy(false);
  }
  const move = (i, d) => { const a = [...list]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setList(a); };
  return (
    <Modal title="Servicios del formulario" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy} onClick={save}>Guardar</button></>}>
      <p className="small muted" style={{ marginTop: 0 }}>Es la lista desplegable «Servicio que contrataste» del formulario. Los cambios se ven en la web al momento.</p>
      <div className="grid" style={{ gap: 8 }}>
        {list.map((s, i) => (
          <div key={i} className="row" style={{ gap: 6 }}>
            <input className="input grow" value={s} maxLength={80} onChange={(e) => setList(list.map((x, k) => (k === i ? e.target.value : x)))} />
            <button className="btn sm ghost icon" onClick={() => move(i, -1)} aria-label="Subir">↑</button>
            <button className="btn sm ghost icon" onClick={() => move(i, 1)} aria-label="Bajar">↓</button>
            <button className="btn sm ghost icon danger" onClick={() => setList(list.filter((_, k) => k !== i))} aria-label="Quitar"><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
      <button className="btn sm" style={{ marginTop: 10 }} onClick={() => setList([...list, ''])}><Plus size={14} /> Agregar servicio</button>
    </Modal>
  );
}
