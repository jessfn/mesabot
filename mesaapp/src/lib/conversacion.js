import { ARBOL_INICIAL, ESTADOS, mensajeDeNodo } from '@mesabot/shared';
import { db, guardarMeta, leerMeta, nuevoId } from './db.js';
import { enviarUsos, sincronizar } from './sync.js';

const arbolActual = async () => (await leerMeta('bot'))?.arbol ?? ARBOL_INICIAL;
const enviar = () => sincronizar().catch(() => {}); // sin señal se reintenta al reconectar

let reloj = 0;
const ahora = () => (reloj = Math.max(Date.now(), reloj + 1)); // conserva el orden de las burbujas

export const decir = (ticketId, autor, texto) =>
  db.mensajes.add({ id: nuevoId(), ticket_id: ticketId, autor, texto, creado: ahora(), pendiente: 1 });

export const folioDe = (t) => t.folio ?? `Provisional ${t.id.slice(0, 4).toUpperCase()}`;

export async function nuevoTicket() {
  const arbol = await arbolActual();
  const t = { id: nuevoId(), estado: 'diagnostico', categoria: 'Sin categoría', prioridad: 'media', nodo: arbol.inicio, arbol, creado: ahora(), pendiente: 1 };
  await db.tickets.add(t);
  await decir(t.id, 'sistema', `Nueva solicitud · ${ESTADOS.diagnostico.etiqueta}`);
  await decir(t.id, 'bot', mensajeDeNodo(arbol, t.nodo));
}

// Vacunas: antes de las preguntas de la categoría se ofrece lo que ya le funcionó a otras personas.
export const opcionesVacuna = ({ vacuna }) => (vacuna.actual
  ? [{ texto: 'Sí, quedó resuelto', accion: 'resuelto', vacuna: 'si' }, { texto: 'No, sigue igual', vacuna: 'no' }]
  : [...vacuna.lista.map((v) => ({ texto: v.titulo, vacuna: v.id })), { texto: 'Es otra cosa', vacuna: 'otra' }]);

async function anotarUso(ticket, funciono) {
  await guardarMeta('usos', [...((await leerMeta('usos')) ?? []), { vacuna: ticket.vacuna.actual, caso: ticket.id, funciono }]);
  enviarUsos().catch(() => {});
}

async function seguirArbol(ticket) {
  const { destino } = ticket.vacuna;
  await db.tickets.update(ticket.id, { nodo: destino, vacuna: null });
  await decir(ticket.id, 'bot', mensajeDeNodo(ticket.arbol, destino));
}

async function conVacuna(ticket, opcion) {
  if (opcion.vacuna === 'otra') return seguirArbol(ticket);
  if (opcion.vacuna === 'no') {
    await anotarUso(ticket, false);
    const lista = ticket.vacuna.lista.filter((v) => v.id !== ticket.vacuna.actual);
    if (!lista.length) return seguirArbol(ticket);
    await db.tickets.update(ticket.id, { vacuna: { ...ticket.vacuna, lista, actual: null } });
    return decir(ticket.id, 'bot', '¿Se parece a alguno de estos?');
  }
  const v = ticket.vacuna.lista.find((x) => x.id === opcion.vacuna);
  await db.tickets.update(ticket.id, { vacuna: { ...ticket.vacuna, actual: v.id } });
  await decir(ticket.id, 'bot', `Prueba esto:\n${v.pasos}\n\n¿Se resolvió?`);
}

// Cada ticket conserva el árbol con el que empezó, aunque se publique otro a la mitad.
export async function elegir(ticket, opcion) {
  await decir(ticket.id, 'usuario', opcion.texto);
  if (opcion.vacuna === 'si') await anotarUso(ticket, true);
  else if (opcion.vacuna) return conVacuna(ticket, opcion);
  if (opcion.accion === 'resuelto' || opcion.accion === 'cerrar') {
    const estado = opcion.accion === 'resuelto' ? 'finalizado' : 'cancelado';
    await decir(ticket.id, 'bot', estado === 'finalizado'
      ? 'Excelente. Cerré esta solicitud. Si tienes otro problema, pide ayuda de nuevo.'
      : 'Cerré esta solicitud. Puedes abrir otra cuando quieras.');
    // Un cierre sin agente y sin solución no se envía al servidor.
    await db.tickets.update(ticket.id, { estado, pendiente: estado === 'finalizado' ? 1 : 0 });
    if (estado === 'cancelado') await db.mensajes.where('ticket_id').equals(ticket.id).modify({ pendiente: 0 });
    return enviar();
  }
  const cambios = { nodo: opcion.ir };
  if (opcion.categoria) Object.assign(cambios, { categoria: opcion.categoria, prioridad: opcion.prioridad });
  const lista = opcion.categoria ? ((await leerMeta('vacunas')) ?? []).filter((v) => v.categoria === opcion.categoria).slice(0, 3) : [];
  if (lista.length) {
    await db.tickets.update(ticket.id, { ...cambios, vacuna: { lista, destino: opcion.ir, actual: null } });
    return decir(ticket.id, 'bot', 'Esto ya se ha resuelto antes. ¿Es alguno de estos casos?');
  }
  await db.tickets.update(ticket.id, cambios);
  await decir(ticket.id, 'bot', mensajeDeNodo(ticket.arbol, opcion.ir));
}

export async function escalar(ticket, enLinea) {
  await decir(ticket.id, 'sistema', enLinea ? 'Enviado a la mesa de servicio' : 'Guardado en tu celular · se enviará al volver la señal');
  await db.tickets.update(ticket.id, { estado: 'pendiente_envio' });
  return enviar();
}

export async function escribir(ticketId, texto) {
  await decir(ticketId, 'usuario', texto);
  return enviar();
}

// Una solicitud que nunca llegó al servidor se descarta aquí mismo.
export async function descartar(ticket) {
  await db.tickets.update(ticket.id, { estado: 'cancelado', pendiente: 0 });
  await db.mensajes.where('ticket_id').equals(ticket.id).modify({ pendiente: 0 });
}
