// Plataforma de estudiantes (platform.forwinnersec.com) desde el panel:
//   · Pagos: comprobantes por verificar → activar o rechazar el acceso.
//   · Estudiantes: activar, suspender o extender.
//   · Editor: textos, precio, banco, universidades, temarios y lecciones (tabla pf_content, borrador → publicar).
// Las tablas pf_* las crean las migraciones del repositorio platform-for-winners (misma base D1).
import { audit } from './extra.js';

const DAY = 86400_000;
const LIST_COLS = 'o.id, o.code, o.amount_cents, o.status, o.created_at, o.paid_at, o.paid_by, o.receipt_ref, o.receipt_at, o.note, o.terms_version, o.terms_at, s.terms_version AS student_terms, (o.receipt_img IS NOT NULL) AS has_img, s.id AS student_id, s.name, s.email, s.cedula, s.phone, s.status AS student_status, s.access_until';

export async function platform(request, env, url, ctx) {
  const { user, json, need, body, can } = ctx;
  need(can(user, ['plataforma']), 403, 'Sin permiso (módulo Plataforma)');
  const p = url.pathname.replace('/api/platform', '');
  const m = request.method;
  const who = user.username;
  let r;

  try {
    // ---------- resumen (contador del menú) ----------
    if (p === '/summary' && m === 'GET') {
      const row = await env.DB.prepare("SELECT SUM(status = 'review') AS review, SUM(status = 'pending') AS pending FROM pf_orders").first();
      const st = await env.DB.prepare("SELECT COUNT(*) AS n, SUM(status = 'active' AND access_until > ?) AS active FROM pf_students").bind(Date.now()).first();
      const draft = await env.DB.prepare("SELECT COUNT(*) AS n FROM pf_content WHERE kind != 'meta' AND (published IS NULL OR draft != published)").first();
      return json({ review: row?.review || 0, pending: row?.pending || 0, students: st?.n || 0, active: st?.active || 0, unpublished: draft?.n || 0 });
    }

    // ---------- pagos ----------
    if (p === '/orders' && m === 'GET') {
      const status = url.searchParams.get('status') || 'review';
      const q = `%${(url.searchParams.get('q') || '').trim()}%`;
      const where = status === 'all' ? '1' : 'o.status = ?';
      const binds = status === 'all' ? [] : [status];
      const { results } = await env.DB.prepare(
        `SELECT ${LIST_COLS} FROM pf_orders o JOIN pf_students s ON s.id = o.student_id
         WHERE ${where} AND (s.name LIKE ? OR s.email LIKE ? OR s.cedula LIKE ? OR o.code LIKE ? OR IFNULL(o.receipt_ref,'') LIKE ?)
         ORDER BY COALESCE(o.receipt_at, o.created_at) DESC LIMIT 300`
      ).bind(...binds, q, q, q, q, q).all();
      return json(results);
    }
    if ((r = p.match(/^\/orders\/(\d+)\/receipt$/)) && m === 'GET') {
      const row = await env.DB.prepare('SELECT receipt_img FROM pf_orders WHERE id = ?').bind(Number(r[1])).first();
      need(row?.receipt_img, 404, 'Sin foto');
      return json({ image: row.receipt_img });
    }
    if ((r = p.match(/^\/orders\/(\d+)\/(approve|reject)$/)) && m === 'POST') {
      const b = await body(request);
      const o = await env.DB.prepare('SELECT o.*, s.name, s.access_until FROM pf_orders o JOIN pf_students s ON s.id = o.student_id WHERE o.id = ?').bind(Number(r[1])).first();
      need(o, 404, 'Orden no encontrada');
      const now = Date.now();
      if (r[2] === 'approve') {
        need(o.status !== 'paid', 409, 'Este pago ya estaba activado');
        const days = Number(b.days) || (await general(env)).accessDays || 365;
        const until = Math.max(now, o.access_until || 0) + days * DAY;
        await env.DB.batch([
          env.DB.prepare("UPDATE pf_orders SET status = 'paid', paid_at = ?, paid_by = ?, note = ? WHERE id = ?").bind(now, `admin:${who}`, String(b.note || '').slice(0, 300) || null, o.id),
          env.DB.prepare("UPDATE pf_students SET status = 'active', access_until = ?, activated_at = COALESCE(activated_at, ?) WHERE id = ?").bind(until, now, o.student_id),
        ]);
        await audit(env, user, 'activó', 'plataforma', o.student_id, `Acceso de ${o.name} (${o.code}) por ${days} días`);
      } else {
        need(o.status !== 'paid', 409, 'Este pago ya está activado; suspende al estudiante si hace falta');
        const note = String(b.note || '').trim().slice(0, 300);
        need(note, 400, 'Escribe el motivo (el estudiante lo verá)');
        await env.DB.prepare("UPDATE pf_orders SET status = 'rejected', note = ? WHERE id = ?").bind(note, o.id).run();
        await audit(env, user, 'rechazó', 'plataforma', o.student_id, `Pago de ${o.name} (${o.code}): ${note}`);
      }
      return json({ ok: true });
    }

    // ---------- estudiantes ----------
    if (p === '/students' && m === 'GET') {
      const q = `%${(url.searchParams.get('q') || '').trim()}%`;
      const { results } = await env.DB.prepare(
        `SELECT s.id, s.name, s.email, s.cedula, s.phone, s.status, s.access_until, s.created_at, s.activated_at,
          (SELECT COUNT(*) FROM pf_attempts a WHERE a.student_id = s.id) AS attempts,
          (SELECT MAX(created_at) FROM pf_sessions se WHERE se.student_id = s.id) AS last_login
         FROM pf_students s WHERE s.name LIKE ? OR s.email LIKE ? OR s.cedula LIKE ? OR s.phone LIKE ? ORDER BY s.id DESC LIMIT 500`
      ).bind(q, q, q, q).all();
      return json(results);
    }
    if ((r = p.match(/^\/students\/(\d+)$/)) && m === 'PATCH') {
      const b = await body(request);
      const id = Number(r[1]);
      const s = await env.DB.prepare('SELECT * FROM pf_students WHERE id = ?').bind(id).first();
      need(s, 404, 'Estudiante no encontrado');
      const now = Date.now();
      let msg;
      if (b.action === 'extend') {
        const days = Math.round(Number(b.days) || 0);
        need(days > 0 && days <= 1000, 400, 'Días no válidos');
        const until = Math.max(now, s.access_until || 0) + days * DAY;
        await env.DB.prepare("UPDATE pf_students SET status = 'active', access_until = ?, activated_at = COALESCE(activated_at, ?) WHERE id = ?").bind(until, now, id).run();
        msg = `Acceso de ${s.name} +${days} días`;
      } else if (b.action === 'suspend') {
        await env.DB.batch([
          env.DB.prepare("UPDATE pf_students SET status = 'suspended' WHERE id = ?").bind(id),
          env.DB.prepare('DELETE FROM pf_sessions WHERE student_id = ?').bind(id),
        ]);
        msg = `Suspendió a ${s.name}`;
      } else if (b.action === 'restore') {
        await env.DB.prepare('UPDATE pf_students SET status = ? WHERE id = ?').bind((s.access_until || 0) > now ? 'active' : 'pending', id).run();
        msg = `Reactivó la cuenta de ${s.name}`;
      } else if (b.action === 'logout') {
        await env.DB.prepare('DELETE FROM pf_sessions WHERE student_id = ?').bind(id).run();
        msg = `Cerró la sesión de ${s.name}`;
      } else if (b.action === 'edit') {
        // Datos de la cuenta: el correo es con el que ingresa a la plataforma.
        const email = String(b.email ?? s.email).trim().toLowerCase();
        const name = String(b.name ?? s.name).trim().replace(/\s+/g, ' ');
        const phone = String(b.phone ?? s.phone).replace(/\D/g, '');
        need(/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email), 400, 'Correo no válido');
        need(name.length >= 5 && name.includes(' '), 400, 'Escribe nombre y apellido');
        need(/^09\d{8}$/.test(phone), 400, 'Celular no válido (10 dígitos, empieza con 09)');
        if (email !== s.email) {
          const taken = await env.DB.prepare('SELECT id FROM pf_students WHERE email = ? AND id != ?').bind(email, id).first();
          need(!taken, 409, 'Ya existe otra cuenta con ese correo');
        }
        await env.DB.prepare('UPDATE pf_students SET email = ?, name = ?, phone = ? WHERE id = ?').bind(email, name, phone, id).run();
        const changed = [email !== s.email && `correo ${s.email} → ${email}`, name !== s.name && 'nombre', phone !== s.phone && 'celular'].filter(Boolean);
        msg = `Editó la cuenta de ${name}${changed.length ? ` (${changed.join(', ')})` : ''}`;
      } else if (b.action === 'password') {
        // Nueva contraseña (la escribe el administrador o se genera una temporal). Se cierran sus sesiones.
        let pass = String(b.password || '');
        if (!pass) {
          const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
          pass = Array.from(crypto.getRandomValues(new Uint8Array(10)), (x) => abc[x % abc.length]).join('');
        }
        need(pass.length >= 8 && pass.length <= 100, 400, 'La contraseña debe tener al menos 8 caracteres');
        await env.DB.batch([
          env.DB.prepare('UPDATE pf_students SET pass_hash = ? WHERE id = ?').bind(await ctx.hashPassword(pass), id),
          env.DB.prepare('DELETE FROM pf_sessions WHERE student_id = ?').bind(id),
        ]);
        await audit(env, user, 'editó', 'plataforma', id, `Cambió la contraseña de ${s.name}`);
        return json({ ok: true, password: pass });
      } else throw new ctx.HttpError(400, 'Acción no válida');
      await audit(env, user, 'editó', 'plataforma', id, msg);
      return json({ ok: true });
    }

    // ---------- editor de contenido ----------
    if (p === '/content' && m === 'GET') {
      let { results } = await listContent(env);
      // Si la plataforma aún no cargó sus datos iniciales, se le pide una vez (los crea al primer acceso).
      if (!results.length && env.PLATFORM_URL) {
        await fetch(`${env.PLATFORM_URL}/api/config`).catch(() => {});
        ({ results } = await listContent(env));
      }
      return json(results);
    }
    if ((r = p.match(/^\/content\/([\w:-]+)$/))) {
      const key = r[1];
      need(/^(general|uni:[a-z0-9-]+|lesson:[a-z0-9-]+)$/.test(key), 400, 'Clave no válida');
      const kind = key.split(':')[0];
      if (m === 'GET') {
        const row = await env.DB.prepare('SELECT key, kind, title, draft, published, updated_at, updated_by, published_at FROM pf_content WHERE key = ?').bind(key).first();
        need(row, 404, 'No existe');
        return json({ ...row, draft: JSON.parse(row.draft), published: row.published ? JSON.parse(row.published) : null });
      }
      if (m === 'PUT') {
        const b = await body(request);
        const v = b.value;
        need(v && typeof v === 'object', 400, 'Datos inválidos');
        if (kind !== 'general') need(v.id && `${kind}:${v.id}` === key, 400, 'El identificador no coincide');
        const title = String(kind === 'general' ? 'Textos, precio y banco' : kind === 'uni' ? `${v.sigla || ''} · ${v.name || ''}` : v.title || v.id).slice(0, 200);
        const text = JSON.stringify(v);
        need(text.length < 900_000, 413, 'El documento es demasiado grande');
        const now = Date.now();
        if (b.create) {
          const exists = await env.DB.prepare('SELECT 1 FROM pf_content WHERE key = ?').bind(key).first();
          need(!exists, 409, 'Ya existe uno con ese identificador');
        }
        await env.DB.prepare(
          `INSERT INTO pf_content (key, kind, title, draft, published, updated_at, updated_by) VALUES (?, ?, ?, ?, NULL, ?, ?)
           ON CONFLICT(key) DO UPDATE SET title = excluded.title, draft = excluded.draft, updated_at = excluded.updated_at, updated_by = excluded.updated_by`
        ).bind(key, kind, title, text, now, who).run();
        await audit(env, user, b.create ? 'creó' : 'editó', 'plataforma', key, `Borrador: ${title}`, true);
        return json({ ok: true, updated_at: now });
      }
      if (m === 'DELETE') {
        need(kind !== 'general', 400, 'No se puede borrar la configuración general');
        // La marca «deleted:…» evita que una actualización del contenido inicial vuelva a crearlo.
        await env.DB.batch([
          env.DB.prepare('DELETE FROM pf_content WHERE key = ?').bind(key),
          env.DB.prepare("INSERT OR REPLACE INTO pf_content (key, kind, title, draft, published, updated_at, updated_by) VALUES (?, 'meta', 'Borrado', '1', '1', ?, ?)").bind('deleted:' + key, Date.now(), who),
        ]);
        await audit(env, user, 'borró', 'plataforma', key, `Contenido ${key}`);
        return json({ ok: true });
      }
    }
    // Volver el borrador a lo publicado.
    if ((r = p.match(/^\/content\/([\w:-]+)\/discard$/)) && m === 'POST') {
      await env.DB.prepare('UPDATE pf_content SET draft = published WHERE key = ? AND published IS NOT NULL').bind(r[1]).run();
      return json({ ok: true });
    }
    if (p === '/publish' && m === 'POST') {
      const b = await body(request);
      const keys = Array.isArray(b.keys) && b.keys.length ? b.keys.map(String) : null;
      const where = "kind != 'meta' AND (published IS NULL OR draft != published)" + (keys ? ` AND key IN (${keys.map(() => '?').join(',')})` : '');
      const { results } = await env.DB.prepare(`SELECT key, title, draft, published FROM pf_content WHERE ${where}`).bind(...(keys || [])).all();
      need(results.length, 400, 'No hay cambios por publicar');
      const now = Date.now();
      const stmts = [];
      for (const row of results) {
        if (row.published) stmts.push(env.DB.prepare('INSERT INTO pf_content_history (key, value, saved_at, saved_by) VALUES (?, ?, ?, ?)').bind(row.key, row.published, now, who));
        stmts.push(env.DB.prepare('UPDATE pf_content SET published = draft, published_at = ? WHERE key = ?').bind(now, row.key));
      }
      for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
      await audit(env, user, 'publicó', 'plataforma', null, results.map((x) => x.title).join(', '));
      return json({ ok: true, published: results.length });
    }
    if ((r = p.match(/^\/history\/([\w:-]+)$/)) && m === 'GET') {
      const { results } = await env.DB.prepare('SELECT id, saved_at, saved_by FROM pf_content_history WHERE key = ? ORDER BY id DESC LIMIT 30').bind(r[1]).all();
      return json(results);
    }
    if ((r = p.match(/^\/history\/item\/(\d+)$/)) && m === 'GET') {
      const row = await env.DB.prepare('SELECT key, value FROM pf_content_history WHERE id = ?').bind(Number(r[1])).first();
      need(row, 404, 'No encontrado');
      return json({ key: row.key, value: JSON.parse(row.value) });
    }
  } catch (e) {
    if (/no such table: pf_/i.test(String(e?.message))) throw new ctx.HttpError(500, 'Faltan las tablas de la plataforma: en el repositorio platform-for-winners ejecuta «npm run db:migrate».');
    throw e;
  }
  return json({ error: 'No encontrado' }, 404);
}

const listContent = (env) =>
  env.DB.prepare("SELECT key, kind, title, updated_at, updated_by, published_at, (published IS NULL OR draft != published) AS changed FROM pf_content WHERE kind != 'meta' ORDER BY kind, title").all();

async function general(env) {
  const row = await env.DB.prepare("SELECT published FROM pf_content WHERE key = 'general'").first();
  try {
    return JSON.parse(row?.published || '{}');
  } catch {
    return {};
  }
}
