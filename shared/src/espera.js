// Un ticket espera agente mientras ninguna persona de la mesa le haya contestado.
// Si el estatus avanza sin mensaje (visita, solución) la espera también termina, para no dejar al usuario atorado.
const EN_ESPERA = ['pendiente_envio', 'en_cola', 'en_revision'];
export const esperandoAgente = (ticket, mensajes) => !!ticket && EN_ESPERA.includes(ticket.estado) &&
  !mensajes.some((m) => m.ticket_id === ticket.id && (m.autor === 'agente' || m.autor === 'tecnico'));
