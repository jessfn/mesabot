import { randomUUID } from 'node:crypto';
import { ACCIONES, ESTADOS, PRIORIDADES, estaAbierto } from '@mesabot/shared';
import { HttpError } from '../errores.js';

const folio = (n) => `MS-${String(n).padStart(4, '0')}`;
const texto = (v, max = 2000) => String(v ?? '').trim().slice(0, max);
const idValido = (v) => typeof v === 'string' && /^[\w-]{8,64}$/.test(v);

export function crearServicioTickets(db, avisar) {
  const SELECT = `SELECT t.*, u.nombre AS usuario, u.area, a.nombre AS asignado
    FROM tickets t JOIN usuarios u ON u.id = t.usuario_id LEFT JOIN usuarios a ON a.id = t.asignado_id`;
  const formato = (t) => ({ ...t, folio: folio(t.numero), resuelto_por_bot: !!t.resuelto_por_bot });
  const fila = (id) => db.prepare(`${SELECT} WHERE t.id = ?`).get(id);

  function insertarMensaje({ id = randomUUID(), usuarioId, ticketId, autor, nombre = null, cuerpo, creado = Date.now() }) {
    return db.prepare('INSERT OR IGNORE INTO mensajes VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, usuarioId, ticketId, autor, nombre, cuerpo, creado).changes;
  }

  function anotar(ticketId, estado, actorId) {
    db.prepare('INSERT INTO historial(ticket_id, estado, actor_id, creado) VALUES (?, ?, ?, ?)')
      .run(ticketId, estado, actorId, Date.now());
  }

  function transaccion(fn) {
    db.exec('BEGIN');
    try {
      const r = fn();
      db.exec('COMMIT');
      return r;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  // Recibe lo que el celular generó sin conexión. Repetir el envío no duplica nada.
  function sincronizar(usuario, { tickets = [], mensajes = [] }) {
    if (!Array.isArray(tickets) || !Array.isArray(mensajes) || tickets.length > 200 || mensajes.length > 2000) {
      throw new HttpError(400, 'Envío no válido.');
    }
    transaccion(() => {
      for (const t of tickets) {
        if (!idValido(t?.id) || !['en_cola', 'finalizado'].includes(t.estado)) throw new HttpError(400, 'Ticket no válido.');
        const previo = fila(t.id);
        if (previo) {
          if (previo.usuario_id !== usuario.id) throw new HttpError(403, 'Ese ticket no es tuyo.');
          continue;
        }
        const { n } = db.prepare('SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM tickets').get();
        const prioridad = PRIORIDADES.includes(t.prioridad) ? t.prioridad : 'media';
        db.prepare(`INSERT INTO tickets(id, numero, usuario_id, categoria, prioridad, estado, resuelto_por_bot, creado, actualizado)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(t.id, n, usuario.id, texto(t.categoria, 60) || 'Otro', prioridad, t.estado,
            t.estado === 'finalizado' ? 1 : 0, Number(t.creado) || Date.now(), Date.now());
        anotar(t.id, t.estado, usuario.id);
      }
      for (const m of mensajes) {
        const cuerpo = texto(m?.texto);
        if (!idValido(m?.id) || !cuerpo || !['usuario', 'bot', 'sistema'].includes(m.autor)) throw new HttpError(400, 'Mensaje no válido.');
        if (m.ticket_id && fila(m.ticket_id)?.usuario_id !== usuario.id) throw new HttpError(403, 'Ese ticket no es tuyo.');
        const nuevo = insertarMensaje({ id: m.id, usuarioId: usuario.id, ticketId: m.ticket_id || null, autor: m.autor, cuerpo, creado: Number(m.creado) || Date.now() });
        if (nuevo && m.autor === 'usuario' && m.ticket_id && fila(m.ticket_id).estado === 'esperando_usuario') {
          cambiarEstado(m.ticket_id, 'en_revision', usuario.id);
        }
      }
    });
    avisar(usuario.id);
  }

  function cambiarEstado(id, estado, actorId, extra = {}) {
    const campos = { estado, actualizado: Date.now(), ...extra };
    const sets = Object.keys(campos).map((c) => `${c} = ?`).join(', ');
    db.prepare(`UPDATE tickets SET ${sets} WHERE id = ?`).run(...Object.values(campos), id);
    anotar(id, estado, actorId);
  }

  function visible(usuario, id) {
    const t = fila(id);
    if (!t || (usuario.rol === 'usuario' && t.usuario_id !== usuario.id)) throw new HttpError(404, 'Ticket no encontrado.');
    if (usuario.rol === 'tecnico' && !t.visita) throw new HttpError(404, 'Ticket no encontrado.');
    return t;
  }

  function accion(usuario, id, nombreAccion, datos = {}) {
    const def = Object.hasOwn(ACCIONES, nombreAccion) ? ACCIONES[nombreAccion] : null;
    if (!def) throw new HttpError(400, 'Acción desconocida.');
    const t = visible(usuario, id);
    if (!def.roles.includes(usuario.rol)) throw new HttpError(403, 'No tienes permiso para esta acción.');
    if (!def.de.includes(t.estado)) throw new HttpError(409, `El ticket ya está en "${ESTADOS[t.estado].etiqueta}".`);
    const extra = {};
    let aviso = `${folio(t.numero)} · ${ESTADOS[def.a].etiqueta}`;
    if (nombreAccion === 'tomar') extra.asignado_id = usuario.id;
    if (nombreAccion === 'programar_visita') {
      const fecha = new Date(datos.visita);
      if (Number.isNaN(fecha.getTime())) throw new HttpError(400, 'Indica la fecha y hora de la visita.');
      extra.visita = fecha.toISOString();
      aviso += ` · ${fecha.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}`;
    }
    transaccion(() => {
      cambiarEstado(id, def.a, usuario.id, extra);
      insertarMensaje({ usuarioId: t.usuario_id, ticketId: id, autor: 'sistema', cuerpo: aviso });
    });
    avisar(t.usuario_id);
  }

  function responder(usuario, id, cuerpo) {
    const t = visible(usuario, id);
    if (!estaAbierto(t.estado)) throw new HttpError(409, 'El ticket ya está cerrado.');
    const limpio = texto(cuerpo);
    if (!limpio) throw new HttpError(400, 'Escribe un mensaje.');
    insertarMensaje({ usuarioId: t.usuario_id, ticketId: id, autor: usuario.rol === 'tecnico' ? 'tecnico' : 'agente', nombre: usuario.nombre, cuerpo: limpio });
    avisar(t.usuario_id);
  }

  function calificar(usuario, id, estrellas) {
    const t = visible(usuario, id);
    if (t.usuario_id !== usuario.id || t.estado !== 'finalizado') throw new HttpError(409, 'Solo puedes calificar tus tickets finalizados.');
    if (![1, 2, 3, 4, 5].includes(estrellas)) throw new HttpError(400, 'La calificación va de 1 a 5.');
    db.prepare('UPDATE tickets SET calificacion = ?, actualizado = ? WHERE id = ?').run(estrellas, Date.now(), id);
    avisar(t.usuario_id);
  }

  const deUsuario = (uid) => ({
    tickets: db.prepare(`${SELECT} WHERE t.usuario_id = ? ORDER BY t.numero`).all(uid).map(formato),
    mensajes: db.prepare('SELECT * FROM mensajes WHERE usuario_id = ? ORDER BY creado').all(uid)
  });

  const listar = (usuario) => db.prepare(
    `${SELECT} ${usuario.rol === 'tecnico' ? 'WHERE t.visita IS NOT NULL' : ''} ORDER BY t.actualizado DESC`
  ).all().map(formato);

  const detalle = (usuario, id) => ({
    ticket: formato(visible(usuario, id)),
    mensajes: db.prepare('SELECT * FROM mensajes WHERE ticket_id = ? ORDER BY creado').all(id),
    historial: db.prepare(`SELECT h.estado, h.creado, u.nombre AS actor FROM historial h
      JOIN usuarios u ON u.id = h.actor_id WHERE h.ticket_id = ? ORDER BY h.id`).all(id)
  });

  return { sincronizar, accion, responder, calificar, deUsuario, listar, detalle };
}
