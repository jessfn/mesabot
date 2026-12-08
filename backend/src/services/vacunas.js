import { apruebaVacunas } from '@mesabot/shared';
import { HttpError } from '../errores.js';

// Con tantos "no me sirvió" (y más fallos que aciertos) la vacuna se retira sola.
const FALLOS_PARA_RETIRAR = 3;
const texto = (v, max) => String(v ?? '').trim().slice(0, max);

export function crearServicioVacunas(db, tickets, alCambiar) {
  const todas = async (sql, params) => (await db.query(sql, params)).rows;
  // Los conteos solo cuentan desde la última aprobación: al corregirla empieza de cero.
  const SELECT = `SELECT v.*, a.nombre AS autor,
      COUNT(u.caso) FILTER (WHERE u.funciono)::int AS funciono, COUNT(u.caso) FILTER (WHERE NOT u.funciono)::int AS fallo
    FROM vacunas v JOIN usuarios a ON a.id = v.autor_id LEFT JOIN vacuna_usos u ON u.vacuna_id = v.id`;
  const AGRUPAR = 'GROUP BY v.id, a.nombre';

  function revisar(datos) {
    const titulo = texto(datos.titulo, 90);
    const pasos = texto(datos.pasos, 1000);
    if (titulo.length < 8) throw new HttpError(400, 'Describe el problema (mínimo 8 caracteres).');
    if (pasos.length < 15) throw new HttpError(400, 'Escribe los pasos para resolverlo (mínimo 15 caracteres).');
    return { titulo, pasos };
  }

  async function proponer(usuario, ticketId, datos) {
    const { ticket } = await tickets.detalle(usuario, ticketId); // respeta lo que su nivel puede ver
    if (!['por_confirmar', 'finalizado'].includes(ticket.estado) || ticket.resuelto_por_bot) {
      throw new HttpError(409, 'Solo se crea una vacuna de un caso que el equipo ya resolvió.');
    }
    const { titulo, pasos } = revisar(datos);
    const directa = apruebaVacunas(usuario.rol);
    const r = await db.query(`INSERT INTO vacunas(ticket_id, categoria, titulo, pasos, estado, autor_id, aprobo_id, creado, actualizado)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8) ON CONFLICT (ticket_id) DO NOTHING RETURNING id`,
      [ticketId, ticket.categoria, titulo, pasos, directa ? 'activa' : 'propuesta', usuario.id, directa ? usuario.id : null, Date.now()]);
    if (!r.rows.length) throw new HttpError(409, 'Este caso ya tiene una vacuna.');
    alCambiar();
  }

  // Aprobar (o reactivar), corregir el texto y retirar.
  async function editar(usuario, id, datos) {
    const v = (await todas('SELECT * FROM vacunas WHERE id = $1', [id]))[0];
    if (!v) throw new HttpError(404, 'Vacuna no encontrada.');
    const estado = datos.estado === 'activa' || datos.estado === 'retirada' ? datos.estado : v.estado;
    const { titulo, pasos } = revisar({ titulo: datos.titulo ?? v.titulo, pasos: datos.pasos ?? v.pasos });
    const reinicia = estado === 'activa' && (v.estado !== 'activa' || pasos !== v.pasos);
    await db.tx(async (q) => {
      if (reinicia) await q.query('DELETE FROM vacuna_usos WHERE vacuna_id = $1 AND NOT funciono', [id]);
      await q.query('UPDATE vacunas SET estado = $1, titulo = $2, pasos = $3, aprobo_id = $4, actualizado = $5 WHERE id = $6',
        [estado, titulo, pasos, usuario.id, Date.now(), id]);
    });
    alCambiar();
  }

  // Llega desde el celular, quizá mucho después y repetido: cada caso cuenta una vez.
  async function usos(usuario, lista) {
    if (!Array.isArray(lista) || lista.length > 100) throw new HttpError(400, 'Envío no válido.');
    let retiradas = 0;
    for (const u of lista) {
      if (!Number.isInteger(u?.vacuna) || typeof u.caso !== 'string' || !/^[\w-]{8,64}$/.test(u.caso)) throw new HttpError(400, 'Envío no válido.');
      const r = await db.query(`INSERT INTO vacuna_usos(vacuna_id, caso, usuario_id, funciono, creado)
        SELECT id, $2, $3, $4, $5 FROM vacunas WHERE id = $1 ON CONFLICT DO NOTHING RETURNING vacuna_id`,
        [u.vacuna, u.caso, usuario.id, u.funciono === true, Date.now()]);
      if (!r.rows.length || u.funciono === true) continue;
      const v = (await todas(`${SELECT} WHERE v.id = $1 ${AGRUPAR}`, [u.vacuna]))[0];
      if (v.estado === 'activa' && v.fallo >= FALLOS_PARA_RETIRAR && v.fallo > v.funciono) {
        await db.query("UPDATE vacunas SET estado = 'retirada', actualizado = $1 WHERE id = $2", [Date.now(), v.id]);
        retiradas++;
      }
    }
    if (retiradas) alCambiar();
  }

  const listar = () => todas(`${SELECT} ${AGRUPAR} ORDER BY v.actualizado DESC`);
  // Al celular solo viaja lo aprobado, y nada que identifique el caso de origen.
  const activas = () => todas(`SELECT v.id, v.categoria, v.titulo, v.pasos FROM vacunas v LEFT JOIN vacuna_usos u ON u.vacuna_id = v.id
    WHERE v.estado = 'activa' GROUP BY v.id ORDER BY COUNT(u.caso) FILTER (WHERE u.funciono) DESC, v.actualizado DESC`);

  return { proponer, editar, usos, listar, activas };
}
