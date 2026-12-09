// Reseñas de clientes (formulario forwinnersec.com/resena). Solo el administrador (rol owner) las ve y modera.
// La tabla la crea también la web (src/reviews.js, migración 0005_reviews.sql); aquí se repite por si el panel se usa antes.
// La lista de servicios del formulario se guarda en content.key = 'reviews_config' ({ services: [...] }).

const MONTH = /^(19|20)\d{2}-(0[1-9]|1[0-2])$/;
const STATUSES = ['pending', 'approved', 'rejected'];
export const DEFAULT_SERVICES = [
  'Preuniversitario', 'Simuladores de admisión', 'Test vocacional', 'Nivelación escolar',
  'Tareas dirigidas', 'Inglés', 'Asesoría académica (tesis)', 'Computación e IA',
];

let ready = null;
const ensure = (env) => (ready ||= env.DB.batch([
  env.DB.prepare("CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL, service TEXT, rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), body TEXT NOT NULL, service_month TEXT, shown_month TEXT, consent INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')), is_test INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT)"),
  env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews(status, shown_month)'),
]).then(async () => {
  // Fotos de los clientes (las agrega también la web). Si las columnas ya existen, no pasa nada.
  for (const c of ['photo BLOB', 'photo_mime TEXT', 'photo_at TEXT']) {
    try { await env.DB.prepare(`ALTER TABLE reviews ADD COLUMN ${c}`).run(); } catch (e) { if (!/duplicate column/i.test(String(e))) throw e; }
  }
}).catch((e) => { ready = null; throw e; }));
const COLS = 'id, name, email, service, rating, body, service_month, shown_month, consent, status, is_test, created_at, updated_at, photo_at, (photo IS NOT NULL) AS has_photo';

/** Valida los campos editables; devuelve { set: {...} } o lanza un mensaje. */
function clean(b) {
  const set = {};
  if ('name' in b) { const v = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 80); if (v.length < 2) throw 'Escribe el nombre'; set.name = v; }
  if ('email' in b) { const v = String(b.email || '').trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(v)) throw 'El correo no es válido'; set.email = v; }
  if ('service' in b) set.service = String(b.service || '').trim().slice(0, 80) || null;
  if ('rating' in b) { const v = Number(b.rating); if (!Number.isInteger(v) || v < 1 || v > 5) throw 'La calificación va de 1 a 5'; set.rating = v; }
  if ('body' in b) { const v = String(b.body || '').trim(); if (v.length < 20) throw 'La reseña debe tener al menos 20 caracteres'; set.body = v.slice(0, 1500); }
  if ('service_month' in b) { const v = String(b.service_month || ''); if (!MONTH.test(v)) throw 'Mes del servicio no válido'; set.service_month = v; }
  if ('shown_month' in b) { const v = String(b.shown_month || ''); if (!MONTH.test(v)) throw 'Fecha que se muestra no válida'; set.shown_month = v; }
  if ('status' in b) { if (!STATUSES.includes(b.status)) throw 'Estado no válido'; set.status = b.status; }
  return set;
}

/**
 * /api/reviews                GET    todas las reseñas (con correo completo)
 * /api/reviews/:id            PATCH  editar campos o estado · DELETE eliminar
 * /api/reviews/:id/photo      GET    foto del cliente (también de las pendientes)
 * /api/reviews/config         GET/PUT lista de servicios del formulario
 */
export async function reviewsApi(request, env, user, path, { json, fail, body, audit }) {
  if (user.role !== 'owner') return fail(403, 'Solo el administrador gestiona las reseñas');
  await ensure(env);
  const m = request.method;

  if (path === '/api/reviews/config') {
    if (m === 'GET') {
      const row = await env.DB.prepare("SELECT value FROM content WHERE key = 'reviews_config'").first();
      const v = row ? JSON.parse(row.value) : {};
      return json({ services: Array.isArray(v.services) && v.services.length ? v.services : DEFAULT_SERVICES, isDefault: !(v.services && v.services.length) });
    }
    if (m === 'PUT') {
      const b = await body(request);
      const services = [...new Set((Array.isArray(b.services) ? b.services : []).map((s) => String(s).trim().slice(0, 80)).filter(Boolean))].slice(0, 40);
      if (!services.length) return fail(400, 'Agrega al menos un servicio');
      await env.DB.prepare("INSERT INTO content (key, value, updated_at, updated_by) VALUES ('reviews_config', ?, CURRENT_TIMESTAMP, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP, updated_by = excluded.updated_by")
        .bind(JSON.stringify({ services }), user.username).run();
      await audit(env, user, 'update', 'reviews_config', null, `Servicios del formulario de reseñas: ${services.join(', ')}`.slice(0, 500));
      return json({ services });
    }
  }

  if (path === '/api/reviews' && m === 'GET') {
    const { results } = await env.DB.prepare(`SELECT ${COLS} FROM reviews ORDER BY created_at DESC, id DESC LIMIT 1000`).all();
    return json(results);
  }

  const ph = path.match(/^\/api\/reviews\/(\d+)\/photo$/);
  if (ph && m === 'GET') {
    const row = await env.DB.prepare('SELECT photo, photo_mime FROM reviews WHERE id = ? AND photo IS NOT NULL').bind(Number(ph[1])).first();
    if (!row) return fail(404, 'Sin foto');
    return new Response(new Uint8Array(row.photo), { headers: { 'Content-Type': row.photo_mime || 'image/jpeg', 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' } });
  }

  const r = path.match(/^\/api\/reviews\/(\d+)$/);
  if (r) {
    const id = Number(r[1]);
    const row = await env.DB.prepare(`SELECT ${COLS} FROM reviews WHERE id = ?`).bind(id).first();
    if (!row) return fail(404, 'La reseña ya no existe');
    if (m === 'DELETE') {
      await env.DB.prepare('DELETE FROM reviews WHERE id = ?').bind(id).run();
      await audit(env, user, 'delete', 'reviews', id, `Reseña de ${row.name} eliminada`);
      return json({ ok: true });
    }
    if (m === 'PATCH') {
      let set;
      let b;
      try { b = await body(request); set = clean(b); } catch (msg) { return fail(400, typeof msg === 'string' ? msg : 'Datos no válidos'); }
      // Quitar la foto: { photo: null }
      if (b.photo === null) Object.assign(set, { photo: null, photo_mime: null, photo_at: null });
      const keys = Object.keys(set);
      if (!keys.length) return json(row);
      const out = await env.DB.prepare(`UPDATE reviews SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ? RETURNING ${COLS}`)
        .bind(...keys.map((k) => set[k]), id).first();
      const what = 'photo' in set && keys.length === 3 ? 'sin foto' : set.status && keys.length === 1 ? { approved: 'aprobada', rejected: 'rechazada', pending: 'vuelta a pendiente' }[set.status] : 'editada';
      await audit(env, user, 'update', 'reviews', id, `Reseña de ${out.name} ${what}`, what === 'editada');
      return json(out);
    }
  }
  return fail(404, 'No encontrado');
}
