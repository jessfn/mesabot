import { EN_ATENCION, NIVEL_DE, ROLES_NOMBRE } from '@mesabot/shared';
import { HttpError } from '../errores.js';
import { ROLES, guardarUsuario, tablaDe } from '../usuarios.js';

const campo = (v, max = 80) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
export const revisarClave = (c) => { if (String(c ?? '').length < 8) throw new HttpError(400, 'La contraseña necesita al menos 8 caracteres.'); };

function ficha(d) {
  const f = { nombre: campo(d.nombre), telefono: campo(d.telefono, 20).replace(/[\s()-]/g, ''), cargo: campo(d.cargo), area: campo(d.area), rol: d.rol };
  if (f.nombre.split(' ').length < 2) throw new HttpError(400, 'Escribe el nombre completo (nombre y apellido).');
  if (!/^(\+52)?\d{10}$/.test(f.telefono)) throw new HttpError(400, 'El teléfono debe tener 10 dígitos.');
  if (!f.cargo) throw new HttpError(400, 'Escribe el cargo.');
  if (!f.area) throw new HttpError(400, 'Escribe el área.');
  if (!ROLES.includes(f.rol)) throw new HttpError(400, 'Rol no válido.');
  return f;
}

export function crearServicioAdmin(db, expulsar, liberar) {
  const listar = async () => (await db.query(`SELECT u.id, u.nombre, u.correo, u.telefono, u.cargo, u.rol, u.area, u.activo, u.disponible, u.cambiar_clave,
    (SELECT COUNT(*)::int FROM tickets t WHERE t.asignado_id = u.id AND t.estado IN (${EN_ATENCION.map((e) => `'${e}'`).join(',')})) AS casos
    FROM usuarios u ORDER BY u.nombre`)).rows;
  const listarApp = async () => (await db.query(`SELECT u.id, u.nombre, u.correo, u.telefono, u.cargo, u.area, u.activo, u.cambiar_clave,
    COUNT(t.id)::int AS solicitudes, COUNT(t.id) FILTER (WHERE t.estado NOT IN ('finalizado','cancelado'))::int AS abiertas, MAX(t.creado) AS ultima
    FROM usuarios_app u LEFT JOIN tickets t ON t.usuario_id = u.id GROUP BY u.id ORDER BY u.nombre`)).rows;
  const bitacora = async (deApp) => (await db.query(`SELECT b.id, b.detalle, b.creado, a.nombre AS actor, u.nombre AS usuario FROM bitacora b
    JOIN usuarios a ON a.id = b.actor_id JOIN cuentas u ON u.id = b.usuario_id WHERE (u.rol = 'usuario') = $1 ORDER BY b.id DESC LIMIT 200`, [deApp])).rows;
  const anotar = (actor, usuario, detalle) => db.query('INSERT INTO bitacora(actor_id, usuario_id, detalle, creado) VALUES ($1, $2, $3, $4)', [actor, usuario, detalle, Date.now()]);

  async function crear(yo, d) {
    const f = ficha(d);
    revisarClave(d.clave);
    const correo = campo(d.correo, 120).toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(correo)) throw new HttpError(400, 'Correo no válido.');
    if ((await db.query('SELECT 1 FROM cuentas WHERE correo = $1', [correo])).rows.length) throw new HttpError(409, 'Ese correo ya está registrado.');
    await guardarUsuario(db, { ...f, correo, clave: String(d.clave) });
    const id = (await db.query(`UPDATE ${tablaDe(f.rol)} SET telefono = $1, cargo = $2, cambiar_clave = TRUE WHERE correo = $3 RETURNING id`, [f.telefono, f.cargo, correo])).rows[0].id;
    await anotar(yo.id, id, `Creó la cuenta como ${ROLES_NOMBRE[f.rol]}`);
  }


  // `deApp` dice en qué lista está la cuenta; no se pasa de una a otra.
  async function editar(yo, id, d, deApp = false) {
    const tabla = deApp ? 'usuarios_app' : 'usuarios';
    const u = (await db.query(`SELECT * FROM ${tabla} WHERE id = $1`, [id])).rows[0];
    if (!u) throw new HttpError(404, 'Usuario no encontrado.');
    const rolPrevio = deApp ? 'usuario' : u.rol;
    const f = ficha({ ...d, rol: deApp ? 'usuario' : d.rol });
    if (!deApp && f.rol === 'usuario') throw new HttpError(400, 'Las cuentas de la aplicación se administran en su propia lista.');
    const activo = d.activo !== false;
    // Como nadie puede quitarse a sí mismo, siempre queda al menos un administrador.
    if (u.id === yo.id && (!activo || f.rol !== 'admin')) throw new HttpError(409, 'No puedes quitarte tu propio acceso de administrador.');
    if (d.clave) revisarClave(d.clave);
    await db.query(`UPDATE ${tabla} SET nombre = $1, area = $2, activo = $3, telefono = $4, cargo = $5 WHERE id = $6`,
      [f.nombre, f.area, activo, f.telefono, f.cargo, id]);
    if (!deApp) await db.query('UPDATE usuarios SET rol = $1 WHERE id = $2', [f.rol, id]);
    if (d.clave) {
      await guardarUsuario(db, { ...f, correo: u.correo, clave: String(d.clave) }, { actualizar: true });
      await db.query(`UPDATE ${tabla} SET cambiar_clave = $1 WHERE id = $2`, [u.id !== yo.id, id]);
    }
    const cambios = [
      f.rol !== rolPrevio && `Cambió el rol de ${ROLES_NOMBRE[rolPrevio]} a ${ROLES_NOMBRE[f.rol]}`,
      activo !== u.activo && (activo ? 'Reactivó la cuenta' : 'Suspendió la cuenta'),
      d.clave && 'Restableció la contraseña',
      ['nombre', 'area', 'telefono', 'cargo'].some((k) => f[k] !== (u[k] ?? '')) && 'Actualizó sus datos'
    ].filter(Boolean);
    for (const c of cambios) await anotar(yo.id, id, c);
    if (d.clave || !activo || f.rol !== rolPrevio) {
      await db.query('DELETE FROM sesiones WHERE usuario_id = $1', [id]);
      expulsar(u.id);
    }
    // Quien deja su nivel suelta sus casos para que otra persona los atienda.
    if (NIVEL_DE[rolPrevio] && (!activo || (f.rol !== rolPrevio && f.rol !== 'admin'))) await liberar(yo.id, u.id);
  }

  return { listar, listarApp, bitacora, crear, editar };
}
