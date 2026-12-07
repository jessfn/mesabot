import { hashClave } from './auth.js';

export const ROLES = ['usuario', 'agente', 'tecnico', 'subdirector', 'admin'];

export async function guardarUsuario(db, { nombre, correo, rol, area, clave }, { actualizar = false } = {}) {
  const conflicto = actualizar
    ? 'DO UPDATE SET nombre = EXCLUDED.nombre, rol = EXCLUDED.rol, area = EXCLUDED.area, clave = EXCLUDED.clave'
    : 'DO NOTHING';
  await db.query(`INSERT INTO usuarios(nombre, correo, rol, area, clave) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (correo) ${conflicto}`,
    [nombre, correo.trim().toLowerCase(), rol, area, hashClave(clave)]);
}
