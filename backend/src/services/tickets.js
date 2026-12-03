import { randomUUID } from 'node:crypto';
import { ACCIONES, ESTADOS, PRIORIDADES, estaAbierto } from '@mesabot/shared';
import { HttpError } from '../errores.js';

const folio = (n) => `MS-${String(n).padStart(4, '0')}`;
const texto = (v, max = 2000) => String(v ?? '').trim().slice(0, max);
const idValido = (v) => typeof v === 'string' && /^[\w-]{8,64}$/.test(v);

export function crearServicioTickets(db, avisar) {
  const SELECT = `SELECT t.*, u.nombre AS usuario, u.area, a.nombre AS asignado
    FROM tickets t JOIN usuarios u ON u.id = t.usuario_id LEFT JOIN usuarios a ON a.id = t.asignado_id`;
  const formato = (t) => ({ ...t, folio: folio(t.numero) });
  const todas = async (q, sql, params) => (await q.query(sql, params)).rows;
  const fila = async (q, id) => (await todas(q, `${SELECT} WHERE t.id = $1`, [id]))[0];

  async function insertarMensaje(q, { id = randomUUID(), usuarioId, ticketId, autor, nombre = null, cuerpo, creado = Date.now() }) {
    const r = await q.query('INSERT INTO mensajes VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING RETURNING id',
      [id, usuarioId, ticketId, autor, nombre, cuerpo, creado]);
    return r.rows.length > 0;
  }

  const anotar = (q, ticketId, estado, actorId) =>
    q.query('INSERT INTO historial(ticket_id, estado, actor_id, creado) VALUES ($1, $2, $3, $4)', [ticketId, estado, actorId, Date.now()]);

  // `anterior` evita que dos personas apliquen la misma acción a la vez.
  async function cambiarEstado(q, id, anterior, estado, actorId, extra = {}) {
    const campos = { estado, actualizado: Date.now(), ...extra };
    const nombres = Object.keys(campos);
    const sets = nombres.map((c, i) => `${c} = $${i + 1}`).join(', ');
    const n = nombres.length;
    const r = await q.query(`UPDATE tickets SET ${sets} WHERE id = $${n + 1} AND estado = $${n + 2} RETURNING id`,
      [...Object.values(campos), id, anterior]);
    if (!r.rows.length) throw new HttpError(409, 'El ticket cambió mientras lo atendías. Revísalo de nuevo.');
    await anotar(q, id, estado, actorId);
  }

  // Recibe lo que el celular generó sin conexión. Repetir el envío no duplica nada.
  async function sincronizar(usuario, { tickets = [], mensajes = [] }) {
    if (!Array.isArray(tickets) || !Array.isArray(mensajes) || tickets.length > 200 || mensajes.length > 2000) {
      throw new HttpError(400, 'Envío no válido.');
    }
    await db.tx(async (q) => {
      for (const t of tickets) {
        if (!idValido(t?.id) || !['en_cola', 'finalizado'].includes(t.estado)) throw new HttpError(400, 'Ticket no válido.');
        const previo = await fila(q, t.id);
        if (previo) {
          if (previo.usuario_id !== usuario.id) throw new HttpError(403, 'Ese ticket no es tuyo.');
          continue;
        }
        const prioridad = PRIORIDADES.includes(t.prioridad) ? t.prioridad : 'media';
        const r = await q.query(`INSERT INTO tickets(id, usuario_id, categoria, prioridad, estado, resuelto_por_bot, creado, actualizado)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (id) DO NOTHING RETURNING id`,
          [t.id, usuario.id, texto(t.categoria, 60) || 'Otro', prioridad, t.estado, t.estado === 'finalizado',
            Number(t.creado) || Date.now(), Date.now()]);
        if (r.rows.length) await anotar(q, t.id, t.estado, usuario.id);
      }
      for (const m of mensajes) {
        const cuerpo = texto(m?.texto);
        if (!idValido(m?.id) || !cuerpo || !['usuario', 'bot', 'sistema'].includes(m.autor)) throw new HttpError(400, 'Mensaje no válido.');
        const t = m.ticket_id ? await fila(q, m.ticket_id) : null;
        if (m.ticket_id && t?.usuario_id !== usuario.id) throw new HttpError(403, 'Ese ticket no es tuyo.');
        const nuevo = await insertarMensaje(q, { id: m.id, usuarioId: usuario.id, ticketId: m.ticket_id || null, autor: m.autor, cuerpo, creado: Number(m.creado) || Date.now() });
        if (nuevo && m.autor === 'usuario' && t?.estado === 'esperando_usuario') {
          await cambiarEstado(q, t.id, t.estado, 'en_revision', usuario.id);
        }
      }
    });
    avisar(usuario.id);
  }

  async function visible(usuario, id) {
    const t = await fila(db, id);
    if (!t || (usuario.rol === 'usuario' && t.usuario_id !== usuario.id)) throw new HttpError(404, 'Ticket no encontrado.');
    if (usuario.rol === 'tecnico' && !t.visita) throw new HttpError(404, 'Ticket no encontrado.');
    return t;
  }

  async function accion(usuario, id, nombreAccion, datos = {}) {
    const def = Object.hasOwn(ACCIONES, nombreAccion) ? ACCIONES[nombreAccion] : null;
    if (!def) throw new HttpError(400, 'Acción desconocida.');
    const t = await visible(usuario, id);
    if (!def.roles.includes(usuario.rol)) throw new HttpError(403, 'No tienes permiso para esta acción.');
    if (!def.de.includes(t.estado)) throw new HttpError(409, `El ticket ya está en "${ESTADOS[t.estado].etiqueta}".`);
    const extra = {};
    let aviso = `${folio(t.numero)} · ${ESTADOS[def.a].etiqueta}`;
    if (nombreAccion === 'tomar') extra.asignado_id = usuario.id;
    if (nombreAccion === 'programar_visita') {
      const fecha = new Date(datos.visita);
      if (Number.isNaN(fecha.getTime())) throw new HttpError(400, 'Indica la fecha y hora de la visita.');
      extra.visita = fecha.toISOString();
      aviso += ` · ${fecha.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' })}`;
    }
    await db.tx(async (q) => {
      await cambiarEstado(q, id, t.estado, def.a, usuario.id, extra);
      await insertarMensaje(q, { usuarioId: t.usuario_id, ticketId: id, autor: 'sistema', cuerpo: aviso });
    });
    avisar(t.usuario_id);
  }

  async function responder(usuario, id, cuerpo) {
    const t = await visible(usuario, id);
    if (!estaAbierto(t.estado)) throw new HttpError(409, 'El ticket ya está cerrado.');
    const limpio = texto(cuerpo);
    if (!limpio) throw new HttpError(400, 'Escribe un mensaje.');
    await insertarMensaje(db, { usuarioId: t.usuario_id, ticketId: id, autor: usuario.rol === 'tecnico' ? 'tecnico' : 'agente', nombre: usuario.nombre, cuerpo: limpio });
    avisar(t.usuario_id);
  }

  async function calificar(usuario, id, estrellas) {
    const t = await visible(usuario, id);
    if (t.usuario_id !== usuario.id || t.estado !== 'finalizado') throw new HttpError(409, 'Solo puedes calificar tus tickets finalizados.');
    if (![1, 2, 3, 4, 5].includes(estrellas)) throw new HttpError(400, 'La calificación va de 1 a 5.');
    await db.query('UPDATE tickets SET calificacion = $1, actualizado = $2 WHERE id = $3', [estrellas, Date.now(), id]);
    avisar(t.usuario_id);
  }

  const deUsuario = async (uid) => ({
    tickets: (await todas(db, `${SELECT} WHERE t.usuario_id = $1 ORDER BY t.numero`, [uid])).map(formato),
    mensajes: await todas(db, 'SELECT * FROM mensajes WHERE usuario_id = $1 ORDER BY creado', [uid])
  });

  const listar = async (usuario) => (await todas(db,
    `${SELECT} ${usuario.rol === 'tecnico' ? 'WHERE t.visita IS NOT NULL' : ''} ORDER BY t.actualizado DESC`)).map(formato);

  const detalle = async (usuario, id) => ({
    ticket: formato(await visible(usuario, id)),
    mensajes: await todas(db, 'SELECT * FROM mensajes WHERE ticket_id = $1 ORDER BY creado', [id]),
    historial: await todas(db, `SELECT h.estado, h.creado, u.nombre AS actor FROM historial h
      JOIN usuarios u ON u.id = h.actor_id WHERE h.ticket_id = $1 ORDER BY h.id`, [id])
  });

  return { sincronizar, accion, responder, calificar, deUsuario, listar, detalle };
}
