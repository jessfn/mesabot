import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { HttpError } from './errores.js';
import { tablaDe } from './usuarios.js';

const DURACION = 1000 * 60 * 60 * 24 * 30;

export function hashClave(clave) {
  const sal = randomBytes(16);
  return `${sal.toString('hex')}:${scryptSync(clave, sal, 32).toString('hex')}`;
}

function claveCorrecta(clave, guardada) {
  const [sal, hash] = guardada.split(':');
  return timingSafeEqual(scryptSync(clave, Buffer.from(sal, 'hex'), 32), Buffer.from(hash, 'hex'));
}

const publico = ({ id, nombre, correo, rol, area, cambiar_clave }) => ({ id, nombre, correo, rol, area, cambiar_clave });

export function crearAuth(db) {
  const fallos = new Map(); // freno simple contra intentos repetidos

  async function entrar(correo, clave) {
    const llave = String(correo || '').trim().toLowerCase();
    const f = fallos.get(llave);
    if (f && f.n >= 5 && Date.now() - f.t < 60_000) throw new HttpError(429, 'Demasiados intentos. Espera un minuto.');
    const u = (await db.query('SELECT * FROM cuentas WHERE correo = $1', [llave])).rows[0];
    if (!u || !u.activo || !claveCorrecta(String(clave || ''), u.clave)) {
      fallos.set(llave, { n: (f?.n || 0) + 1, t: Date.now() });
      throw new HttpError(401, 'Correo o contraseña incorrectos.');
    }
    fallos.delete(llave);
    const token = randomBytes(32).toString('hex');
    await db.query('INSERT INTO sesiones VALUES ($1, $2, $3)', [token, u.id, Date.now() + DURACION]);
    return { token, usuario: publico(u) };
  }

  async function usuarioDeToken(token) {
    if (!token) return null;
    const { rows } = await db.query(
      'SELECT u.* FROM sesiones s JOIN cuentas u ON u.id = s.usuario_id WHERE s.token = $1 AND s.expira > $2 AND u.activo', [token, Date.now()]
    );
    return rows[0] ? publico(rows[0]) : null;
  }

  const salir = (token) => db.query('DELETE FROM sesiones WHERE token = $1', [token]);

  // La contraseña temporal que entregó el administrador se cambia antes de usar el sistema.
  async function cambiarClave(usuario, token, nueva) {
    if (String(nueva ?? '').length < 8) throw new HttpError(400, 'La contraseña necesita al menos 8 caracteres.');
    const { clave } = (await db.query('SELECT clave FROM cuentas WHERE id = $1', [usuario.id])).rows[0];
    if (claveCorrecta(String(nueva), clave)) throw new HttpError(400, 'Elige una contraseña distinta a la temporal.');
    await db.query(`UPDATE ${tablaDe(usuario.rol)} SET clave = $1, cambiar_clave = FALSE WHERE id = $2`, [hashClave(String(nueva)), usuario.id]);
    await db.query('DELETE FROM sesiones WHERE usuario_id = $1 AND token <> $2', [usuario.id, token]);
  }

  // Sin roles: cualquier sesión. `temporal` deja pasar a quien aún no cambia su contraseña.
  function sesionTemporal() {
    return async (req, _res, next) => {
      req.token = req.get('authorization')?.replace(/^Bearer /, '');
      req.usuario = await usuarioDeToken(req.token);
      next(req.usuario ? undefined : new HttpError(401, 'Inicia sesión de nuevo.'));
    };
  }

  function requerir(...roles) {
    return async (req, _res, next) => {
      req.token = req.get('authorization')?.replace(/^Bearer /, '');
      req.usuario = await usuarioDeToken(req.token);
      if (!req.usuario) return next(new HttpError(401, 'Inicia sesión de nuevo.'));
      if (req.usuario.cambiar_clave) return next(new HttpError(403, 'Primero cambia tu contraseña temporal.'));
      if (roles.length && !roles.includes(req.usuario.rol)) return next(new HttpError(403, 'No tienes permiso para esto.'));
      next();
    };
  }

  return { entrar, salir, usuarioDeToken, requerir, sesionTemporal, cambiarClave };
}
