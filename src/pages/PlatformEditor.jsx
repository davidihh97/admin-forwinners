// Plataforma → Editor: todo el contenido de platform.forwinnersec.com.
// Cada documento (General, una universidad, una lección) se guarda solo como BORRADOR;
// los estudiantes ven los cambios cuando se pulsa «Publicar».
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus, Trash2, ArrowUp, ArrowDown, Upload, Search, Undo2, History, Eye, Settings2, School, BookOpen, Copy,
} from 'lucide-react';
import { useStore } from '../lib/store';
import { api } from '../lib/backend';
import { makeQuestion, checkExercise } from '../lib/engine';
import { Modal, PageHead, Seg, Text, Num, Check, Field, Select } from '../components/ui';

const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
const rid = () => Math.random().toString(36).slice(2, 7);
const when = (ms) => (ms ? new Date(ms).toLocaleString('es-EC', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

// ---------- utilidades de listas ----------
const move = (arr, i, d) => {
  const a = [...arr];
  const j = i + d;
  if (j < 0 || j >= a.length) return a;
  [a[i], a[j]] = [a[j], a[i]];
  return a;
};
function ItemTools({ list, i, onChange, label = 'elemento' }) {
  return (
    <span className="row" style={{ gap: 2, flexWrap: 'nowrap' }}>
      <button type="button" className="btn ghost icon sm" title="Subir" disabled={i === 0} onClick={() => onChange(move(list, i, -1))}><ArrowUp size={14} /></button>
      <button type="button" className="btn ghost icon sm" title="Bajar" disabled={i === list.length - 1} onClick={() => onChange(move(list, i, 1))}><ArrowDown size={14} /></button>
      <button type="button" className="btn ghost icon sm danger" title={`Quitar ${label}`} onClick={() => confirm(`¿Quitar este ${label}?`) && onChange(list.filter((_, k) => k !== i))}><Trash2 size={14} /></button>
    </span>
  );
}
const Lines = ({ label, hint, value, onChange, rows = 4 }) => (
  <Text label={label} hint={hint} area rows={rows} value={(value || []).join('\n')} onChange={(v) => onChange(v.split('\n'))} />
);
const clean = (arr) => (arr || []).map((x) => String(x).trim()).filter(Boolean);

// ---------- borrador con guardado automático ----------
function useDraft(key, onSaved) {
  const { notify } = useStore();
  const [doc, setDoc] = useState(null);
  const [status, setStatus] = useState('idle');
  const timer = useRef();
  const pending = useRef(null);
  const save = useCallback(async () => {
    const v = pending.current;
    if (!v) return;
    pending.current = null;
    setStatus('saving');
    try {
      await api.put(`platform/content/${key}`, { value: v });
      setStatus('saved');
      onSaved?.();
    } catch (e) {
      setStatus('error');
      notify(`No se guardó: ${e.message}`, 'bad');
    }
  }, [key, notify, onSaved]);
  useEffect(() => {
    setDoc(null);
    setStatus('idle');
    api.get(`platform/content/${key}`).then(setDoc).catch((e) => notify(e.message, 'bad'));
    return () => {
      clearTimeout(timer.current);
      save();
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (value) => {
    setDoc((d) => ({ ...d, draft: value }));
    pending.current = value;
    setStatus('saving');
    clearTimeout(timer.current);
    timer.current = setTimeout(save, 700);
  };
  const reload = () => api.get(`platform/content/${key}`).then(setDoc);
  return { doc, value: doc?.draft, set, status, reload, flush: save };
}

// =====================================================================
export default function PlatformEditor() {
  const { notify } = useStore();
  const [list, setList] = useState(null);
  const [sel, setSel] = useState('general');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get('platform/content').then(setList).catch((e) => { setList([]); notify(e.message, 'bad'); }), [notify]);
  useEffect(() => { load(); }, [load]);

  const lessons = useMemo(() => (list || []).filter((x) => x.kind === 'lesson').map((x) => ({ id: x.key.slice(7), title: x.title })), [list]);
  const changed = (list || []).filter((x) => x.changed).length;

  const publish = async () => {
    if (!confirm(`¿Publicar ${changed} cambio(s)? Los estudiantes los verán en menos de un minuto.`)) return;
    setBusy(true);
    try {
      const r = await api.post('platform/publish', {});
      notify(`Publicado (${r.published})`);
      load();
    } catch (e) {
      notify(e.message, 'bad');
    }
    setBusy(false);
  };

  if (!list) return <div className="empty">Cargando…</div>;
  if (!list.length) return <div className="alert warn">Aún no hay contenido. Publica la plataforma (platform.forwinnersec.com) y ábrela una vez: carga sola los datos iniciales. Luego vuelve aquí.</div>;

  const nq = slug(q);
  const groups = [
    ['general', 'General', Settings2],
    ['uni', 'Universidades', School],
    ['lesson', 'Lecciones', BookOpen],
  ];

  return (
    <>
      <PageHead title="Plataforma · Editor" desc="Textos, precio, datos bancarios, universidades, temarios, teoría y ejercicios. Todo se guarda como borrador; pulsa Publicar para que lo vean los estudiantes.">
        <button className="btn primary" disabled={!changed || busy} onClick={publish}><Upload size={15} /> Publicar{changed ? ` (${changed})` : ''}</button>
      </PageHead>
      <div className="pf-editor">
        <aside className="card pf-list">
          <div className="row" style={{ marginBottom: 8 }}>
            <Search size={15} className="muted" />
            <input className="input grow" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {groups.map(([kind, label, Icon]) => {
            const items = list.filter((x) => x.kind === kind && (!nq || slug(`${x.title} ${x.key}`).includes(nq)));
            return (
              <div key={kind}>
                <div className="nav-group row" style={{ justifyContent: 'space-between' }}>
                  <span><Icon size={13} /> {label}</span>
                  {kind !== 'general' && <button className="btn ghost sm" onClick={() => setCreating(kind)}><Plus size={13} /> Nueva</button>}
                </div>
                {items.map((x) => (
                  <button key={x.key} className={`list-row clickable ${sel === x.key ? 'pf-on' : ''}`} onClick={() => setSel(x.key)}>
                    <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.title || x.key}</span>
                    {x.changed ? <span className="chip tag-warn" title="Tiene cambios sin publicar">borrador</span> : null}
                  </button>
                ))}
              </div>
            );
          })}
        </aside>
        <section className="pf-main">
          <DocEditor key={sel} id={sel} lessons={lessons} onSaved={load} onDeleted={() => { setSel('general'); load(); }} />
        </section>
      </div>
      {creating && <CreateDialog kind={creating} list={list} onClose={() => setCreating(null)} onDone={(key) => { setCreating(null); load().then(() => setSel(key)); }} />}
    </>
  );
}

function CreateDialog({ kind, list, onClose, onDone }) {
  const { notify } = useStore();
  const [f, setF] = useState({ title: '', sigla: '', from: '' });
  const id = slug(kind === 'uni' ? f.sigla : f.title);
  const sources = list.filter((x) => x.kind === kind);
  const create = async () => {
    try {
      let value;
      if (f.from) {
        const src = await api.get(`platform/content/${f.from}`);
        value = { ...src.draft, id };
        if (kind === 'uni') Object.assign(value, { sigla: f.sigla, name: f.title });
        else value.title = f.title;
      } else if (kind === 'uni') {
        value = { id, sigla: f.sigla, name: f.title, city: '', exam: '', format: '', mode: '', inscription: '', evaluation: '', note: '', visible: false, faculties: [], subjects: [] };
      } else {
        value = { id, title: f.title, subject: '', keywords: [], theory: [{ t: 'p', text: '' }], exercises: [] };
      }
      await api.put(`platform/content/${kind}:${id}`, { value, create: true });
      onDone(`${kind}:${id}`);
    } catch (e) {
      notify(e.message, 'bad');
    }
  };
  return (
    <Modal title={kind === 'uni' ? 'Nueva universidad' : 'Nueva lección'} onClose={onClose}
      footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!id || !f.title} onClick={create}>Crear borrador</button></>}>
      <div className="grid" style={{ gap: 12 }}>
        {kind === 'uni' && <Text label="Sigla" value={f.sigla} onChange={(v) => setF({ ...f, sigla: v })} placeholder="Ej. UTN" />}
        <Text label={kind === 'uni' ? 'Nombre' : 'Título'} value={f.title} onChange={(v) => setF({ ...f, title: v })} />
        <Select label="Copiar de (opcional)" value={f.from} onChange={(v) => setF({ ...f, from: v })} options={[{ value: '', label: '— En blanco —' }, ...sources.map((x) => ({ value: x.key, label: x.title }))]} />
        <div className="small muted">Identificador: <code>{id || '…'}</code> (no se puede cambiar después){kind === 'uni' && ' · Se crea oculta: márcala como visible cuando esté lista.'}</div>
      </div>
    </Modal>
  );
}

// ---------- marco común de un documento ----------
function DocEditor({ id, lessons, onSaved, onDeleted }) {
  const { notify } = useStore();
  const d = useDraft(id, onSaved);
  const [hist, setHist] = useState(null);
  if (!d.doc) return <div className="card"><div className="empty">Cargando…</div></div>;
  const kind = id.split(':')[0];
  const dirty = JSON.stringify(d.doc.draft) !== JSON.stringify(d.doc.published);

  const discard = async () => {
    if (!confirm('¿Descartar el borrador y volver a lo publicado?')) return;
    await d.flush();
    await api.post(`platform/content/${id}/discard`, {});
    await d.reload();
    onSaved();
  };
  const remove = async () => {
    if (!confirm('¿Borrar este documento? Desaparece de la plataforma al instante.')) return;
    await api.del(`platform/content/${id}`).then(onDeleted).catch((e) => notify(e.message, 'bad'));
  };
  const openHist = async () => setHist(await api.get(`platform/history/${id}`));
  const restore = async (h) => {
    const r = await api.get(`platform/history/item/${h.id}`);
    d.set(r.value);
    setHist(null);
    notify('Versión cargada en el borrador. Publica para aplicarla.');
  };

  const status = { idle: '', saving: 'Guardando…', saved: 'Borrador guardado', error: 'Error al guardar' }[d.status];
  return (
    <>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row">
          <div className="grow">
            <b>{d.doc.title}</b>
            <div className="small muted">
              {dirty ? <span className="chip tag-warn">Borrador sin publicar</span> : <span className="chip tag-ok">Publicado</span>}{' '}
              {status} · Publicado: {when(d.doc.published_at)} · Editado: {when(d.doc.updated_at)}{d.doc.updated_by ? ` por ${d.doc.updated_by}` : ''}
            </div>
          </div>
          <button className="btn ghost sm" onClick={openHist}><History size={14} /> Historial</button>
          <button className="btn ghost sm" disabled={!dirty || !d.doc.published} onClick={discard}><Undo2 size={14} /> Descartar</button>
          {kind !== 'general' && <button className="btn ghost sm danger" onClick={remove}><Trash2 size={14} /> Borrar</button>}
        </div>
      </div>
      {kind === 'general' && <GeneralEditor v={d.value} set={d.set} />}
      {kind === 'uni' && <UniEditor v={d.value} set={d.set} lessons={lessons} />}
      {kind === 'lesson' && <LessonEditor v={d.value} set={d.set} />}
      {hist && (
        <Modal title="Versiones publicadas anteriores" onClose={() => setHist(null)}>
          {!hist.length ? <div className="empty">Aún no hay versiones anteriores.</div> : hist.map((h) => (
            <div className="list-row" key={h.id}>
              <span className="grow">{when(h.saved_at)} · {h.saved_by}</span>
              <button className="btn ghost sm" onClick={() => restore(h)}>Cargar en el borrador</button>
            </div>
          ))}
        </Modal>
      )}
    </>
  );
}

// ---------- General ----------
const TEXTS = [
  ['Pantalla de ingreso', [
    ['authEyebrow', 'Etiqueta superior'], ['authTitle', 'Título'], ['authHighlight', 'Título resaltado (segunda línea)'], ['authLead', 'Descripción', true],
    ['loginTitle', 'Título de «Ingresar»'], ['loginLead', 'Texto de «Ingresar»', true],
    ['registerTitle', 'Título de «Crear cuenta»'], ['registerLead', 'Texto de «Crear cuenta»', true], ['terms', 'Casilla de términos', true],
  ]],
  ['Pantalla de pago («Activa tu acceso»)', [
    ['payTitle', 'Título'], ['payLead', 'Descripción', true], ['payWaiting', 'Estado: esperando comprobante'], ['payReview', 'Estado: comprobante recibido'],
    ['payWhatsapp', 'Mensaje de WhatsApp con el comprobante', true, 'Variables: {nombre} {cedula} {monto} {codigo}'],
    ['refundNotice', 'Aviso de compra definitiva (registro y pago)', true], ['payAccept', 'Casilla de aceptación al pagar', true],
  ]],
  ['Listado de universidades', [['unisTitle', 'Título'], ['unisLead', 'Descripción', true]]],
];

function GeneralEditor({ v, set }) {
  const T = v.texts || {};
  const setT = (k, val) => set({ ...v, texts: { ...T, [k]: val } });
  const bank = v.bank || {};
  const setB = (k, val) => set({ ...v, bank: { ...bank, [k]: val } });
  const facts = T.facts || [];
  return (
    <>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="card-h"><b>Precio, acceso y evaluación</b></div>
        <div className="grid g3">
          <Num label="Precio (USD)" value={v.price} onChange={(x) => set({ ...v, price: x })} min={1} hint="Las órdenes nuevas usan este valor." />
          <Num label="Días de acceso por pago" value={v.accessDays} onChange={(x) => set({ ...v, accessDays: x })} min={1} />
          <Text label="WhatsApp que recibe comprobantes" value={v.wa} onChange={(x) => set({ ...v, wa: x.replace(/\D/g, '') })} hint="Con código de país, sin +. Ej. 593999769785" />
          <Num label="Preguntas por evaluación de tema" value={v.evalQuestions ?? 10} onChange={(x) => set({ ...v, evalQuestions: x })} min={3} max={30} />
          <Num label="Nota mínima para dominar un tema (%)" value={v.passScore ?? 70} onChange={(x) => set({ ...v, passScore: x })} min={1} max={100} />
        </div>
      </div>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="card-h"><b>Cuenta bancaria</b><span className="small muted">Se muestra en la pantalla de pago.</span></div>
        {bank.account === '0000000000' && <div className="alert warn" style={{ marginBottom: 12 }}>Pon el número de cuenta real antes de recibir estudiantes.</div>}
        <div className="grid g3">
          <Text label="Banco" value={bank.name} onChange={(x) => setB('name', x)} />
          <Select label="Tipo de cuenta" value={bank.type} onChange={(x) => setB('type', x)} options={['Ahorros', 'Corriente']} />
          <Text label="Número de cuenta" value={bank.account} onChange={(x) => setB('account', x)} />
          <Text label="Titular" value={bank.holder} onChange={(x) => setB('holder', x)} />
          <Text label="RUC o cédula del titular" value={bank.holderId} onChange={(x) => setB('holderId', x)} />
        </div>
      </div>
      <LegalEditor v={v} set={set} />
      {TEXTS.map(([title, fields]) => (
        <div className="card" style={{ marginBottom: 12 }} key={title}>
          <div className="card-h"><b>{title}</b></div>
          <div className="grid g2">
            {fields.map(([k, label, area, hint]) => <Text key={k} label={label} hint={hint} area={area} rows={area ? 3 : undefined} value={T[k]} onChange={(x) => setT(k, x)} />)}
          </div>
          {title.startsWith('Pantalla de ingreso') && (
            <>
              <div className="card-h" style={{ marginTop: 16 }}><b>Datos destacados (3)</b></div>
              <div className="grid g3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="grid" style={{ gap: 8 }}>
                    <Text label={`Cifra ${i + 1}`} value={facts[i]?.value} onChange={(x) => { const f = [...facts]; f[i] = { ...f[i], value: x }; setT('facts', f); }} />
                    <Text label="Texto" value={facts[i]?.label} onChange={(x) => { const f = [...facts]; f[i] = { ...f[i], label: x }; setT('facts', f); }} />
                  </div>
                ))}
              </div>
            </>
          )}
          {title.startsWith('Pantalla de pago') && (
            <div style={{ marginTop: 12 }}>
              <Lines label="Pasos «Cómo pagar» (uno por línea)" hint="Variables: {banco} {monto} {codigo}" rows={6} value={T.paySteps} onChange={(x) => setT('paySteps', x)} />
            </div>
          )}
        </div>
      ))}
    </>
  );
}

