import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { Server } from 'socket.io';
import { abrirDb } from './db.js';
import { crearAuth } from './auth.js';
import { crearRutas } from './routes.js';
import { crearServicioTickets } from './services/tickets.js';
import { crearAlmacen } from './services/archivos.js';
import { crearServicioAdmin } from './services/admin.js';
import { crearServicioPush } from './services/push.js';

export async function crearApp(rutaDb, { origen = process.env.CORS_ORIGIN, carpeta, enviarPush } = {}) {
  const db = await abrirDb(rutaDb);
  const auth = crearAuth(db);
  const app = express();
  const http = createServer(app);
  const io = new Server(http, origen ? { cors: { origin: origen } } : {});

  io.use(async (socket, next) => {
    const u = await auth.usuarioDeToken(socket.handshake.auth?.token).catch(() => null);
    if (!u) return next(new Error('sin sesión'));
    socket.data.usuario = u;
    socket.join([u.rol === 'usuario' ? `u:${u.id}` : 'staff', `id:${u.id}`]);
    next();
  });

  // Solo se avisa que algo cambió; cada cliente vuelve a pedir lo que puede ver.
  const avisar = (usuarioId) => io.to([`u:${usuarioId}`, 'staff']).emit('cambio');
  const avisarBot = () => io.emit('bot');
  const push = crearServicioPush(db, { asunto: origen?.startsWith('https://') ? origen : 'https://mesadeservicio.geodatos.com.mx', enviar: enviarPush });
  // Se envía sin esperar: un servicio de avisos lento no debe frenar la atención.
  const notificar = (usuarioId, aviso) => push.notificar(usuarioId, aviso).catch((e) => console.error('Avisos:', e.message));
  const tickets = crearServicioTickets(db, avisar, notificar);
  const admin = crearServicioAdmin(db, (id) => io.in(`id:${id}`).disconnectSockets(true));
  const almacen = crearAlmacen(carpeta || process.env.ARCHIVOS || mkdtempSync(join(tmpdir(), 'mesabot-')));

  io.on('connection', (socket) => {
    const u = socket.data.usuario;
    let ultimo = 0;
    socket.on('escribiendo', async (ticketId) => {
      if (typeof ticketId !== 'string' || Date.now() - ultimo < 1000) return;
      ultimo = Date.now();
      const duenio = await tickets.destino(u, ticketId).catch(() => null);
      if (duenio) io.to(u.rol === 'usuario' ? 'staff' : `u:${duenio}`).emit('escribiendo', { ticketId, nombre: u.nombre });
    });
  });

  setInterval(() => tickets.cerrarVencidos().catch((e) => console.error(e)), 10 * 60_000).unref();

  // La app y el panel viven en otro subdominio: solo ese origen puede llamar a la API.
  app.use((req, res, next) => {
    if (origen && req.get('origin') === origen) {
      res.set({ 'Access-Control-Allow-Origin': origen, 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST', Vary: 'Origin' });
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', crearRutas({ db, auth, tickets, admin, almacen, avisarBot, push }));
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    const mensaje = err.type === 'entity.too.large' ? 'El archivo supera 8 MB.' : status >= 500 ? 'Error del servidor.' : err.message;
    res.status(status).json({ error: mensaje });
  });

  return { http, io, db };
}
