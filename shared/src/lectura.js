// Mensajes del otro lado que se están mostrando y aún no tienen acuse, agrupados por ticket.
export function porMarcar(mensajes, autores) {
  const grupos = {};
  for (const m of mensajes) if (autores.includes(m.autor) && !m.leido && !m.pendiente) (grupos[m.ticket_id] ??= []).push(m.id);
  return Object.entries(grupos);
}