// Términos y condiciones: al cambiar la versión, cada estudiante debe aceptarlos de nuevo.
function LegalEditor({ v, set }) {
  const L = v.legal || { version: '', title: 'Términos y condiciones', intro: '', sections: [] };
  const setL = (k, val) => set({ ...v, legal: { ...L, [k]: val } });
  const secs = L.sections || [];
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="card" style={{ marginBottom: 12 }}>
      <div className="card-h"><b>Términos y condiciones</b><span className="small muted">Página /terminos. Variables: {'{precio}'} {'{dias}'}</span></div>
      {!v.legal && <div className="alert warn" style={{ marginBottom: 12 }}>Este documento aún no tiene términos guardados: abre la plataforma una vez (se cargan solos) y recarga esta página.</div>}
      <div className="grid g3">
        <Text label="Versión" value={L.version} onChange={(x) => setL('version', x)} hint="Al cambiarla, todos deben aceptar de nuevo." />
        <Text label="Título" value={L.title} onChange={(x) => setL('title', x)} />
        <div className="field"><span>&nbsp;</span><button type="button" className="btn" onClick={() => setL('version', today)}>Nueva versión ({today})</button></div>
      </div>
      <div style={{ marginTop: 12 }}><Text label="Introducción" area rows={3} value={L.intro} onChange={(x) => setL('intro', x)} /></div>
      {secs.map((x, i) => (
        <div className="pf-block" key={i} style={{ marginTop: 10 }}>
          <div className="row"><b className="grow">{x.h || 'Sección'}</b><ItemTools list={secs} i={i} label="sección" onChange={(y) => setL('sections', y)} /></div>
          <Text label="Título" value={x.h} onChange={(y) => setL('sections', secs.map((z, k) => (k === i ? { ...z, h: y } : z)))} />
          <Text label="Texto" area rows={4} value={x.p} onChange={(y) => setL('sections', secs.map((z, k) => (k === i ? { ...z, p: y } : z)))} />
        </div>
      ))}
      <button type="button" className="btn" style={{ marginTop: 10 }} onClick={() => setL('sections', [...secs, { h: '', p: '' }])}><Plus size={14} /> Agregar sección</button>
    </div>
  );
}

