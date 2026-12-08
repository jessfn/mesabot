import { randomUUID } from 'node:crypto';
import { ACCIONES, EN_ATENCION, ESTADOS, NIVELES, NIVEL_DE, PRIORIDADES, estaAbierto, impedimento, puedeAtender } from '@mesabot/shared';
import { HttpError } from '../errores.js';

const folio = (n) => `MS-${String(n).padStart(4, '0')}`;
const texto = (v, max = 2000) => String(v ?? '').trim().slice(0, max);
const idValido = (v) => typeof v === 'string' && /^[\w-]{8,64}$/.test(v);
// Cada nivel ve lo que ha llegado hasta él; la mesa de ayuda y el administrador ven todo.
const filtroNivel = (rol, alias = '') => (NIVEL_DE[rol] > 1 ? `WHERE ${alias}nivel_max >= ${NIVEL_DE[rol]}` : '');
const soloConsulta = (t) => new HttpError(403, `El caso está en ${NIVELES[t.nivel]}: puedes consultarlo, pero no responder.`);

export function crearServicioTickets(db, avisar, notificar, reparto) {
  const MENSAJES = `SELECT m.*, f.nombre AS archivo_nombre, f.tipo AS archivo_tipo, f.tam AS archivo_tam
    FROM mensajes m LEFT JOIN archivos f ON f.id = m.archivo_id`;
  const SELECT = `SELECT t.*, u.nombre AS usuario, u.correo, u.area, a.nombre AS asignado
    FROM tickets t JOIN usuarios u ON u.id = t.usuario_id LEFT JOIN usuarios a ON a.id = t.asignado_id`;
  const formato = (t) => ({ ...t, folio: folio(t.numero) });
  const todas = async (q, sql, params) => (await q.query(sql, params)).rows;
  const fila = async (q, id) => (await todas(q, `${SELECT} WHERE t.id = $1`, [id]))[0];
  const notificarCambio = (t, titulo, cuerpo) => notificar(t.usuario_id, { titulo: `${folio(t.numero)} · ${titulo}`, cuerpo: texto(cuerpo, 140), ticketId: t.id });

  async function insertarMensaje(q, { id = randomUUID(), usuarioId, ticketId, autor, nombre = null, cuerpo, creado = Date.now(), archivoId = null }) {
    const r = await q.query(`INSERT INTO mensajes(id, usuario_id, ticket_id, autor, nombre, texto, creado, archivo_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [id, usuarioId, ticketId, autor, nombre, cuerpo, creado, archivoId]);
    return r.rows.length > 0;
  }

  const anotar = (q, ticketId, estado, actorId) =>
    q.query('INSERT INTO historial(ticket_id, estado, actor_id, creado) VALUES ($1, $2, $3, $4)', [ticketId, estado, actorId, Date.now()]);

  // `anterior` evita que dos personas apliquen la misma acción a la vez.
  async function cambiarEstado(q, id, anterior, estado, actorId, extra = {}) {
    const cierre = estado === 'finalizado' || estado === 'cancelado' ? { cerrado: Date.now() } : {};
    const campos = { estado, actualizado: Date.now(), ...cierre, ...extra };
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
        if (r.rows.length) {
          if (t.estado === 'finalizado') await q.query('UPDATE tickets SET cerrado = $1 WHERE id = $2', [Date.now(), t.id]);
          await anotar(q, t.id, t.estado, usuario.id);
        }
      }
      for (const m of mensajes) {
        const cuerpo = texto(m?.texto);
        if (!idValido(m?.id) || !cuerpo || !['usuario', 'bot', 'sistema'].includes(m.autor)) throw new HttpError(400, 'Mensaje no válido.');
        const t = m.ticket_id ? await fila(q, m.ticket_id) : null;
        if (m.ticket_id && t?.usuario_id !== usuario.id) throw new HttpError(403, 'Ese ticket no es tuyo.');
        await insertarMensaje(q, { id: m.id, usuarioId: usuario.id, ticketId: m.ticket_id || null, autor: m.autor, cuerpo, creado: Number(m.creado) || Date.now() });
      }
    });
    await reparto.repartir();
    avisar(usuario.id);
  }

  async function visible(usuario, id) {
    const t = await fila(db, id);
    if (!t || (usuario.rol === 'usuario' && t.usuario_id !== usuario.id)) throw new HttpError(404, 'Ticket no encontrado.');
    if (t.nivel_max < (NIVEL_DE[usuario.rol] ?? 0)) throw new HttpError(404, 'Ticket no encontrado.');
    return t;
  }

  async function accion(usuario, id, nombreAccion, datos = {}) {
    const def = Object.hasOwn(ACCIONES, nombreAccion) ? ACCIONES[nombreAccion] : null;
    if (!def) throw new HttpError(400, 'Acción desconocida.');
    const t = await visible(usuario, id);
    const falla = impedimento(def, t, usuario.rol);
    if (falla === 'rol') throw def.roles.includes(usuario.rol) ? soloConsulta(t) : new HttpError(403, 'No tienes permiso para esta acción.');
    if (falla) throw new HttpError(409, `El ticket ya está en "${ESTADOS[t.estado].etiqueta}" (${NIVELES[t.nivel]}).`);
    if (def.salto) return mover(usuario, t, def, datos);
    if (nombreAccion === 'decidir') return decidir(usuario, t, datos);
    if (nombreAccion === 'cerrar') return cerrar(usuario, t);
    const extra = {};
    let aviso = `${folio(t.numero)} · ${ESTADOS[def.a].etiqueta}`;
    if (nombreAccion === 'tomar') extra.asignado_id = usuario.id;
    if (nombreAccion === 'programar_visita') {
      const fecha = new Date(datos.visita);
      if (Number.isNaN(fecha.getTime())) throw new HttpError(400, 'Indica la fecha y hora de la visita.');
      extra.visita = fecha.toISOString();
      aviso += ` · ${fecha.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' })}`;
    }
    if (nombreAccion === 'resolver') {
      extra.solucion = texto(datos.solucion);
      extra.diagnostico = texto(datos.diagnostico) || null;
      if (extra.solucion.length < 10) throw new HttpError(400, 'Describe el trabajo realizado (mínimo 10 caracteres).');
    }
    if (nombreAccion === 'reabrir') extra.cerrado = null;
    await db.tx(async (q) => {
      await cambiarEstado(q, id, t.estado, def.a, usuario.id, extra);
      await insertarMensaje(q, { usuarioId: t.usuario_id, ticketId: id, autor: 'sistema', cuerpo: aviso });
    });
    avisar(t.usuario_id);
    await reparto.repartir(); // un caso resuelto o cerrado libera lugar
    if (usuario.id !== t.usuario_id) {
      const detalle = def.a === 'por_confirmar' ? 'Tu ticket quedó resuelto. Confirma para cerrarlo.' : aviso.replace(`${folio(t.numero)} · `, '');
      notificarCambio(t, ESTADOS[def.a].etiqueta, detalle);
    }
  }

  // Solo se puede asignar a alguien del nivel indicado que esté en el panel y disponible.
  async function persona(id, nivel) {
    const u = (await reparto.equipo()).find((x) => x.id === id);
    if (!u || u.nivel !== nivel) throw new HttpError(400, `Elige a alguien de ${NIVELES[nivel]}.`);
    if (!reparto.libre(u)) throw new HttpError(409, `${u.nombre} no está disponible.`);
    return u;
  }

  async function asignar(usuario, id, a) {
    const t = await visible(usuario, id);
    if (!puedeAtender(usuario.rol, t.nivel)) throw soloConsulta(t);
    if (!EN_ATENCION.includes(t.estado)) throw new HttpError(409, 'Este ticket ya no se puede reasignar.');
    const u = await persona(a, t.nivel);
    if (u.id === t.asignado_id) return;
    await db.tx(async (q) => {
      await q.query('UPDATE tickets SET asignado_id = $1 WHERE id = $2', [u.id, id]);
      if (t.estado !== 'en_cola') await insertarMensaje(q, { usuarioId: t.usuario_id, ticketId: id, autor: 'sistema', cuerpo: `${folio(t.numero)} · Ahora te atiende ${u.nombre}` });
    });
    await reparto.repartir();
    avisar(t.usuario_id);
  }

  // Los casos de alguien que ya no los atiende vuelven a la cola de su nivel.
  async function liberar(actorId, personaId) {
    const suyos = (await todas(db, 'SELECT * FROM tickets WHERE asignado_id = $1', [personaId])).filter((t) => EN_ATENCION.includes(t.estado));
    for (const t of suyos) {
      await db.tx(async (q) => {
        await cambiarEstado(q, t.id, t.estado, 'en_cola', actorId, { asignado_id: null });
        await insertarMensaje(q, { usuarioId: t.usuario_id, ticketId: t.id, autor: 'sistema', cuerpo: `${folio(t.numero)} · Tu caso pasa a otra persona del equipo` });
      });
      avisar(t.usuario_id);
    }
    await reparto.repartir();
  }

  // Cierre pedido por la persona. Si nadie alcanzó a atenderla queda cancelada; si no, finalizada.
  async function cerrar(usuario, t) {
    const atendido = t.estado === 'por_confirmar' || (await todas(db, "SELECT 1 FROM mensajes WHERE ticket_id = $1 AND autor IN ('agente','tecnico') LIMIT 1", [t.id])).length > 0;
    const destinoFinal = atendido ? 'finalizado' : 'cancelado';
    const extra = atendido && !t.solucion ? { solucion: 'La persona usuaria dio por terminada la solicitud al iniciar una nueva.' } : {};
    await db.tx(async (q) => {
      await cambiarEstado(q, t.id, t.estado, destinoFinal, usuario.id, extra);
      await insertarMensaje(q, { usuarioId: t.usuario_id, ticketId: t.id, autor: 'sistema', cuerpo: `${folio(t.numero)} · Cerrado por la persona usuaria` });
    });
    await reparto.repartir();
    avisar(t.usuario_id);
  }

  // Escalar o devolver: el caso entra a la cola del otro nivel con el mismo chat.
  async function mover(usuario, t, def, datos) {
    const motivo = texto(datos.motivo, 1000);
    const intentado = def.salto > 0 ? texto(datos.intentado, 1000) : null;
    if (motivo.length < 10) throw new HttpError(400, 'Explica el motivo (mínimo 10 caracteres).');
    if (def.salto > 0 && intentado.length < 10) throw new HttpError(400, 'Describe lo que ya se intentó (mínimo 10 caracteres).');
    const nivel = t.nivel + def.salto;
    const aviso = `Tu caso ${def.salto > 0 ? 'pasó' : 'regresó'} a ${NIVELES[nivel]}`;
    const elegido = datos.a ? await persona(Number(datos.a), nivel) : null; // sin elegir, se reparte solo
    await db.tx(async (q) => {
      await cambiarEstado(q, t.id, t.estado, 'en_cola', usuario.id, { nivel, nivel_max: Math.max(nivel, t.nivel_max), asignado_id: elegido?.id ?? null });
      await q.query('INSERT INTO escalamientos(ticket_id, de, a, motivo, intentado, actor_id, creado) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [t.id, t.nivel, nivel, motivo, intentado, usuario.id, Date.now()]);
      await insertarMensaje(q, { usuarioId: t.usuario_id, ticketId: t.id, autor: 'sistema', cuerpo: `${folio(t.numero)} · ${aviso}` });
    });
    await reparto.repartir();
    avisar(t.usuario_id);
    notificarCambio(t, NIVELES[nivel], aviso);
  }

  async function decidir(usuario, t, datos) {
    const decision = texto(datos.decision, 1000);
    if (decision.length < 10) throw new HttpError(400, 'Escribe la decisión (mínimo 10 caracteres).');
    await db.tx(async (q) => {
      await q.query('UPDATE tickets SET decision = $1, actualizado = $2 WHERE id = $3', [decision, Date.now(), t.id]);
      await insertarMensaje(q, { usuarioId: t.usuario_id, ticketId: t.id, autor: 'sistema', cuerpo: `${folio(t.numero)} · Decisión de Subdirección: ${decision}` });
    });
    avisar(t.usuario_id);
    notificarCambio(t, 'Decisión de Subdirección', decision);
  }

  async function responder(usuario, id, cuerpo) {
    const t = await visible(usuario, id);
    if (!estaAbierto(t.estado)) throw new HttpError(409, 'El ticket ya está cerrado.');
    const limpio = texto(cuerpo);
    if (!limpio) throw new HttpError(400, 'Escribe un mensaje.');
    if (!puedeAtender(usuario.rol, t.nivel)) throw soloConsulta(t);
    await db.tx(async (q) => {
      // Contestar un caso en cola es tomarlo: así no se queda sin responsable.
      if (t.estado === 'en_cola') await cambiarEstado(q, id, 'en_cola', 'en_revision', usuario.id, { asignado_id: usuario.id });
      await insertarMensaje(q, { usuarioId: t.usuario_id, ticketId: id, autor: usuario.rol === 'tecnico' ? 'tecnico' : 'agente', nombre: usuario.nombre, cuerpo: limpio });
    });
    avisar(t.usuario_id);
    notificarCambio(t, usuario.nombre, limpio); // incluye la primera respuesta, la que termina la espera
  }

  async function calificar(usuario, id, estrellas) {
    const t = await visible(usuario, id);
    if (t.usuario_id !== usuario.id || t.estado !== 'finalizado') throw new HttpError(409, 'Solo puedes calificar tus tickets finalizados.');
    if (![1, 2, 3, 4, 5].includes(estrellas)) throw new HttpError(400, 'La calificación va de 1 a 5.');
    await db.query('UPDATE tickets SET calificacion = $1, actualizado = $2 WHERE id = $3', [estrellas, Date.now(), id]);
    avisar(t.usuario_id);
  }

  // "Entregado": el otro lado ya descargó el mensaje, aunque todavía no lo haya abierto.
  async function entregar(condicion, params = []) {
    const r = await db.query(`UPDATE mensajes SET entregado = $1 WHERE entregado IS NULL AND ${condicion} RETURNING usuario_id`, [Date.now(), ...params]);
    for (const uid of new Set(r.rows.map((x) => x.usuario_id))) avisar(uid);
  }
  const recibirUsuario = (uid) => entregar("autor IN ('agente','tecnico') AND usuario_id = $2", [uid]);
  const recibirMesa = (usuario) => entregar(`autor = 'usuario' AND ticket_id IN (SELECT id FROM tickets ${filtroNivel(usuario.rol)})`);

  const deUsuario = async (uid) => ({
    tickets: (await todas(db, `${SELECT} WHERE t.usuario_id = $1 ORDER BY t.numero`, [uid])).map(formato),
    mensajes: await todas(db, `${MENSAJES} WHERE m.usuario_id = $1 ORDER BY m.creado`, [uid])
  });

  const listar = async (usuario) => (await todas(db,
    `${SELECT} ${filtroNivel(usuario.rol, 't.')} ORDER BY t.actualizado DESC`)).map(formato);

  const expediente = async (t) => ({
    ticket: formato(t),
    mensajes: await todas(db, `${MENSAJES} WHERE m.ticket_id = $1 ORDER BY m.creado`, [t.id]),
    archivos: await todas(db, 'SELECT * FROM archivos WHERE ticket_id = $1 ORDER BY creado', [t.id]),
    historial: await todas(db, `SELECT h.estado, h.creado, u.nombre AS actor, u.rol FROM historial h
      JOIN usuarios u ON u.id = h.actor_id WHERE h.ticket_id = $1 ORDER BY h.id`, [t.id]),
    escalamientos: await todas(db, `SELECT e.de, e.a, e.motivo, e.intentado, e.creado, u.nombre AS actor FROM escalamientos e
      JOIN usuarios u ON u.id = e.actor_id WHERE e.ticket_id = $1 ORDER BY e.id`, [t.id])
  });
  const detalle = async (usuario, id) => expediente(await visible(usuario, id));

  // El archivo y su burbuja en el chat se crean juntos. Reintentar no duplica.
  async function adjuntar(usuario, ticketId, { id, mensajeId, nombre, tipo, datos }, almacen) {
    if (!idValido(id) || !idValido(mensajeId)) throw new HttpError(400, 'Envío no válido.');
    const t = await visible(usuario, ticketId);
    const previo = (await todas(db, 'SELECT ticket_id FROM archivos WHERE id = $1', [id]))[0];
    if (previo) {
      if (previo.ticket_id !== ticketId) throw new HttpError(409, 'Identificador repetido.');
      return;
    }
    if (!estaAbierto(t.estado)) throw new HttpError(409, 'El ticket ya está cerrado.');
    if (usuario.rol !== 'usuario' && !puedeAtender(usuario.rol, t.nivel)) throw soloConsulta(t);
    await almacen.guardar(id, datos);
    const esDuenio = usuario.rol === 'usuario';
    await db.tx(async (q) => {
      await q.query('INSERT INTO archivos VALUES ($1, $2, $3, $4, $5, $6, $7)', [id, ticketId, usuario.id, nombre, tipo, datos.length, Date.now()]);
      await insertarMensaje(q, { id: mensajeId, usuarioId: t.usuario_id, ticketId, archivoId: id, cuerpo: nombre,
        autor: esDuenio ? 'usuario' : usuario.rol === 'tecnico' ? 'tecnico' : 'agente', nombre: esDuenio ? null : usuario.nombre });
    });
    avisar(t.usuario_id);
    if (!esDuenio) notificarCambio(t, usuario.nombre, `Te envió un archivo: ${nombre}`);
  }

  async function archivo(usuario, id) {
    const a = (await todas(db, 'SELECT * FROM archivos WHERE id = $1', [id]))[0];
    if (!a) throw new HttpError(404, 'Archivo no encontrado.');
    await visible(usuario, a.ticket_id);
    return a;
  }

  // Tickets resueltos que nadie confirmó en 48 horas.
  async function cerrarVencidos(ahora = Date.now()) {
    const viejos = await todas(db, "SELECT * FROM tickets WHERE estado = 'por_confirmar' AND actualizado < $1", [ahora - 48 * 3600_000]);
    for (const t of viejos) {
      await db.tx(async (q) => {
        await cambiarEstado(q, t.id, 'por_confirmar', 'finalizado', t.asignado_id ?? t.usuario_id);
        await insertarMensaje(q, { usuarioId: t.usuario_id, ticketId: t.id, autor: 'sistema', cuerpo: `${folio(t.numero)} · Cerrado automáticamente a las 48 h` });
      });
      avisar(t.usuario_id);
      notificarCambio(t, 'Finalizado', 'Se cerró automáticamente a las 48 horas.');
    }
  }

  // Cada lado solo puede marcar como leído lo que escribió el otro, y solo los mensajes que de verdad mostró.
  async function leer(usuario, id, ids) {
    if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !ids.every(idValido)) throw new HttpError(400, 'Envío no válido.');
    const t = await visible(usuario, id);
    // Quien solo consulta no marca como leído: el usuario creería que ya lo atienden.
    if (usuario.rol !== 'usuario' && !puedeAtender(usuario.rol, t.nivel)) return;
    const autores = usuario.rol === 'usuario' ? "('agente','tecnico')" : "('usuario')";
    const marcas = ids.map((_, i) => `$${i + 3}`).join(', ');
    const r = await db.query(`UPDATE mensajes SET leido = $1, entregado = COALESCE(entregado, $1) WHERE ticket_id = $2 AND leido IS NULL AND autor IN ${autores} AND id IN (${marcas}) RETURNING id`,
      [Date.now(), id, ...ids]);
    if (r.rows.length) avisar(t.usuario_id);
  }

  // Quién puede recibir el "escribiendo…" de este ticket.
  const destino = async (usuario, id) => (await visible(usuario, id)).usuario_id;

  return { liberar, sincronizar, asignar, accion, responder, calificar, deUsuario, listar, detalle, adjuntar, archivo, cerrarVencidos, destino, leer, recibirUsuario, recibirMesa };
}
