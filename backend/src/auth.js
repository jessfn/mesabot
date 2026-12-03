import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { HttpError } from './errores.js';

const DURACION = 1000 * 60 * 60 * 24 * 30;

export function hashClave(clave) {
  const sal = randomBytes(16);
  return `${sal.toString('hex')}:${scryptSync(clave, sal, 32).toString('hex')}`;
}

function claveCorrecta(clave, guardada) {
  const [sal, hash] = guardada.split(':');
  return timingSafeEqual(scryptSync(clave, Buffer.from(sal, 'hex'), 32), Buffer.from(hash, 'hex'));
}

const publico = ({ id, nombre, correo, rol, area }) => ({ id, nombre, correo, rol, area });

export function crearAuth(db) {
  const fallos = new Map(); // freno simple contra intentos repetidos

  function entrar(correo, clave) {
    const llave = String(correo || '').trim().toLowerCase();
    const f = fallos.get(llave);
    if (f && f.n >= 5 && Date.now() - f.t < 60_000) throw new HttpError(429, 'Demasiados intentos. Espera un minuto.');
    const u = db.prepare('SELECT * FROM usuarios WHERE correo = ?').get(llave);
    if (!u || !claveCorrecta(String(clave || ''), u.clave)) {
      fallos.set(llave, { n: (f?.n || 0) + 1, t: Date.now() });
      throw new HttpError(401, 'Correo o contraseña incorrectos.');
    }
    fallos.delete(llave);
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sesiones VALUES (?, ?, ?)').run(token, u.id, Date.now() + DURACION);
    return { token, usuario: publico(u) };
  }

  function usuarioDeToken(token) {
    if (!token) return null;
    const u = db.prepare(
      'SELECT u.* FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token = ? AND s.expira > ?'
    ).get(token, Date.now());
    return u ? publico(u) : null;
  }

  const salir = (token) => db.prepare('DELETE FROM sesiones WHERE token = ?').run(token);

  function requerir(...roles) {
    return (req, _res, next) => {
      req.token = req.get('authorization')?.replace(/^Bearer /, '');
      req.usuario = usuarioDeToken(req.token);
      if (!req.usuario) return next(new HttpError(401, 'Inicia sesión de nuevo.'));
      if (roles.length && !roles.includes(req.usuario.rol)) return next(new HttpError(403, 'No tienes permiso para esto.'));
      next();
    };
  }

  return { entrar, salir, usuarioDeToken, requerir };
}