// ---------- Universidad ----------
const UNI_FIELDS = [
  ['sigla', 'Sigla'], ['name', 'Nombre'], ['city', 'Ciudad'], ['exam', 'Tipo de examen'], ['mode', 'Modalidad'], ['format', 'Formato'],
  ['inscription', 'Inscripción'], ['evaluation', 'Evaluación'], ['calculator', 'Calculadora'], ['officialSyllabus', 'Enlace al temario oficial'], ['web', 'Página web'],
];

function UniEditor({ v, set, lessons }) {
  const [tab, setTab] = useState('temario');
  const subjects = v.subjects || [];
  const faculties = v.faculties || [];
  const setSubjects = (s) => set({ ...v, subjects: s });
  const lessonOpts = [{ value: '', label: '— Automática (por palabras clave) —' }, ...lessons.map((l) => ({ value: l.id, label: l.title }))];
  const lessonTitle = (id) => lessons.find((l) => l.id === id)?.title || id;
  // Un tema puede tener una clase (lesson) o varias (lessons): se combinan en una sola clase.
  const withLessons = (y, list) => {
    const { lesson, lessons: _old, ...rest } = y;
    void lesson;
    void _old;
    return list.length > 1 ? { ...rest, lessons: list } : list.length ? { ...rest, lesson: list[0] } : rest;
  };
  const currentLessons = (y) => (y.lessons && y.lessons.length ? y.lessons : y.lesson ? [y.lesson] : []);
  const setMainLesson = (y, id) => (id ? withLessons(y, [id, ...currentLessons(y).slice(1).filter((x) => x !== id)]) : withLessons(y, []));
  const addLesson = (y, id) => withLessons(y, [...currentLessons(y), id]);
  const removeLesson = (y, i) => withLessons(y, currentLessons(y).filter((_, k) => k !== i));
  const nTopics = subjects.reduce((a, s) => a + (s.units || []).reduce((b, u) => b + (u.topics || []).length, 0), 0);
  return (
    <>
      <div className="card" style={{ marginBottom: 12 }}>
        <Seg value={tab} onChange={setTab} options={[{ value: 'temario', label: `Temario (${subjects.length} materias · ${nTopics} temas)` }, { value: 'facultades', label: `Facultades (${faculties.length})` }, { value: 'datos', label: 'Datos del examen' }]} />
      </div>

      {tab === 'datos' && (
        <div className="card">
          <div className="row" style={{ marginBottom: 12 }}>
            <Check label="Visible para los estudiantes" checked={v.visible !== false} onChange={(x) => set({ ...v, visible: x })} />
            <Check label="Tiene Medicina" checked={!!v.medicine} onChange={(x) => set({ ...v, medicine: x })} />
          </div>
          <div className="grid g3">
            {UNI_FIELDS.map(([k, label]) => <Text key={k} label={label} value={v[k]} onChange={(x) => set({ ...v, [k]: x })} />)}
          </div>
          <div style={{ marginTop: 12 }}><Text label="Nota o descripción" area rows={3} value={v.note} onChange={(x) => set({ ...v, note: x })} /></div>
          <h4 style={{ margin: '18px 0 6px' }}>Qué evalúa (áreas del examen)</h4>
          <p className="small muted" style={{ marginBottom: 10 }}>Tarjetas informativas que ve el estudiante. Para separar materias por carrera usa la pestaña Facultades.</p>
          {(v.areas || []).map((a, i) => (
            <div className="pf-block" key={i}>
              <div className="row"><b className="grow">{a.name || 'Área'}</b><ItemTools list={v.areas} i={i} label="área" onChange={(x) => set({ ...v, areas: x })} /></div>
              <div className="grid g2">
                <Text label="Nombre" value={a.name} onChange={(x) => set({ ...v, areas: v.areas.map((y, k) => (k === i ? { ...y, name: x } : y)) })} />
                <Text label="Descripción" area rows={2} value={a.text} onChange={(x) => set({ ...v, areas: v.areas.map((y, k) => (k === i ? { ...y, text: x } : y)) })} />
              </div>
            </div>
          ))}
          <button className="btn" onClick={() => set({ ...v, areas: [...(v.areas || []), { name: '', text: '' }] })}><Plus size={14} /> Agregar área</button>
        </div>
      )}

      {tab === 'facultades' && (
        <div className="card">
          <p className="small muted" style={{ marginBottom: 12 }}>El estudiante elige su facultad y ve solo esas materias; el simulador también se arma con ellas. Escribe las materias con el mismo nombre que en el temario.</p>
          {faculties.map((f, i) => (
            <div key={i} className="pf-block">
              <div className="row"><b className="grow">{f.name || 'Facultad'}</b><ItemTools list={faculties} i={i} label="facultad" onChange={(x) => set({ ...v, faculties: x })} /></div>
              <div className="grid g2">
                <Text label="Nombre" value={f.name} onChange={(x) => set({ ...v, faculties: faculties.map((y, k) => (k === i ? { ...y, name: x } : y)) })} />
                <Text label="Examen (preguntas, tiempo)" value={f.exam} onChange={(x) => set({ ...v, faculties: faculties.map((y, k) => (k === i ? { ...y, exam: x } : y)) })} />
                <Text label="Carreras" area rows={2} value={f.careers} onChange={(x) => set({ ...v, faculties: faculties.map((y, k) => (k === i ? { ...y, careers: x } : y)) })} />
                <Field label="Materias que evalúa">
                  <div className="row">
                    {subjects.map((s) => {
                      const on = (f.subjects || []).includes(s.name);
                      return (
                        <button type="button" key={s.name} className={`chip toggle ${on ? 'on tag-ok' : ''}`} style={on ? { background: 'var(--ok)' } : undefined}
                          onClick={() => set({ ...v, faculties: faculties.map((y, k) => (k === i ? { ...y, subjects: on ? y.subjects.filter((z) => z !== s.name) : [...(y.subjects || []), s.name] } : y)) })}>
                          {s.name}
                        </button>
                      );
                    })}
                  </div>
                </Field>
              </div>
            </div>
          ))}
          <button className="btn" onClick={() => set({ ...v, faculties: [...faculties, { name: '', careers: '', subjects: [], exam: '' }] })}><Plus size={14} /> Agregar facultad</button>
        </div>
      )}

      {tab === 'temario' && (
        <>
          {subjects.map((s, si) => (
            <div className="card" key={si} style={{ marginBottom: 12 }}>
              <div className="row" style={{ marginBottom: 10 }}>
                <input className="input grow" style={{ fontWeight: 700 }} value={s.name} placeholder="Nombre de la materia"
                  onChange={(e) => {
                    const old = s.name;
                    const name = e.target.value;
                    set({ ...v, subjects: subjects.map((y, k) => (k === si ? { ...y, name } : y)), faculties: faculties.map((f) => ({ ...f, subjects: (f.subjects || []).map((z) => (z === old ? name : z)) })) });
                  }} />
                <ItemTools list={subjects} i={si} label="materia" onChange={setSubjects} />
              </div>
              {(s.units || []).map((u, ui) => {
                const setUnits = (units) => setSubjects(subjects.map((y, k) => (k === si ? { ...y, units } : y)));
                const setTopics = (topics) => setUnits(s.units.map((y, k) => (k === ui ? { ...y, topics } : y)));
                return (
                  <div className="pf-block" key={ui}>
                    <div className="row">
                      <span className="small muted">Unidad</span>
                      <input className="input grow" value={u.name} onChange={(e) => setUnits(s.units.map((y, k) => (k === ui ? { ...y, name: e.target.value } : y)))} />
                      <ItemTools list={s.units} i={ui} label="unidad" onChange={setUnits} />
                    </div>
                    {(u.topics || []).map((t, ti) => (
                      <div className="row pf-topic" key={t.id}>
                        <input className="input grow" value={t.name} placeholder="Tema" onChange={(e) => setTopics(u.topics.map((y, k) => (k === ti ? { ...y, name: e.target.value } : y)))} />
                        <select className="input" style={{ maxWidth: 300 }} value={(t.lessons && t.lessons[0]) || t.lesson || ''} onChange={(e) => setTopics(u.topics.map((y, k) => (k === ti ? setMainLesson(y, e.target.value) : y)))}>
                          {lessonOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                        {(t.lessons || []).slice(1).map((id, li) => (
                          <span className="pf-chip" key={id} title="Clase adicional del tema: la teoría y los ejercicios se combinan">
                            + {lessonTitle(id)}
                            <button type="button" aria-label="Quitar clase" onClick={() => setTopics(u.topics.map((y, k) => (k === ti ? removeLesson(y, li + 1) : y)))}>×</button>
                          </span>
                        ))}
                        {(t.lesson || (t.lessons || []).length > 0) && (t.lessons || []).length < 4 && (
                          <select className="input" style={{ maxWidth: 170 }} value="" title="Si el tema nombra varios contenidos, agrega sus otras clases" onChange={(e) => e.target.value && setTopics(u.topics.map((y, k) => (k === ti ? addLesson(y, e.target.value) : y)))}>
                            <option value="">+ Otra clase…</option>
                            {lessons.filter((l) => !(t.lessons || [t.lesson]).includes(l.id)).map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
                          </select>
                        )}
                        {!t.lesson && !(t.lessons || []).length && (
                          <input className="input" style={{ maxWidth: 200 }} value={t.info || ''} placeholder="Etiqueta (ej. Prueba física)" title="Para requisitos o pruebas prácticas sin clase: se muestra en lugar de «Próximamente»" onChange={(e) => setTopics(u.topics.map((y, k) => (k === ti ? { ...y, info: e.target.value || undefined } : y)))} />
                        )}
                        <ItemTools list={u.topics} i={ti} label="tema" onChange={setTopics} />
                      </div>
                    ))}
                    <button className="btn ghost sm" onClick={() => setTopics([...(u.topics || []), { id: `${slug(s.name).slice(0, 6) || 't'}-${rid()}`, name: '' }])}><Plus size={13} /> Tema</button>
                  </div>
                );
              })}
              <button className="btn ghost sm" onClick={() => setSubjects(subjects.map((y, k) => (k === si ? { ...y, units: [...(y.units || []), { name: '', topics: [] }] } : y)))}><Plus size={13} /> Unidad</button>
            </div>
          ))}
          <button className="btn" onClick={() => setSubjects([...subjects, { id: rid(), name: '', units: [{ name: 'Unidad 1', topics: [] }] }])}><Plus size={14} /> Agregar materia</button>
        </>
      )}
    </>
  );
}

// ---------- Lección ----------
const EX_TYPES = [
  { value: 'fija', label: 'Fija' }, { value: 'plantilla', label: 'Plantilla' }, { value: 'vf', label: 'V/F' },
  { value: 'completar', label: 'Completar' }, { value: 'ordenar', label: 'Ordenar' }, { value: 'emparejar', label: 'Emparejar' },
];
const EX_TEMPLATES = {
  fija: { type: 'fija', q: '', options: ['', '', '', ''], explain: '' },
  plantilla: { type: 'plantilla', q: '¿Cuánto es {a} + {b}?', vars: { a: '1..9', b: '1..9' }, answer: 'a+b', explain: '{a} + {b} = {=a+b}' },
  vf: { type: 'vf', q: '', answer: true, explain: '' },
  completar: { type: 'completar', q: 'El ___ …', answers: [''], explain: '' },
  ordenar: { type: 'ordenar', q: 'Ordena los pasos:', items: ['', '', ''], explain: '' },
  emparejar: { type: 'emparejar', q: 'Une cada elemento con su pareja:', pairs: [['', ''], ['', ''], ['', '']], explain: '' },
};
const NEW_EX = { vf: ['Verdadero o falso', EX_TEMPLATES.vf], completar: ['Completar', EX_TEMPLATES.completar], ordenar: ['Ordenar', EX_TEMPLATES.ordenar], emparejar: ['Emparejar', EX_TEMPLATES.emparejar] };
const BLOCKS = [
  { value: 'h', label: 'Subtítulo' }, { value: 'p', label: 'Párrafo' }, { value: 'list', label: 'Lista' },
  { value: 'formula', label: 'Fórmula' }, { value: 'ex', label: 'Ejemplo' }, { value: 'tip', label: 'Tip' }, { value: 'check', label: 'Comprueba' },
];

function LessonEditor({ v, set }) {
  const [tab, setTab] = useState('teoria');
  const theory = v.theory || [];
  const exercises = v.exercises || [];
  const setTheory = (x) => set({ ...v, theory: x });
  const setEx = (x) => set({ ...v, exercises: x });
  const broken = exercises.filter((e) => checkExercise(e)).length;
  return (
    <>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="grid g3">
          <Text label="Título" value={v.title} onChange={(x) => set({ ...v, title: x })} />
          <Text label="Materia" value={v.subject} onChange={(x) => set({ ...v, subject: x })} />
          <Text label="Palabras clave" hint="Separadas por coma. Si un tema de cualquier universidad contiene una, usa esta lección." value={(v.keywords || []).join(', ')} onChange={(x) => set({ ...v, keywords: x.split(',').map((y) => y.trimStart()) })} onBlur={() => set({ ...v, keywords: clean(v.keywords) })} />
        </div>
      </div>
      <div className="card" style={{ marginBottom: 12 }}>
        <Seg value={tab} onChange={setTab} options={[{ value: 'teoria', label: `Teoría (${theory.length} bloques)` }, { value: 'ejercicios', label: `Ejercicios (${exercises.length})${broken ? ` · ${broken} con error` : ''}` }]} />
      </div>
      {tab === 'teoria' ? (
        <div className="card">
          {theory.map((b, i) => (
            <div className="pf-block" key={i}>
              <div className="row">
                <Seg value={b.t} onChange={(t) => setTheory(theory.map((y, k) => (k === i ? { ...y, t } : y)))} options={BLOCKS} />
                <span className="grow" />
                <ItemTools list={theory} i={i} label="bloque" onChange={setTheory} />
              </div>
              {b.t === 'check' ? (
                <div className="grid g2">
                  <Text label="Pregunta de comprobación" area rows={2} value={b.text} onChange={(x) => setTheory(theory.map((y, k) => (k === i ? { ...y, text: x } : y)))} />
                  <Lines label="Opciones (la PRIMERA es la correcta)" rows={3} value={b.options} onChange={(x) => setTheory(theory.map((y, k) => (k === i ? { ...y, options: x } : y)))} />
                  <div style={{ gridColumn: '1 / -1' }}><Text label="Explicación al acertar" value={b.explain} onChange={(x) => setTheory(theory.map((y, k) => (k === i ? { ...y, explain: x } : y)))} /></div>
                </div>
              ) : b.t === 'h'
                ? <input className="input" style={{ fontWeight: 700 }} value={b.text} onChange={(e) => setTheory(theory.map((y, k) => (k === i ? { ...y, text: e.target.value } : y)))} />
                : <textarea className="input" rows={b.t === 'p' ? 4 : 3} value={b.text} placeholder={b.t === 'list' ? 'Un elemento por línea' : ''} onChange={(e) => setTheory(theory.map((y, k) => (k === i ? { ...y, text: e.target.value } : y)))} />}
            </div>
          ))}
          <div className="row">
            {BLOCKS.map((o) => <button key={o.value} className="btn ghost sm" onClick={() => setTheory([...theory, o.value === 'check' ? { t: 'check', text: '', options: ['', '', ''], explain: '' } : { t: o.value, text: '' }])}><Plus size={13} /> {o.label}</button>)}
          </div>
        </div>
      ) : (
        <>
          <div className="alert info" style={{ marginBottom: 12 }}>
            <div>
              <b>Fija</b>: la primera opción es la correcta (se barajan al mostrarse). <b>Plantilla</b>: datos al azar en cada intento; en la práctica y la evaluación a veces se pide escribir el número.
              <b> Verdadero/falso</b>, <b>Completar</b> (marca el espacio con ___), <b>Ordenar</b> (escribe los pasos en el orden correcto) y <b>Emparejar</b> (una pareja por línea: <code>izquierda = derecha</code>). Todos admiten pista y solución paso a paso.
              Cada parte de la teoría empieza con un subtítulo; agrega bloques «Comprueba» para preguntas rápidas dentro de la clase.
              Variables: <code>a = 1..9</code>, <code>b = 0.5..3:0.5</code> (paso), <code>c = 2,3,5</code> (lista), <code>d = =a*b</code> (cálculo).
              En el texto: <code>{'{a}'}</code>, <code>{'{=a*b}'}</code>, <code>{'{+b}'}</code> (con signo), <code>{'{*a}'}</code> (coeficiente), <code>{'{(b)}'}</code> (paréntesis si es negativo).
              Funciones: sqrt, abs, round, sin/cos/tan (grados), log, ln, gcd, fact, comb.
            </div>
          </div>
          {exercises.map((ex, i) => <ExerciseEditor key={i} ex={ex} i={i} list={exercises} setList={setEx} />)}
          <div className="row">
            <button className="btn" onClick={() => setEx([...exercises, { type: 'fija', q: '', options: ['', '', '', ''], explain: '' }])}><Plus size={14} /> Pregunta fija</button>
            <button className="btn" onClick={() => setEx([...exercises, { type: 'plantilla', q: '¿Cuánto es {a} + {b}?', vars: { a: '1..9', b: '1..9' }, answer: 'a+b', explain: '{a} + {b} = {=a+b}' }])}><Plus size={14} /> Plantilla con datos al azar</button>
            {Object.entries(NEW_EX).map(([k, [label, tpl]]) => <button key={k} className="btn ghost" onClick={() => setEx([...exercises, JSON.parse(JSON.stringify(tpl))])}><Plus size={14} /> {label}</button>)}
          </div>
        </>
      )}
    </>
  );
}

const varsToText = (vars) => Object.entries(vars || {}).map(([k, s]) => `${k} = ${s}`).join('\n');
const textToVars = (t) => Object.fromEntries(String(t).split('\n').map((l) => l.match(/^\s*([a-zA-Z_]\w*)\s*=\s*(.+?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));

function ExerciseEditor({ ex, i, list, setList }) {
  const upd = (patch) => setList(list.map((y, k) => (k === i ? { ...y, ...patch } : y)));
  const [varsText, setVarsText] = useState(() => varsToText(ex.vars));
  const [preview, setPreview] = useState(null);
  const err = useMemo(() => checkExercise(ex), [ex]);
  const sample = () => {
    try {
      setPreview(makeQuestion(ex));
    } catch (e) {
      setPreview({ error: e.message });
    }
  };
  return (
    <div className="card" style={{ marginBottom: 12, borderColor: err ? 'var(--bad)' : undefined }}>
      <div className="row" style={{ marginBottom: 10 }}>
        <b>#{i + 1}</b>
        <Seg value={ex.type} onChange={(type) => setList(list.map((y, k) => (k === i ? { ...JSON.parse(JSON.stringify(EX_TEMPLATES[type])), q: ex.q || '', explain: ex.explain || '', hint: ex.hint, steps: ex.steps } : y)))} options={EX_TYPES} />
        <span className="grow" />
        <button className="btn ghost sm" onClick={sample}><Eye size={14} /> Probar</button>
        <button className="btn ghost icon sm" title="Duplicar" onClick={() => setList([...list.slice(0, i + 1), JSON.parse(JSON.stringify(ex)), ...list.slice(i + 1)])}><Copy size={14} /></button>
        <ItemTools list={list} i={i} label="ejercicio" onChange={setList} />
      </div>
      <Text label="Pregunta" area rows={2} value={ex.q} onChange={(x) => upd({ q: x })} />
      {ex.type === 'vf' ? (
        <div className="grid g2" style={{ marginTop: 10 }}>
          <Seg value={ex.answer === false ? 'f' : 'v'} onChange={(x) => upd({ answer: x === 'v' })} options={[{ value: 'v', label: 'Verdadero' }, { value: 'f', label: 'Falso' }]} />
          <Text label="Explicación" area rows={3} value={ex.explain} onChange={(x) => upd({ explain: x })} />
        </div>
      ) : ex.type === 'completar' ? (
        <div className="grid g2" style={{ marginTop: 10 }}>
          <Lines label="Respuestas aceptadas (una por línea; no importan tildes ni mayúsculas)" rows={3} value={ex.answers} onChange={(x) => upd({ answers: x })} />
          <Lines label="Opciones incorrectas (opcional: con ellas también sale en el simulador)" rows={3} value={ex.wrong} onChange={(x) => upd({ wrong: x })} />
          <div style={{ gridColumn: '1 / -1' }}><Text label="Explicación" area rows={2} value={ex.explain} onChange={(x) => upd({ explain: x })} /></div>
        </div>
      ) : ex.type === 'ordenar' ? (
        <div className="grid g2" style={{ marginTop: 10 }}>
          <Lines label="Elementos en el ORDEN CORRECTO (uno por línea; se muestran mezclados)" rows={5} value={ex.items} onChange={(x) => upd({ items: x })} />
          <Text label="Explicación" area rows={4} value={ex.explain} onChange={(x) => upd({ explain: x })} />
        </div>
      ) : ex.type === 'emparejar' ? (
        <div className="grid g2" style={{ marginTop: 10 }}>
          <Lines label="Parejas (una por línea: izquierda = derecha)" rows={5} value={(ex.pairs || []).map((p) => p.join(' = '))} onChange={(x) => upd({ pairs: x.map((l) => { const at = l.indexOf('='); return at < 0 ? [l.trim(), ''] : [l.slice(0, at).trim(), l.slice(at + 1).trim()]; }) })} />
          <Text label="Explicación" area rows={4} value={ex.explain} onChange={(x) => upd({ explain: x })} />
        </div>
      ) : ex.type === 'fija' ? (
        <div className="grid g2" style={{ marginTop: 10 }}>
          <Lines label="Opciones (una por línea; la PRIMERA es la correcta)" value={ex.options} onChange={(x) => upd({ options: x })} />
          <Text label="Explicación" area rows={4} value={ex.explain} onChange={(x) => upd({ explain: x })} />
        </div>
      ) : (
        <div className="grid g2" style={{ marginTop: 10 }}>
          <Text label="Variables (una por línea)" area rows={4} value={varsText} onChange={(x) => { setVarsText(x); upd({ vars: textToVars(x) }); }} placeholder={'a = 1..9\nb = 2,4,6\nc = =a*b'} />
          <div className="grid" style={{ gap: 10 }}>
            <Check label="La respuesta es texto (no un número)" checked={ex.answerType === 'texto'} onChange={(x) => upd({ answerType: x ? 'texto' : undefined })} />
            <Text label={ex.answerType === 'texto' ? 'Respuesta (texto con {variables})' : 'Respuesta (expresión)'} value={ex.answer} onChange={(x) => upd({ answer: x })} placeholder={ex.answerType === 'texto' ? '{a} cm' : 'a + b'} />
          </div>
          <Lines label={ex.answerType === 'texto' ? 'Opciones incorrectas (una por línea)' : 'Distractores (expresiones, una por línea; opcional)'} rows={3} value={ex.wrong} onChange={(x) => upd({ wrong: x })} />
          <div className="grid g3" style={{ gap: 10 }}>
            <Text label="Condición" value={ex.where} onChange={(x) => upd({ where: x || undefined })} placeholder="a != b" />
            <Num label="Decimales" value={ex.decimals ?? 2} onChange={(x) => upd({ decimals: x })} min={0} max={6} />
            <Text label="Unidad" value={ex.unit} onChange={(x) => upd({ unit: x || undefined })} placeholder="m/s" />
          </div>
          <div style={{ gridColumn: '1 / -1' }}><Text label="Explicación (puede usar {variables} y {=cálculos})" area rows={2} value={ex.explain} onChange={(x) => upd({ explain: x })} /></div>
        </div>
      )}
      <div className="grid g2" style={{ marginTop: 10 }}>
        <Text label="Pista (opcional, se ve antes de responder)" value={ex.hint} onChange={(x) => upd({ hint: x || undefined })} />
        {ex.type === 'plantilla' ? <Select label="Forma de responder" value={ex.input || 'auto'} onChange={(x) => upd({ input: x === 'auto' ? undefined : x })} options={[{ value: 'auto', label: 'A veces escribir el número' }, { value: 'si', label: 'Siempre escribir el número' }, { value: 'no', label: 'Siempre elegir una opción' }]} /> : <span />}
        <div style={{ gridColumn: '1 / -1' }}><Lines label="Solución paso a paso (opcional, un paso por línea; en plantillas puede usar {variables})" rows={3} value={ex.steps} onChange={(x) => upd({ steps: x.length ? x : undefined })} /></div>
      </div>
      {err && <div className="alert bad" style={{ marginTop: 10 }}>Error: {err}</div>}
      {preview && (
        <div className="pf-preview">
          {preview.error ? <span className="muted">{preview.error}</span> : (
            <>
              <b>{preview.q}</b>
              {preview.options ? (
                <div className="row" style={{ marginTop: 8 }}>{preview.options.map((o) => <span key={o} className={`chip ${o === preview.answer ? 'tag-ok' : 'tag-mut'}`}>{o}</span>)}</div>
              ) : (
                <div className="small" style={{ marginTop: 8 }}><span className="muted">{preview.kind === 'escribir' ? 'El estudiante escribe:' : preview.kind === 'ordenar' ? 'Se muestra: ' + preview.items.join(' · ') + ' — Orden correcto:' : 'Respuesta:'}</span> <span className="chip tag-ok">{preview.answer}</span></div>
              )}
              {preview.hint && <div className="small muted" style={{ marginTop: 8 }}>Pista: {preview.hint}</div>}
              {preview.steps && <ol className="small muted" style={{ marginTop: 8, paddingLeft: 18 }}>{preview.steps.map((x, k) => <li key={k}>{x}</li>)}</ol>}
              {preview.explain && <div className="small muted" style={{ marginTop: 8 }}>{preview.explain}</div>}
              <button className="btn ghost sm" style={{ marginTop: 6 }} onClick={sample}>Otra</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
