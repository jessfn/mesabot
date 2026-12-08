import { hashClave } from './auth.js';
import { HttpError } from './errores.js';

export const ROLES = ['usuario', 'agente', 'tecnico', 'subdirector', 'admin'];
export const tablaDe = (rol) => (rol === 'usuario' ? 'usuarios_app' : 'usuarios');

export async function guardarUsuario(db, { nombre, correo, rol, area, clave }, { actualizar = false } = {}) {
  const llave = correo.trim().toLowerCase();
  const previa = (await db.query('SELECT rol FROM cuentas WHERE correo = $1', [llave])).rows[0];
  if (previa && tablaDe(previa.rol) !== tablaDe(rol)) {
    if (actualizar) throw new HttpError(409, 'Ese correo ya pertenece a otro tipo de cuenta.');
    return;
  }
  const app = rol === 'usuario';
  const campos = app ? ['nombre', 'area', 'clave'] : ['nombre', 'area', 'clave', 'rol'];
  const conflicto = actualizar ? `DO UPDATE SET ${campos.map((c) => `${c} = EXCLUDED.${c}`).join(', ')}` : 'DO NOTHING';
  const valores = [nombre, llave, area, hashClave(clave), ...(app ? [] : [rol])];
  await db.query(`INSERT INTO ${tablaDe(rol)}(nombre, correo, area, clave${app ? '' : ', rol'})
    VALUES (${valores.map((_, i) => `$${i + 1}`).join(', ')}) ON CONFLICT (correo) ${conflicto}`, valores);
}
