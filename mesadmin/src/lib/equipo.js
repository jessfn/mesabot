import { MAX_CASOS } from '@mesabot/shared';

export function situacion(u) {
  if (!u.conectado) return ['fuera', 'Desconectado'];
  if (!u.disponible) return ['ausente', 'Ausente'];
  return u.carga >= MAX_CASOS ? ['lleno', 'Completo'] : ['libre', 'Disponible'];
}
export const sePuedeAsignar = (u) => u.conectado && u.disponible;
export const opcion = (u) => `${u.nombre} · ${u.carga} ${u.carga === 1 ? 'caso' : 'casos'}${sePuedeAsignar(u) ? '' : ` · ${situacion(u)[1]}`}`;
