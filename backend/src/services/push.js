import webpush from 'web-push';
import { HttpError } from '../errores.js';

// Solo se envía a los servicios de avisos de los navegadores, nunca a una dirección cualquiera.
const SERVICIOS = ['fcm.googleapis.com', 'push.apple.com', 'push.services.mozilla.com', 'notify.windows.com'];
const permitido = (endpoint) => {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && SERVICIOS.some((s) => u.hostname === s || u.hostname.endsWith(`.${s}`));
  } catch { return false; }
};
const clave = (v) => typeof v === 'string' && /^[\w+/=-]{10,200}$/.test(v);

export function crearServicioPush(db, { asunto, enviar = (s, cuerpo, op) => webpush.sendNotification(s, cuerpo, op) }) {
  let claves;
  // Las llaves se generan una sola vez y quedan en la base: si cambiaran, habría que volver a suscribir cada celular.
  async function leerClaves() {
    if (claves) return claves;
    await db.query("INSERT INTO config VALUES ('vapid', $1) ON CONFLICT DO NOTHING", [JSON.stringify(webpush.generateVAPIDKeys())]);
    return (claves = JSON.parse((await db.query("SELECT valor FROM config WHERE clave = 'vapid'")).rows[0].valor));
  }
  const publica = async () => (await leerClaves()).publicKey;

  // La suscripción queda ligada a la sesión: al salir, vencer o suspender la cuenta deja de recibir.
  async function alta(usuarioId, token, sub) {
    if (!permitido(sub?.endpoint) || sub.endpoint.length > 1000 || !clave(sub.keys?.p256dh) || !clave(sub.keys?.auth)) {
      throw new HttpError(400, 'Suscripción no válida.');
    }
    await db.query(`INSERT INTO suscripciones VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (endpoint) DO UPDATE SET usuario_id = $2, token = $3, p256dh = $4, auth = $5, creado = $6`,
      [sub.endpoint, usuarioId, token, sub.keys.p256dh, sub.keys.auth, Date.now()]);
  }
  const baja = (usuarioId, endpoint) => db.query('DELETE FROM suscripciones WHERE endpoint = $1 AND usuario_id = $2', [String(endpoint), usuarioId]);

  async function notificar(usuarioId, aviso) {
    const { rows } = await db.query(`SELECT p.* FROM suscripciones p
      JOIN sesiones s ON s.token = p.token AND s.usuario_id = p.usuario_id AND s.expira > $2
      JOIN usuarios_app u ON u.id = p.usuario_id AND u.activo WHERE p.usuario_id = $1`, [usuarioId, Date.now()]);
    if (!rows.length) return;
    const llaves = await leerClaves();
    const opciones = { TTL: 86400, urgency: 'high', timeout: 10_000, vapidDetails: { subject: asunto, ...llaves } };
    await Promise.all(rows.map(async (r) => {
      try {
        await enviar({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, JSON.stringify(aviso), opciones);
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) await db.query('DELETE FROM suscripciones WHERE endpoint = $1', [r.endpoint]);
        else console.error('Aviso no entregado:', e.statusCode || e.message);
      }
    }));
  }

  return { publica, alta, baja, notificar };
}
