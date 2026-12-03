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
const STAFF = ['agente', 'admin'];
const SITIO = ['tecnico', 'agente', 'admin'];

export const ACCIONES = {
  tomar: { texto: 'Tomar ticket', de: ['en_cola'], a: 'en_revision', roles: STAFF },
  pedir_info: { texto: 'Pedir información', de: ['en_revision'], a: 'esperando_usuario', roles: STAFF },
  retomar: { texto: 'Retomar revisión', de: ['esperando_usuario'], a: 'en_revision', roles: STAFF },
  programar_visita: { texto: 'Programar visita', de: ['en_revision', 'visita_programada'], a: 'visita_programada', roles: STAFF },
  iniciar_reparacion: { texto: 'Iniciar reparación', de: ['visita_programada'], a: 'en_reparacion', roles: SITIO },
  resolver: { texto: 'Resolver y documentar', de: ['en_revision', 'en_reparacion'], a: 'por_confirmar', roles: SITIO },
  confirmar: { texto: 'Sí, cerrar', de: ['por_confirmar'], a: 'finalizado', roles: ['usuario'] },
  reabrir: { texto: 'Sigue fallando', de: ['por_confirmar'], a: 'en_revision', roles: ['usuario'] },
  cancelar: { texto: 'Cancelar ticket', de: ['en_cola'], a: 'cancelado', roles: ['usuario', ...STAFF] }
};

export const accionesPara = (estado, rol) =>
  Object.entries(ACCIONES)
    .filter(([, a]) => a.de.includes(estado) && a.roles.includes(rol))
    .map(([id, a]) => ({ id, ...a }));
