import { EN_ATENCION, MAX_CASOS, NIVEL_DE } from '@mesabot/shared';

const ACTIVOS = EN_ATENCION.map((e) => `'${e}'`).join(', ');

// Reparte los casos en cola entre quienes están en el panel, disponibles y con menos trabajo.
export function crearReparto(db, conectado, alCambiar) {
  async function equipo() {
    const r = await db.query(`SELECT u.id, u.nombre, u.rol, u.disponible, u.ultima_asignacion,
        (SELECT COUNT(*) FROM tickets t WHERE t.asignado_id = u.id AND t.estado IN (${ACTIVOS}))::int AS carga
      FROM usuarios u WHERE u.activo AND u.rol IN ('agente','tecnico','subdirector') ORDER BY u.nombre`);
    return r.rows.map(({ ultima_asignacion, ...u }) => ({ ...u, ultima: Number(ultima_asignacion), nivel: NIVEL_DE[u.rol], conectado: conectado(u.id) }));
  }
  const libre = (u) => !!u && u.disponible && u.conectado;

  async function pasada() {
    const gente = await equipo();
    const porId = new Map(gente.map((u) => [u.id, u]));
    const cola = (await db.query("SELECT id, nivel, asignado_id, usuario_id FROM tickets WHERE estado = 'en_cola' ORDER BY creado")).rows;
    const cambiados = new Set();
    for (const t of cola) {
      const actual = porId.get(t.asignado_id);
      // Quien ya no está (o cambió de nivel) suelta lo que todavía no había tomado.
      if (t.asignado_id && libre(actual) && actual.nivel === t.nivel) continue;
      if (t.asignado_id && !actual && !(await esExterno(t.asignado_id))) continue;
      const candidatos = gente.filter((u) => u.nivel === t.nivel && libre(u) && u.carga < MAX_CASOS);
      // Si el caso vuelve a un nivel, de preferencia regresa con quien ya lo conocía.
      const previo = (await db.query('SELECT actor_id FROM escalamientos WHERE ticket_id = $1 AND de = $2 ORDER BY id DESC LIMIT 1', [t.id, t.nivel])).rows[0];
      const elegido = candidatos.find((u) => u.id === previo?.actor_id) ?? candidatos.sort((a, b) => a.carga - b.carga || a.ultima - b.ultima)[0];
      if (!elegido && !t.asignado_id) continue;
      await db.query("UPDATE tickets SET asignado_id = $1 WHERE id = $2 AND estado = 'en_cola'", [elegido?.id ?? null, t.id]);
      if (actual) actual.carga -= 1;
      if (elegido) {
        elegido.carga += 1;
        elegido.ultima = Date.now() + cambiados.size;
        await db.query('UPDATE usuarios SET ultima_asignacion = $1 WHERE id = $2', [elegido.ultima, elegido.id]);
      }
      cambiados.add(t.usuario_id);
    }
    for (const uid of cambiados) alCambiar(uid);
  }
  // Un administrador que tomó un caso no se le quita; a una cuenta suspendida sí.
  const esExterno = async (id) => (await db.query("SELECT 1 FROM usuarios WHERE id = $1 AND rol = 'admin' AND activo", [id])).rows.length === 0;

  let turno = Promise.resolve(); // de una pasada a la vez, para no asignar dos veces
  const repartir = () => (turno = turno.then(pasada).catch((e) => console.error('Reparto:', e.message)));

  return { equipo, repartir, libre };
}
