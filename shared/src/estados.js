import { puedeAtender } from './niveles.js';

// Estatus del ticket. `paso` alimenta la barra de avance (1 a 4).
export const ESTADOS = {
  diagnostico: { etiqueta: 'Diagnóstico', paso: 1, tono: 'info' },
  pendiente_envio: { etiqueta: 'Pendiente de envío', paso: 1, tono: 'warn' },
  en_cola: { etiqueta: 'En cola', paso: 2, tono: 'info' },
  en_revision: { etiqueta: 'En revisión', paso: 3, tono: 'info' },
  esperando_usuario: { etiqueta: 'Esperando tu respuesta', paso: 3, tono: 'warn' },
  visita_programada: { etiqueta: 'Visita programada', paso: 3, tono: 'warn' },
  en_reparacion: { etiqueta: 'En reparación', paso: 3, tono: 'warn' },
  por_confirmar: { etiqueta: 'Por confirmar', paso: 3, tono: 'ok' },
  finalizado: { etiqueta: 'Finalizado', paso: 4, tono: 'ok' },
  cancelado: { etiqueta: 'Cancelado', paso: 4, tono: 'mut' }
};

export const PRIORIDADES = ['baja', 'media', 'alta', 'critica'];

export const estaAbierto = (estado) => estado !== 'finalizado' && estado !== 'cancelado';

// Acciones permitidas: desde qué estados, hacia cuál y quién puede hacerlas.
// El personal además debe ser del nivel en el que está el ticket (el administrador siempre puede).
const MESA = ['agente', 'tecnico', 'subdirector', 'admin'];
const SITIO = ['tecnico', 'admin'];
const EN_CURSO = ['en_cola', 'en_revision', 'esperando_usuario', 'visita_programada', 'en_reparacion'];

export const ACCIONES = {
  tomar: { texto: 'Tomar ticket', de: ['en_cola'], a: 'en_revision', roles: MESA },
  pedir_info: { texto: 'Pedir información', de: ['en_revision'], a: 'esperando_usuario', roles: MESA },
  retomar: { texto: 'Continuar sin respuesta', de: ['esperando_usuario'], a: 'en_revision', roles: MESA },
  programar_visita: { texto: 'Programar visita', de: ['en_revision', 'visita_programada'], a: 'visita_programada', roles: SITIO, nivel: [2] },
  iniciar_reparacion: { texto: 'Iniciar reparación', de: ['visita_programada'], a: 'en_reparacion', roles: SITIO, nivel: [2] },
  resolver: { texto: 'Resolver y documentar', de: ['en_revision', 'esperando_usuario', 'en_reparacion'], a: 'por_confirmar', roles: MESA },
  decidir: { texto: 'Registrar decisión', de: ['en_revision'], a: 'en_revision', roles: ['subdirector', 'admin'], nivel: [3] },
  escalar: { texto: 'Escalar', de: EN_CURSO, a: 'en_cola', roles: MESA, nivel: [1, 2], salto: 1 },
  devolver: { texto: 'Devolver', de: EN_CURSO, a: 'en_cola', roles: MESA, nivel: [2, 3], salto: -1 },
  confirmar: { texto: 'Sí, cerrar', de: ['por_confirmar'], a: 'finalizado', roles: ['usuario'] },
  reabrir: { texto: 'Sigue fallando', de: ['por_confirmar'], a: 'en_revision', roles: ['usuario'] },
  cancelar: { texto: 'Cancelar ticket', de: ['en_cola'], a: 'cancelado', roles: ['usuario', 'agente', 'admin'], sinEscalar: true }
};

// Devuelve por qué no se puede, o null si sí se puede.
export function impedimento(accion, ticket, rol) {
  const nivel = ticket.nivel ?? 1;
  if (!accion.roles.includes(rol)) return 'rol';
  if (rol !== 'usuario' && !puedeAtender(rol, nivel)) return 'rol';
  if (!accion.de.includes(ticket.estado)) return 'estado';
  if (accion.nivel && !accion.nivel.includes(nivel)) return 'estado';
  if (accion.sinEscalar && (ticket.nivel_max ?? 1) > 1) return 'estado';
  return null;
}

export const accionesPara = (ticket, rol) =>
  Object.entries(ACCIONES)
    .filter(([, a]) => !impedimento(a, ticket, rol))
    .map(([id, a]) => ({ id, ...a }));
