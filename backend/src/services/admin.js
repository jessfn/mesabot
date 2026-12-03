import { HttpError } from '../errores.js';
import { ROLES, guardarUsuario } from '../usuarios.js';

export function crearServicioAdmin(db, expulsar) {
  const listar = async () => (await db.query('SELECT id, nombre, correo, rol, area, activo FROM usuarios ORDER BY nombre')).rows;
  const campo = (v, max = 80) => String(v ?? '').trim().slice(0, max);

  function revisar({ nombre, rol }) {
    if (!campo(nombre)) throw new HttpError(400, 'Escribe el nombre.');
    if (!ROLES.includes(rol)) throw new HttpError(400, 'Rol no válido.');
  }
  const revisarClave = (c) => { if (String(c ?? '').length < 8) throw new HttpError(400, 'La contraseña necesita al menos 8 caracteres.'); };

  async function crear(d) {
    revisar(d);
    revisarClave(d.clave);
    const correo = campo(d.correo, 120).toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(correo)) throw new HttpError(400, 'Correo no válido.');
    if ((await db.query('SELECT 1 FROM usuarios WHERE correo = $1', [correo])).rows.length) throw new HttpError(409, 'Ese correo ya está registrado.');
    await guardarUsuario(db, { nombre: campo(d.nombre), correo, rol: d.rol, area: campo(d.area), clave: String(d.clave) });
  }

  async function editar(yo, id, d) {
    revisar(d);
    const u = (await db.query('SELECT * FROM usuarios WHERE id = $1', [id])).rows[0];
    if (!u) throw new HttpError(404, 'Usuario no encontrado.');
    const activo = d.activo !== false;
    if (u.id === yo.id && (!activo || d.rol !== 'admin')) throw new HttpError(409, 'No puedes quitarte tu propio acceso de administrador.');
    if (d.clave) revisarClave(d.clave);
    await db.query('UPDATE usuarios SET nombre = $1, rol = $2, area = $3, activo = $4 WHERE id = $5', [campo(d.nombre), d.rol, campo(d.area), activo, id]);
    if (d.clave) await guardarUsuario(db, { nombre: campo(d.nombre), correo: u.correo, rol: d.rol, area: campo(d.area), clave: String(d.clave) }, { actualizar: true });
    if (d.clave || !activo || d.rol !== u.rol) {
      await db.query('DELETE FROM sesiones WHERE usuario_id = $1', [id]);
      expulsar(u.id);
    }
  }

  return { listar, crear, editar };
}
