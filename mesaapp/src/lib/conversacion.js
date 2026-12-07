import { ARBOL_INICIAL, ESTADOS, mensajeDeNodo } from '@mesabot/shared';
import { db, leerMeta, nuevoId } from './db.js';
import { sincronizar } from './sync.js';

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

// Cada ticket conserva el árbol con el que empezó, aunque se publique otro a la mitad.
export async function elegir(ticket, opcion) {
  await decir(ticket.id, 'usuario', opcion.texto);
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
