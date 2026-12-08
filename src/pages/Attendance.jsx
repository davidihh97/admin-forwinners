import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Plus, Pencil, Trash2, Copy, RefreshCw, Download, Link2, Search, Signature as PenLine, UserCheck, Clock, ExternalLink, Timer, Check as CheckIcon, X, ShieldCheck,
} from 'lucide-react';
import { useStore, useTable } from '../lib/store';
import { db, signatures, loadDoc, saveDoc } from '../lib/backend';
import { byId, today, addDays, startOfWeek, fmtDate, dur, hoursNum, clock } from '../lib/people';
import { Modal, PageHead, Seg, Text, Select, Check, Kpi, Field } from '../components/ui';

const TYPES = { student: 'Estudiante', teacher: 'Profesor', other: 'No está en la lista' };
const STATES = { pending: ['Por verificar', 'tag-warn'], approved: ['Aprobada', 'tag-ok'], rejected: ['Rechazada', 'tag-bad'] };
const stateOf = (l) => l.status || 'approved'; // los registros anteriores a la verificación cuentan como aprobados
const valid = (l) => stateOf(l) === 'approved';
const DURATIONS = [30, 45, 60, 90, 120, 150, 180, 240, 300, 360].map((m) => ({ value: String(m), label: dur(m) }));
const monthStart = (iso = today()) => `${iso.slice(0, 7)}-01`;
const prevMonth = () => { const d = new Date(`${monthStart()}T12:00:00`); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString('en-CA'); };
const endOfMonth = (iso) => { const d = new Date(`${iso.slice(0, 7)}-01T12:00:00`); d.setMonth(d.getMonth() + 1); d.setDate(0); return d.toLocaleDateString('en-CA'); };
const toLocalInput = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');
const fromLocal = (day, hhmm) => (day && hhmm ? new Date(`${day}T${hhmm}:00`).toISOString() : null);
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 24);
const durOptions = (m) => (DURATIONS.some((d) => +d.value === +m) || !m ? DURATIONS : [{ value: String(m), label: dur(m) }, ...DURATIONS]);

const StateChip = ({ l }) => { const [label, tag] = STATES[stateOf(l)]; return <span className={`chip ${tag}`}>{label}</span>; };

