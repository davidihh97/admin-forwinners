// Plataforma → Pagos y estudiantes: comprobantes por verificar (activar / rechazar) y cuentas de estudiantes.
import { useCallback, useEffect, useState } from 'react';
import { Check, X, Image as ImageIcon, MessageCircle, RefreshCw, Search, ExternalLink, Pencil, KeyRound, Copy } from 'lucide-react';
import { useStore } from '../lib/store';
import { api } from '../lib/backend';
import { waLink, firstName } from '../lib/people';
import { Modal, PageHead, Seg, Kpi, Text, Num } from '../components/ui';

const STATUS = {
  review: ['Por verificar', 'tag-warn'],
  pending: ['Sin comprobante', 'tag-mut'],
  paid: ['Activado', 'tag-ok'],
  rejected: ['Rechazado', 'tag-bad'],
  expired: ['Vencido', 'tag-mut'],
};
const usd = (c) => `$${(c / 100).toFixed(2)}`;
const when = (ms) => (ms ? new Date(ms).toLocaleString('es-EC', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const day = (ms) => (ms ? new Date(ms).toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export default function PlatformPayments({ onChange }) {
  const [tab, setTab] = useState('review');
  const [sum, setSum] = useState(null);
  const refreshSum = useCallback(() => api.get('platform/summary').then((s) => { setSum(s); onChange?.(s); }).catch(() => {}), [onChange]);
  useEffect(() => { refreshSum(); }, [refreshSum]);

  return (
    <>
      <PageHead title="Plataforma · Pagos" desc="Estudiantes de platform.forwinnersec.com. Verifica la transferencia en el banco (o en el correo que llega a pagos@forwinnersec.com) y activa el acceso.">
        <a className="btn ghost" href="https://platform.forwinnersec.com" target="_blank" rel="noopener"><ExternalLink size={15} /> Abrir plataforma</a>
      </PageHead>
      {sum && (
        <div className="grid g4" style={{ marginBottom: 14 }}>
          <Kpi label="Por verificar" value={sum.review} tone={sum.review ? 'warn' : undefined} onClick={() => setTab('review')} />
          <Kpi label="Sin comprobante" value={sum.pending} onClick={() => setTab('pending')} />
          <Kpi label="Estudiantes con acceso" value={sum.active} sub={`${sum.students} cuentas en total`} onClick={() => setTab('students')} />
          <Kpi label="Cambios sin publicar" value={sum.unpublished} sub="en el editor" />
        </div>
      )}
      <div className="card" style={{ marginBottom: 14 }}>
        <Seg value={tab} onChange={setTab} options={[
          { value: 'review', label: `Por verificar${sum?.review ? ` (${sum.review})` : ''}` },
          { value: 'pending', label: 'Sin comprobante' },
          { value: 'paid', label: 'Activados' },
          { value: 'rejected', label: 'Rechazados' },
          { value: 'students', label: 'Estudiantes' },
        ]} />
      </div>
      {tab === 'students' ? <Students onChange={refreshSum} /> : <Orders status={tab} onChange={refreshSum} />}
    </>
  );
}

function Orders({ status, onChange }) {
  const { notify } = useStore();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [img, setImg] = useState(null);
  const [act, setAct] = useState(null); // { order, kind: 'approve'|'reject', note, days }
  const load = useCallback(() => {
    setRows(null);
    api.get(`platform/orders?status=${status}&q=${encodeURIComponent(q)}`).then(setRows).catch((e) => { setRows([]); notify(e.message, 'bad'); });
  }, [status, q, notify]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const showImg = async (o) => {
    setImg({ o, src: null });
    try {
      const r = await api.get(`platform/orders/${o.id}/receipt`);
      setImg({ o, src: r.image });
    } catch (e) {
      notify(e.message, 'bad');
      setImg(null);
    }
  };
  const run = async () => {
    try {
      await api.post(`platform/orders/${act.order.id}/${act.kind}`, { note: act.note, days: act.days });
      notify(act.kind === 'approve' ? `Acceso activado para ${firstName(act.order.name)}` : 'Pago rechazado');
      const o = act.order;
      setAct(null);
      load();
      onChange();
      if (act.kind === 'approve') {
        const link = waLink(o.phone, `Hola ${firstName(o.name)}, verificamos tu pago y ya tienes acceso a la Plataforma For Winners: https://platform.forwinnersec.com ¡Éxitos!`);
        if (link && confirm('¿Avisar al estudiante por WhatsApp?')) window.open(link, '_blank', 'noopener');
      }
    } catch (e) {
      notify(e.message, 'bad');
    }
  };

  return (
    <div className="card">
      <div className="card-h">
        <Search size={16} />
        <input className="input grow" style={{ maxWidth: 380 }} placeholder="Buscar nombre, cédula, correo, código o comprobante" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn ghost sm" onClick={load}><RefreshCw size={14} /> Actualizar</button>
      </div>
      {!rows ? <div className="empty">Cargando…</div> : !rows.length ? (
        <div className="empty">{status === 'review' ? 'No hay comprobantes por verificar. 🎉' : 'Nada por aquí.'}</div>
      ) : (
        <div className="table-wrap">
          <table className="t">
            <thead><tr><th>Estudiante</th><th>Código</th><th>Monto</th><th>Comprobante</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {rows.map((o) => {
                const [label, tag] = STATUS[o.status] || [o.status, 'tag-mut'];
                const wa = waLink(o.phone, `Hola ${firstName(o.name)}, te escribimos de For Winners por tu pago de la plataforma (código ${o.code}).`);
                return (
                  <tr key={o.id}>
                    <td><b>{o.name}</b><div className="small muted">{o.cedula} · {o.email} · {o.phone}</div></td>
                    <td><code>{o.code}</code><div className="small muted">{when(o.created_at)}</div></td>
                    <td>{usd(o.amount_cents)}</td>
                    <td>
                      {o.receipt_ref && <div>N.º {o.receipt_ref}</div>}
                      {o.has_img ? <button className="btn ghost sm" onClick={() => showImg(o)}><ImageIcon size={14} /> Ver foto</button> : null}
                      {o.receipt_at ? <div className="small muted">{when(o.receipt_at)}</div> : !o.receipt_ref && <span className="small muted">Por WhatsApp o aún no envía</span>}
                      {o.terms_at ? <div className="small muted" title="Aceptó los términos y que la compra es definitiva al enviar el comprobante">Términos v{o.terms_version} ✓</div> : o.student_terms && <div className="small muted" title="Aceptó los términos al registrarse">Términos v{o.student_terms} (registro)</div>}
                    </td>
                    <td>
                      <span className={`chip ${tag}`}>{label}</span>
                      {o.paid_at && <div className="small muted">{when(o.paid_at)} · {String(o.paid_by || '').replace('admin:', '')}</div>}
                      {o.note && <div className="small muted">{o.note}</div>}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      {wa && <a className="btn ghost icon sm" href={wa} target="_blank" rel="noopener" title="Escribir por WhatsApp"><MessageCircle size={15} /></a>}
                      {(o.status === 'review' || o.status === 'pending' || o.status === 'rejected') && (
                        <>
                          <button className="btn ok sm" onClick={() => setAct({ order: o, kind: 'approve', note: '', days: 0 })}><Check size={14} /> Activar</button>{' '}
                          {o.status !== 'rejected' && <button className="btn danger sm" onClick={() => setAct({ order: o, kind: 'reject', note: '' })}><X size={14} /> Rechazar</button>}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {img && (
        <Modal title={`Comprobante · ${img.o.name}`} onClose={() => setImg(null)} wide>
          {img.src ? <img src={img.src} alt="Comprobante" style={{ maxWidth: '100%', borderRadius: 10 }} /> : <div className="empty">Cargando…</div>}
        </Modal>
      )}
      {act && (
        <Modal
          title={act.kind === 'approve' ? `Activar acceso · ${act.order.name}` : `Rechazar pago · ${act.order.name}`}
          onClose={() => setAct(null)}
          footer={<>
            <button className="btn ghost" onClick={() => setAct(null)}>Cancelar</button>
            <button className={`btn ${act.kind === 'approve' ? 'ok' : 'danger'}`} onClick={run}>{act.kind === 'approve' ? 'Activar acceso' : 'Rechazar'}</button>
          </>}
        >
          {act.kind === 'approve' ? (
            <>
              <div className="alert info" style={{ marginBottom: 12 }}>Confirma que recibiste {usd(act.order.amount_cents)} con el código <b>{act.order.code}</b> (o el comprobante {act.order.receipt_ref || 'que envió por WhatsApp'}). El estudiante entra al curso en segundos.</div>
              <Num label="Días de acceso" hint="Déjalo en 0 para usar los días configurados en el editor (General)." value={act.days} onChange={(v) => setAct({ ...act, days: v })} min={0} />
              <Text label="Nota interna (opcional)" value={act.note} onChange={(v) => setAct({ ...act, note: v })} placeholder="Ej. Pichincha, comprobante 123456" />
            </>
          ) : (
            <Text label="Motivo (el estudiante lo verá en su pantalla de pago)" area rows={3} value={act.note} onChange={(v) => setAct({ ...act, note: v })} placeholder="Ej. No encontramos la transferencia. Revisa el número de cuenta y vuelve a enviar el comprobante." />
          )}
        </Modal>
      )}
    </div>
  );
}

function Students({ onChange }) {
  const { notify } = useStore();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [ext, setExt] = useState(null);
  const [edit, setEdit] = useState(null);
  const [pw, setPw] = useState(null);
  const load = useCallback(() => api.get(`platform/students?q=${encodeURIComponent(q)}`).then(setRows).catch((e) => { setRows([]); notify(e.message, 'bad'); }), [q, notify]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  const act = async (s, action, extra = {}) => {
    if (action === 'suspend' && !confirm(`¿Suspender a ${s.name}? Se cierra su sesión y no podrá ingresar.`)) return;
    try {
      const r = await api.patch(`platform/students/${s.id}`, { action, ...extra });
      if (action === 'password') { setPw({ s, done: r.password }); load(); return; }
      notify(action === 'edit' ? 'Datos guardados' : 'Listo');
      setExt(null);
      setEdit(null);
      load();
      onChange();
    } catch (e) {
      notify(e.message, 'bad');
    }
  };
  const now = Date.now();
  return (
    <div className="card">
      <div className="card-h">
        <Search size={16} />
        <input className="input grow" style={{ maxWidth: 380 }} placeholder="Buscar nombre, cédula, correo o celular" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!rows ? <div className="empty">Cargando…</div> : !rows.length ? <div className="empty">Aún no hay estudiantes registrados.</div> : (
        <div className="table-wrap">
          <table className="t">
            <thead><tr><th>Estudiante</th><th>Estado</th><th>Acceso hasta</th><th>Actividad</th><th /></tr></thead>
            <tbody>
              {rows.map((s) => {
                const active = s.status === 'active' && s.access_until > now;
                const [label, tag] = s.status === 'suspended' ? ['Suspendido', 'tag-bad'] : active ? ['Con acceso', 'tag-ok'] : ['Sin acceso', 'tag-mut'];
                return (
                  <tr key={s.id}>
                    <td><b>{s.name}</b><div className="small muted">{s.cedula} · {s.email} · {s.phone}</div></td>
                    <td><span className={`chip ${tag}`}>{label}</span></td>
                    <td>{day(s.access_until)}</td>
                    <td className="small">{s.attempts} prácticas<div className="muted">Último ingreso: {when(s.last_login)}</div></td>
                    <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      <button className="btn ghost sm" title="Cambiar correo, nombre o celular" onClick={() => setEdit({ s, email: s.email, name: s.name, phone: s.phone })}><Pencil size={13} /> Datos</button>{' '}
                      <button className="btn ghost sm" title="Poner una contraseña nueva" onClick={() => setPw({ s, password: '' })}><KeyRound size={13} /> Contraseña</button>{' '}
                      <button className="btn ghost sm" onClick={() => setExt({ s, days: 30 })}>Extender</button>{' '}
                      {s.status === 'suspended'
                        ? <button className="btn ghost sm" onClick={() => act(s, 'restore')}>Reactivar</button>
                        : <button className="btn ghost sm" onClick={() => act(s, 'suspend')}>Suspender</button>}{' '}
                      <button className="btn ghost sm" title="Cierra su sesión abierta" onClick={() => act(s, 'logout')}>Cerrar sesión</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <Modal title={`Datos de la cuenta · ${edit.s.name}`} onClose={() => setEdit(null)} footer={<><button className="btn ghost" onClick={() => setEdit(null)}>Cancelar</button><button className="btn primary" onClick={() => act(edit.s, 'edit', { email: edit.email, name: edit.name, phone: edit.phone })}>Guardar</button></>}>
          <Text label="Correo (con este ingresa a la plataforma)" type="email" value={edit.email} onChange={(v) => setEdit({ ...edit, email: v })} />
          {edit.email.trim().toLowerCase() !== edit.s.email && <div className="alert warn small">Desde ahora deberá ingresar con <b>{edit.email.trim().toLowerCase() || '…'}</b>. Su contraseña no cambia.</div>}
          <Text label="Nombre y apellido" value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} />
          <Text label="Celular" value={edit.phone} onChange={(v) => setEdit({ ...edit, phone: v })} placeholder="09…" />
        </Modal>
      )}
      {pw && !pw.done && (
        <Modal title={`Nueva contraseña · ${pw.s.name}`} onClose={() => setPw(null)} footer={<><button className="btn ghost" onClick={() => setPw(null)}>Cancelar</button><button className="btn primary" onClick={() => (!pw.password || pw.password.length >= 8 ? act(pw.s, 'password', { password: pw.password }) : notify('Usa al menos 8 caracteres', 'bad'))}>{pw.password ? 'Guardar contraseña' : 'Generar contraseña'}</button></>}>
          <p className="small muted" style={{ marginTop: 0 }}>Por si olvidó su contraseña. Se cierra su sesión abierta y deberá ingresar con la nueva. Después puede cambiarla él mismo en la plataforma.</p>
          <Text label="Contraseña nueva (opcional)" value={pw.password} onChange={(v) => setPw({ ...pw, password: v })} placeholder="Vacío = se genera una temporal" hint="Mínimo 8 caracteres." />
        </Modal>
      )}
      {pw?.done && (
        <Modal title="Contraseña cambiada" onClose={() => setPw(null)} footer={<button className="btn primary" onClick={() => setPw(null)}>Listo</button>}>
          <p style={{ marginTop: 0 }}>Comparte estos datos con <b>{pw.s.name}</b>. Por seguridad, la contraseña no se vuelve a mostrar.</p>
          <div className="linkbox"><span className="mono">Correo: {pw.s.email}<br />Contraseña: <b>{pw.done}</b></span></div>
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn" onClick={() => navigator.clipboard.writeText(pw.done).then(() => notify('Contraseña copiada'), () => notify('No se pudo copiar', 'bad'))}><Copy size={14} /> Copiar</button>
            {pw.s.phone && <a className="btn ok" target="_blank" rel="noopener" href={waLink(pw.s.phone, `Hola ${firstName(pw.s.name)}, te escribimos de For Winners. Tu nueva contraseña para ingresar a la plataforma es: ${pw.done}\nIngresa con tu correo ${pw.s.email} y, si quieres, cámbiala desde tu cuenta.`)}><MessageCircle size={14} /> Enviar por WhatsApp</a>}
          </div>
        </Modal>
      )}
      {ext && (
        <Modal title={`Extender acceso · ${ext.s.name}`} onClose={() => setExt(null)} footer={<><button className="btn ghost" onClick={() => setExt(null)}>Cancelar</button><button className="btn primary" onClick={() => act(ext.s, 'extend', { days: ext.days })}>Extender</button></>}>
          <Num label="Días a sumar" hint="También sirve para dar acceso sin pago (becas, pruebas)." value={ext.days} onChange={(v) => setExt({ ...ext, days: v })} min={1} />
        </Modal>
      )}
    </div>
  );
}