export default function Attendance() {
  const { notify } = useStore();
  const [tab, setTab] = useState('verificar');
  const [range, setRange] = useState({ since: addDays(today(), -120) });
  const logs = useTable('attendance_log', [], range);
  const people = useTable('people');
  const [edit, setEdit] = useState(null);
  const [manual, setManual] = useState(null);
  const [sig, setSig] = useState(null);
  // Se actualiza sola: cada 30 s y al volver a esta pestaña.
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible') logs.reload(); };
    const t = setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, [logs.reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const t = today();
  const all = logs.rows || [];
  const pending = all.filter((l) => stateOf(l) === 'pending').sort((a, b) => a.check_in.localeCompare(b.check_in));
  const todays = all.filter((l) => l.day === t && stateOf(l) !== 'rejected').sort((a, b) => b.check_in.localeCompare(a.check_in));
  const monthOk = all.filter((l) => l.day >= monthStart() && valid(l));
  const monthMin = monthOk.filter((l) => l.person_type === 'student').reduce((a, l) => a + (l.minutes || 0), 0);
  const pById = byId(people.rows);
  const replace = (row) => logs.setRows((rs) => rs.map((x) => (x.id === row.id ? row : x)));

  async function setState(l, status, extra = {}) {
    try {
      replace(await db.update('attendance_log', l.id, { status, ...extra }));
      notify(status === 'approved' ? `Asistencia de ${l.person_name} aprobada` : status === 'rejected' ? `Asistencia de ${l.person_name} rechazada` : 'Vuelve a estar por verificar');
    } catch (e) { notify(e.message, 'bad'); }
  }
  async function approveMany(list, minutesOf) {
    let n = 0;
    for (const l of list) {
      try { replace(await db.update('attendance_log', l.id, { status: 'approved', minutes: minutesOf(l) })); n++; } catch (e) { notify(`${l.person_name}: ${e.message}`, 'bad'); }
    }
    if (n) notify(`${n} asistencia${n > 1 ? 's' : ''} aprobada${n > 1 ? 's' : ''}`);
  }
  async function remove(l) {
    if (!confirm(`¿Borrar el registro de ${l.person_name} del ${fmtDate(l.day)}?`)) return;
    try {
      await db.remove('attendance_log', l.id);
      logs.setRows((rs) => rs.filter((x) => x.id !== l.id));
      notify('Registro borrado');
    } catch (e) { notify(`No se pudo borrar: ${e.message}`, 'bad'); }
  }
  async function showSig(l) {
    try { setSig({ log: l, ...(await signatures(l.id)) }); } catch (e) { notify(e.message, 'bad'); }
  }
  const openEdit = (l) => setEdit({ ...l, inTime: toLocalInput(l.check_in), minutes: l.minutes || 60 });

  if (logs.error) return <div className="alert bad">{logs.error}</div>;
  const rowActions = (l) => (
    <div className="row" style={{ gap: 2, flexWrap: 'nowrap', justifyContent: 'flex-end' }}>
      {(l.has_sign_in || l.has_sign_out) ? <button className="btn sm ghost icon" title="Ver firma" onClick={() => showSig(l)}><PenLine size={14} /></button> : null}
      {stateOf(l) === 'pending' && <button className="btn sm ok" title="Aprobar" onClick={() => setState(l, 'approved')}><CheckIcon size={13} /> Aprobar</button>}
      {stateOf(l) === 'pending' && <button className="btn sm ghost icon danger" title="Rechazar" onClick={() => setState(l, 'rejected')}><X size={14} /></button>}
      <button className="btn sm ghost icon" title="Editar" onClick={() => openEdit(l)}><Pencil size={14} /></button>
      <button className="btn sm ghost icon danger" title="Borrar" onClick={() => remove(l)}><Trash2 size={14} /></button>
    </div>
  );

  return (
    <>
      <PageHead title="Asistencia" desc="Cada estudiante registra su asistencia una vez con el código QR (4 dígitos del celular y firma). Tú la verificas y la apruebas; si alguien no pudo hacerlo, regístrala a mano.">
        <button className="btn" onClick={() => setTab('enlace')}><Link2 size={16} /> Enlace y código QR</button>
        <button className="btn primary" onClick={() => setManual({ ids: [], day: t, inTime: new Date().toTimeString().slice(0, 5), minutes: 60, notes: '' })}><Plus size={16} /> Registrar a mano</button>
      </PageHead>

      <div className="grid g4 kpis" style={{ marginBottom: 16 }}>
        <Kpi icon={ShieldCheck} label="Por verificar" value={pending.length} sub={pending.length ? 'Revisa y aprueba' : 'Todo revisado'} tone={pending.length ? 'warn' : 'ok'} />
        <Kpi icon={UserCheck} label="Asistieron hoy" value={new Set(todays.map((l) => l.person_id || l.person_name)).size} sub={todays.filter((l) => stateOf(l) === 'pending').length ? `${todays.filter((l) => stateOf(l) === 'pending').length} sin verificar` : 'Todas verificadas'} />
        <Kpi icon={Clock} label="Asistencias este mes" value={monthOk.filter((l) => l.person_type === 'student').length} sub="Aprobadas, de estudiantes" />
        <Kpi icon={Timer} label="Horas de estudiantes este mes" value={`${hoursNum(monthMin)} h`} sub="Solo asistencias aprobadas" />
      </div>

      <div className="tabs">
        <Seg value={tab} onChange={setTab} options={[
          { value: 'verificar', label: `Por verificar${pending.length ? ` (${pending.length})` : ''}` }, { value: 'hoy', label: 'Hoy' }, { value: 'personas', label: 'Por persona' }, { value: 'registro', label: 'Registro completo' }, { value: 'enlace', label: 'Enlace y QR' },
        ]} />
      </div>

      {!logs.rows && tab !== 'enlace' && <div className="empty">Cargando…</div>}

      {logs.rows && tab === 'verificar' && <Pending list={pending} all={all} onApprove={(l, m) => setState(l, 'approved', { minutes: m })} onReject={(l) => setState(l, 'rejected')} onApproveAll={approveMany} onEdit={openEdit} onSig={showSig} />}

      {logs.rows && tab === 'hoy' && (
        <div className="card table-wrap">
          <table className="t">
            <thead><tr><th>Persona</th><th>Hora</th><th className="num">Duración</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {todays.map((l) => (
                <tr key={l.id}>
                  <td><Person l={l} /></td>
                  <td className="mono">{clock(l.check_in)}</td>
                  <td className="num">{dur(l.minutes)}</td>
                  <td><StateChip l={l} /></td>
                  <td>{rowActions(l)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!todays.length && <div className="empty">Nadie ha registrado asistencia hoy. Comparte el <button className="linkish" onClick={() => setTab('enlace')}>código QR</button> o regístrala a mano.</div>}
        </div>
      )}

      {logs.rows && tab === 'personas' && <ByPerson logs={all} people={people.rows || []} range={range} setRange={setRange} onSig={showSig} onEdit={openEdit} />}
      {logs.rows && tab === 'registro' && <FullLog logs={all} range={range} setRange={setRange} actions={rowActions} />}
      {tab === 'enlace' && <KioskSettings />}

      {edit && <EditLog edit={edit} setEdit={setEdit} people={(people.rows || []).filter((p) => p.status === 'active')} pById={pById} onSaved={(row) => {
        replace(row);
        setEdit(null);
        notify('Asistencia guardada');
      }} />}
      {manual && <ManualLog value={manual} set={setManual} people={(people.rows || []).filter((p) => p.status === 'active' && ['student', 'teacher'].includes(p.person_type))} all={all} onSaved={(rows) => {
        logs.setRows((rs) => [...rows, ...rs]);
        setManual(null);
        notify(rows.length > 1 ? `${rows.length} asistencias registradas` : 'Asistencia registrada');
      }} />}

      {sig && (
        <Modal title={`Firma · ${sig.log.person_name}`} onClose={() => setSig(null)}>
          <div className="small muted">{fmtDate(sig.log.day)} · {clock(sig.log.check_in)}</div>
          {sig.sign_in ? <img className="sig-img" src={sig.sign_in} alt="Firma" /> : <span className="muted small">Sin firma</span>}
          {sig.sign_out && <Field label="Firma de salida (registro anterior)"><img className="sig-img" src={sig.sign_out} alt="Firma de salida" /></Field>}
        </Modal>
      )}
    </>
  );
}

/** Firma en miniatura (se carga sola). */
function SigThumb({ l, onOpen }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let live = true;
    if (l.has_sign_in) signatures(l.id).then((r) => live && setSrc(r.sign_in || '')).catch(() => live && setSrc(''));
    else setSrc('');
    return () => { live = false; };
  }, [l.id, l.has_sign_in]);
  if (src === null) return <span className="small muted">…</span>;
  if (!src) return <span className="small muted">Sin firma</span>;
  return <button type="button" className="sig-thumb" onClick={() => onOpen(l)} title="Ver firma grande"><img src={src} alt={`Firma de ${l.person_name}`} /></button>;
}

function Pending({ list, all, onApprove, onReject, onApproveAll, onEdit, onSig }) {
  const [mins, setMins] = useState({});
  const m = (l) => +(mins[l.id] ?? l.minutes ?? 60);
  if (!list.length) return <div className="card"><div className="empty">✓ No hay asistencias por verificar. Las que registren los estudiantes con el código QR aparecerán aquí.</div></div>;
  const sameDay = (l) => all.filter((x) => x.id !== l.id && x.day === l.day && stateOf(x) !== 'rejected' && (l.person_id ? x.person_id === l.person_id : x.person_name === l.person_name)).length;
  return (
    <div className="card table-wrap">
      <div className="card-h">
        <div className="grow small muted">Revisa el nombre, la hora y la firma. Al aprobar, la asistencia cuenta para las horas del estudiante (o del profesor).</div>
        <button className="btn ok" onClick={() => confirm(`¿Aprobar las ${list.length} asistencias?`) && onApproveAll(list, m)}><CheckIcon size={15} /> Aprobar todas ({list.length})</button>
      </div>
      <table className="t">
        <thead><tr><th>Persona</th><th>Día y hora</th><th>Firma</th><th>Duración</th><th /></tr></thead>
        <tbody>
          {list.map((l) => (
            <tr key={l.id}>
              <td>
                <Person l={l} />
                {sameDay(l) > 0 && <div className="small" style={{ color: 'var(--warn, #a15c00)', marginTop: 4 }}>⚠️ Ya tiene otro registro ese día</div>}
              </td>
              <td><div>{fmtDate(l.day)}</div><div className="mono small muted">{clock(l.check_in)}</div></td>
              <td><SigThumb l={l} onOpen={onSig} /></td>
              <td style={{ minWidth: 130 }}>
                <select className="input" value={String(m(l))} onChange={(e) => setMins({ ...mins, [l.id]: +e.target.value })} aria-label="Duración">
                  {durOptions(l.minutes).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </td>
              <td>
                <div className="row" style={{ gap: 4, flexWrap: 'nowrap', justifyContent: 'flex-end' }}>
                  <button className="btn sm ok" onClick={() => onApprove(l, m(l))}><CheckIcon size={13} /> Aprobar</button>
                  <button className="btn sm danger" onClick={() => confirm(`¿Rechazar la asistencia de ${l.person_name}? No contará para sus horas.`) && onReject(l)}><X size={13} /> Rechazar</button>
                  <button className="btn sm ghost icon" title="Editar o vincular" onClick={() => onEdit(l)}><Pencil size={14} /></button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Person({ l }) {
  return (
    <div className="person">
      <span className="avatar">{l.person_name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
      <div>
        <b>{l.person_name}</b>
        <div className="small muted">
          {TYPES[l.person_type] || l.person_type}
          {l.source === 'manual' ? ` · a mano${l.created_by ? ` por ${l.created_by}` : ''}` : ' · con QR'}
          {!l.person_id && <span className="chip tag-warn" style={{ marginLeft: 6 }}>Vincular</span>}
        </div>
      </div>
    </div>
  );
}

function PeriodPicker({ value, onChange }) {
  const t = today();
  const opts = [
    { value: 'week', label: 'Esta semana', from: startOfWeek(t), to: t },
    { value: 'month', label: 'Este mes', from: monthStart(t), to: t },
    { value: 'prev', label: 'Mes anterior', from: prevMonth(), to: endOfMonth(prevMonth()) },
    { value: '90', label: 'Últimos 90 días', from: addDays(t, -89), to: t },
  ];
  return (
    <div className="row">
      <Seg value={value.key} onChange={(k) => { const o = opts.find((x) => x.value === k); onChange({ key: k, from: o.from, to: o.to }); }} options={[...opts, { value: 'custom', label: 'Otras fechas' }]} />
      {value.key === 'custom' && (
        <>
          <input className="input" style={{ width: 'auto' }} type="date" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} aria-label="Desde" />
          <span className="muted">a</span>
          <input className="input" style={{ width: 'auto' }} type="date" value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} aria-label="Hasta" />
        </>
      )}
    </div>
  );
}

function usePeriod(range, setRange) {
  const [period, setPeriod] = useState({ key: 'month', from: monthStart(), to: today() });
  useEffect(() => { if (period.from < range.since) setRange({ since: period.from }); }, [period.from]); // eslint-disable-line react-hooks/exhaustive-deps
  return [period, setPeriod];
}

async function exportXlsx(name, rows) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Asistencia');
  XLSX.writeFile(wb, name);
}

function ByPerson({ logs, people, range, setRange, onSig, onEdit }) {
  const [period, setPeriod] = usePeriod(range, setRange);
  const [type, setType] = useState('student');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const inPeriod = logs.filter((l) => l.day >= period.from && l.day <= period.to && stateOf(l) !== 'rejected');
  const rows = useMemo(() => {
    const m = new Map();
    for (const l of inPeriod) {
      if (type !== 'all' && l.person_type !== type) continue;
      const k = l.person_id ? `p${l.person_id}` : `n${l.person_name}`;
      const r = m.get(k) || { key: k, name: l.person_name, type: l.person_type, minutes: 0, days: new Set(), visits: 0, pending: 0, last: '' };
      if (valid(l)) { r.minutes += l.minutes || 0; r.days.add(l.day); r.visits++; if (l.day > r.last) r.last = l.day; } else r.pending++;
      m.set(k, r);
    }
    // Estudiantes activos que no vinieron en el período
    if (type !== 'teacher') for (const p of people) if (p.person_type === 'student' && p.status === 'active' && !m.has(`p${p.id}`)) m.set(`p${p.id}`, { key: `p${p.id}`, name: p.full_name, type: 'student', minutes: 0, days: new Set(), visits: 0, pending: 0, last: '' });
    return [...m.values()].filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.days.size - a.days.size || b.minutes - a.minutes || a.name.localeCompare(b.name));
  }, [inPeriod, people, type, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const max = Math.max(1, ...rows.map((r) => r.days.size));
  const detail = open && inPeriod.filter((l) => (l.person_id ? `p${l.person_id}` : `n${l.person_name}`) === open.key).sort((a, b) => b.check_in.localeCompare(a.check_in));

  return (
    <div className="card table-wrap">
      <div className="card-h">
        <PeriodPicker value={period} onChange={setPeriod} />
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <Seg value={type} onChange={setType} options={[{ value: 'student', label: 'Estudiantes' }, { value: 'teacher', label: 'Profesores' }, { value: 'other', label: 'No están en la lista' }, { value: 'all', label: 'Todos' }]} />
        <div className="search grow" style={{ maxWidth: 320 }}><Search size={15} /><input placeholder="Buscar persona…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <button className="btn right" onClick={() => exportXlsx(`Asistencia-${period.from}-a-${period.to}.xlsx`, rows.map((r) => ({ Persona: r.name, Tipo: TYPES[r.type], 'Asistencias aprobadas': r.visits, 'Días asistidos': r.days.size, Horas: hoursNum(r.minutes), 'Por verificar': r.pending, 'Última asistencia': r.last })))}><Download size={15} /> Excel</button>
      </div>
      <table className="t">
        <thead><tr><th>Persona</th><th className="num">Asistencias</th><th className="num">Horas</th><th style={{ width: '28%' }} /><th>Última vez</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} style={{ cursor: 'pointer' }} onClick={() => setOpen(r)}>
              <td><b>{r.name}</b>{r.pending > 0 && <span className="chip tag-warn" style={{ marginLeft: 6 }}>{r.pending} por verificar</span>}</td>
              <td className="num">{r.days.size}</td>
              <td className="num"><b>{hoursNum(r.minutes)} h</b></td>
              <td><div className="bar"><div style={{ width: `${(r.days.size / max) * 100}%`, background: r.days.size ? 'var(--accent)' : 'transparent' }} /></div></td>
              <td className="small muted">{r.last ? fmtDate(r.last) : (r.pending ? 'Por verificar' : <span className="chip tag-bad">No vino</span>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <div className="empty">Sin asistencias en este período.</div>}

      {open && (
        <Modal title={open.name} onClose={() => setOpen(null)} wide>
          <div className="grid g3 kpis">
            <Kpi label="Asistencias" value={open.days.size} />
            <Kpi label="Horas" value={`${hoursNum(open.minutes)} h`} />
            <Kpi label="Por verificar" value={open.pending} />
          </div>
          <table className="t">
            <thead><tr><th>Día</th><th>Hora</th><th className="num">Duración</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {detail.map((l) => (
                <tr key={l.id}>
                  <td>{fmtDate(l.day)}</td>
                  <td className="mono">{clock(l.check_in)}</td>
                  <td className="num">{dur(l.minutes)}</td>
                  <td><StateChip l={l} /></td>
                  <td><div className="row" style={{ gap: 2, justifyContent: 'flex-end' }}>
                    {(l.has_sign_in || l.has_sign_out) ? <button className="btn sm ghost icon" onClick={() => onSig(l)} title="Ver firma"><PenLine size={14} /></button> : null}
                    <button className="btn sm ghost icon" onClick={() => { setOpen(null); onEdit(l); }} title="Editar"><Pencil size={14} /></button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!detail.length && <div className="empty">No asistió en este período.</div>}
        </Modal>
      )}
    </div>
  );
}

function FullLog({ logs, range, setRange, actions }) {
  const [period, setPeriod] = usePeriod(range, setRange);
  const [st, setSt] = useState('all');
  const [q, setQ] = useState('');
  const rows = logs.filter((l) => l.day >= period.from && l.day <= period.to && (st === 'all' || stateOf(l) === st) && (!q || l.person_name.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => b.check_in.localeCompare(a.check_in));
  return (
    <div className="card table-wrap">
      <div className="card-h"><PeriodPicker value={period} onChange={setPeriod} /></div>
      <div className="row" style={{ marginBottom: 12 }}>
        <div className="search grow" style={{ maxWidth: 320 }}><Search size={15} /><input placeholder="Buscar persona…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Seg value={st} onChange={setSt} options={[{ value: 'all', label: 'Todas' }, { value: 'pending', label: 'Por verificar' }, { value: 'approved', label: 'Aprobadas' }, { value: 'rejected', label: 'Rechazadas' }]} />
        <button className="btn right" onClick={() => exportXlsx(`Registro-asistencia-${period.from}-a-${period.to}.xlsx`, rows.map((l) => ({ Día: l.day, Persona: l.person_name, Tipo: TYPES[l.person_type], Hora: clock(l.check_in), Minutos: l.minutes || 0, Estado: STATES[stateOf(l)][0], 'Verificado por': l.approved_by || '', Origen: l.source === 'manual' ? `A mano (${l.created_by || ''})` : 'Código QR', Notas: l.notes || '' })))}><Download size={15} /> Excel</button>
      </div>
      <table className="t">
        <thead><tr><th>Día</th><th>Persona</th><th>Hora</th><th className="num">Duración</th><th>Estado</th><th>Origen</th><th /></tr></thead>
        <tbody>
          {rows.slice(0, 500).map((l) => (
            <tr key={l.id}>
              <td className="small">{fmtDate(l.day)}</td>
              <td><b>{l.person_name}</b>{!l.person_id && <span className="chip tag-warn" style={{ marginLeft: 6 }}>Vincular</span>}</td>
              <td className="mono">{clock(l.check_in)}</td>
              <td className="num">{dur(l.minutes)}</td>
              <td><StateChip l={l} />{l.approved_by && <div className="small muted">por {l.approved_by}</div>}</td>
              <td className="small muted">{l.source === 'manual' ? `A mano · ${l.created_by || ''}` : 'Código QR'}</td>
              <td>{actions(l)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 500 && <div className="small muted" style={{ marginTop: 8 }}>Mostrando 500 de {rows.length}. Descarga el Excel para verlos todos.</div>}
      {!rows.length && <div className="empty">Sin registros.</div>}
    </div>
  );
}

/** Registro a mano: una o varias personas a la vez (por ejemplo, todo un grupo de niños). */
function ManualLog({ value, set, people, all, onSaved }) {
  const { notify } = useStore();
  const [q, setQ] = useState('');
  const [type, setType] = useState('student');
  const [busy, setBusy] = useState(false);
  const patch = (p) => set({ ...value, ...p });
  const sel = new Set(value.ids);
  const toggle = (id) => patch({ ids: sel.has(id) ? value.ids.filter((x) => x !== id) : [...value.ids, id] });
  const already = new Set(all.filter((l) => l.day === value.day && stateOf(l) !== 'rejected' && l.person_id).map((l) => l.person_id));
  const list = people.filter((p) => (type === 'all' || p.person_type === type) && (!q || p.full_name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => a.full_name.localeCompare(b.full_name));
  async function save() {
    if (!value.ids.length) return notify('Elige al menos una persona', 'bad');
    if (!value.day || !value.inTime) return notify('Pon el día y la hora', 'bad');
    const dups = value.ids.filter((id) => already.has(id));
    if (dups.length && !confirm(`${dups.length} de las personas elegidas ya tienen asistencia ese día. ¿Registrar de todos modos?`)) return;
    setBusy(true);
    try {
      const byIdMap = Object.fromEntries(people.map((p) => [p.id, p]));
      const rows = value.ids.map((id) => ({ person_id: id, person_name: byIdMap[id].full_name, person_type: byIdMap[id].person_type, day: value.day, check_in: fromLocal(value.day, value.inTime), minutes: +value.minutes || 60, notes: value.notes || null }));
      onSaved(rows.length === 1 ? [await db.add('attendance_log', rows[0])] : (await db.addMany('attendance_log', rows)).filter(Boolean));
    } catch (e) { notify(e.message, 'bad'); }
    setBusy(false);
  }
  return (
    <Modal title="Registrar asistencia a mano" onClose={() => set(null)} wide
      footer={<><button className="btn" onClick={() => set(null)}>Cancelar</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? 'Guardando…' : `Registrar${value.ids.length ? ` (${value.ids.length})` : ''}`}</button></>}>
      <p className="small muted" style={{ marginTop: 0 }}>Para quien no pudo registrarse con el código QR (niños pequeños, olvidos). Queda aprobada directamente. Puedes marcar a varias personas a la vez.</p>
      <div className="grid g3">
        <Text label="Día" type="date" value={value.day} onChange={(v) => patch({ day: v })} />
        <Text label="Hora" type="time" value={value.inTime} onChange={(v) => patch({ inTime: v })} />
        <Select label="Duración" value={String(value.minutes)} onChange={(v) => patch({ minutes: +v })} options={DURATIONS} />
      </div>
      <div className="row" style={{ margin: '6px 0 8px' }}>
        <Seg value={type} onChange={setType} options={[{ value: 'student', label: 'Estudiantes' }, { value: 'teacher', label: 'Profesores' }, { value: 'all', label: 'Todos' }]} />
        <div className="search grow"><Search size={15} /><input placeholder="Buscar persona…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <div className="pick-list">
        {list.map((p) => (
          <label key={p.id} className={`pick-item ${sel.has(p.id) ? 'on' : ''}`}>
            <input type="checkbox" checked={sel.has(p.id)} onChange={() => toggle(p.id)} />
            <span className="grow">{p.full_name}{p.person_type === 'teacher' && <span className="small muted"> · profesor</span>}</span>
            {already.has(p.id) && <span className="chip tag-ok">Ya registrada ese día</span>}
          </label>
        ))}
        {!list.length && <div className="empty">Nadie coincide con «{q}».</div>}
      </div>
      <Text label="Notas" value={value.notes} onChange={(v) => patch({ notes: v })} placeholder="Ej.: niño pequeño, registrado por recepción" />
    </Modal>
  );
}

function EditLog({ edit, setEdit, people, pById, onSaved }) {
  const { notify } = useStore();
  const set = (patch) => setEdit({ ...edit, ...patch });
  async function save() {
    try {
      if (!edit.person_name) return notify('Elige a la persona', 'bad');
      if (!edit.inTime) return notify('Pon la hora', 'bad');
      const payload = {
        person_id: edit.person_id || null, person_name: edit.person_name, person_type: edit.person_type, day: edit.day,
        check_in: fromLocal(edit.day, edit.inTime), minutes: +edit.minutes || null, notes: edit.notes || null,
        ...(edit._statusChanged ? { status: edit.status } : {}),
      };
      onSaved(await db.update('attendance_log', edit.id, payload));
    } catch (e) { notify(e.message, 'bad'); }
  }
  return (
    <Modal title={`Editar asistencia · ${edit.person_name}`} onClose={() => setEdit(null)}
      footer={<><button className="btn" onClick={() => setEdit(null)}>Cancelar</button><button className="btn primary" onClick={save}>Guardar</button></>}>
      <Select label={!edit.person_id ? `Vincular «${edit.person_name}» a una persona de la lista` : 'Persona'} value={String(edit.person_id || '')}
        onChange={(v) => { const p = pById[v]; set(p ? { person_id: p.id, person_name: p.full_name, person_type: p.person_type } : { person_id: '' }); }}
        options={[{ value: '', label: edit.person_id ? 'Elige…' : `${edit.person_name} (no está en la lista)` }, ...people.filter((p) => ['student', 'teacher'].includes(p.person_type)).sort((a, b) => a.full_name.localeCompare(b.full_name)).map((p) => ({ value: String(p.id), label: `${p.full_name}${p.person_type === 'teacher' ? ' · profesor' : ''}` }))]} />
      <div className="grid g3">
        <Text label="Día" type="date" value={edit.day} onChange={(v) => set({ day: v })} />
        <Text label="Hora" type="time" value={edit.inTime} onChange={(v) => set({ inTime: v })} />
        <Select label="Duración" value={String(edit.minutes)} onChange={(v) => set({ minutes: +v })} options={durOptions(edit.minutes)} />
      </div>
      <Field label="Estado"><Seg value={stateOf(edit)} onChange={(v) => set({ status: v, _statusChanged: true })} options={Object.entries(STATES).map(([value, [label]]) => ({ value, label }))} /></Field>
      <Text label="Notas" value={edit.notes} onChange={(v) => set({ notes: v })} />
    </Modal>
  );
}

function KioskSettings() {
  const { notify } = useStore();
  const [cfg, setCfg] = useState(null);
  const [version, setVersion] = useState(null);
  const [qr, setQr] = useState('');
  const link = cfg?.token ? `${location.origin}/firmar?k=${cfg.token}` : '';
  useEffect(() => {
    loadDoc('kiosk').then((r) => { setVersion(r.version); setCfg(kioskDefaults(r.value)); }).catch((e) => notify(e.message, 'bad'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (link) QRCode.toDataURL(link, { margin: 1, width: 360, color: { dark: '#0b2a5b' } }).then(setQr); else setQr(''); }, [link]);

  async function save(next) {
    try {
      const r = await saveDoc('kiosk', next, version);
      setVersion(r.version);
      setCfg(next);
      notify('Guardado');
    } catch (e) { notify(e.message, 'bad'); }
  }
  if (!cfg) return <div className="empty">Cargando…</div>;
  const set = (patch) => save({ ...cfg, ...patch });
  const copy = async () => { try { await navigator.clipboard.writeText(link); notify('Enlace copiado'); } catch { notify('No se pudo copiar', 'bad'); } };

  return (
    <div className="grid g2">
      <div className="card">
        <div className="card-h"><h2 className="grow">Enlace de firma</h2><span className={`chip ${cfg.active && cfg.token ? 'tag-ok' : 'tag-mut'}`}>{cfg.active && cfg.token ? 'Activo' : 'Desactivado'}</span></div>
        {!cfg.token ? (
          <>
            <p className="muted">Crea el enlace para que los estudiantes y profesores registren su asistencia (una vez por día) desde una tablet en recepción o escaneando el código QR con su celular.</p>
            <button className="btn primary" onClick={() => set({ token: token(), active: true })}><Link2 size={16} /> Crear enlace de firma</button>
          </>
        ) : (
          <div className="col">
            <div className="linkbox"><span className="mono small">{link}</span></div>
            <div className="row">
              <button className="btn" onClick={copy}><Copy size={15} /> Copiar</button>
              <a className="btn" href={link} target="_blank" rel="noopener"><ExternalLink size={15} /> Abrir</a>
              <button className="btn ghost" onClick={() => confirm('El enlace actual dejará de funcionar y tendrás que compartir el nuevo. ¿Continuar?') && set({ token: token() })}><RefreshCw size={15} /> Cambiar enlace</button>
            </div>
            {qr && <img src={qr} alt="Código QR del enlace de firma" className="qr" />}
            <p className="small muted">Imprime el código QR y pégalo en recepción, o abre el enlace en una tablet y déjala ahí: vuelve sola al inicio después de cada firma.</p>
            <Check label="Enlace activo" checked={cfg.active} onChange={(v) => set({ active: v })} />
          </div>
        )}
      </div>
      <div className="card">
        <div className="card-h"><h2>Opciones</h2></div>
        <div className="col">
          <Check label="Pedir firma en pantalla" checked={cfg.needSignature} onChange={(v) => set({ needSignature: v })} />
          <Check label="Pedir los últimos 4 dígitos del celular (evita que alguien firme por otro)" checked={cfg.needPhone} onChange={(v) => set({ needPhone: v })} />
          <Check label="Permitir registrarse a quien no está en la lista" checked={cfg.allowUnknown} onChange={(v) => set({ allowUnknown: v })} />
          <Select label="Duración que se asigna a cada asistencia" value={String(cfg.visitMinutes || 60)} onChange={(v) => set({ visitMinutes: +v })} options={DURATIONS} />
          <p className="small muted" style={{ marginTop: -6 }}>Puedes cambiarla en cada asistencia al aprobarla.</p>
          <Text label="Título en la página de firma" value={cfg.title} onChange={(v) => setCfg({ ...cfg, title: v })} onBlur={() => save(cfg)} />
          <p className="small muted">Cada registro guarda la hora, la firma y el equipo desde donde se hizo, y queda <b>por verificar</b> hasta que lo apruebes. Quienes no están en la lista aparecen marcados «Vincular» para que los asocies a un estudiante.</p>
        </div>
      </div>
    </div>
  );
}

/** Opciones del enlace. Si se guardaron con la versión de «solo salida», se vuelve a pedir firma y dígitos. */
function kioskDefaults(v = {}) {
  const old = v && 'graceMinutes' in v && !('needPhone' in v);
  return { active: false, token: '', needPhone: true, needSignature: true, allowUnknown: false, maxHours: 8, visitMinutes: 60, title: 'For Winners', ...(v || {}), ...(old ? { needPhone: true, needSignature: true, allowUnknown: false, maxHours: 8 } : {}) };
}
