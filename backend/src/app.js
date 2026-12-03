import { createServer } from 'node:http';
import express from 'express';
import { Server } from 'socket.io';
import { abrirDb } from './db.js';
import { crearAuth } from './auth.js';
import { crearRutas } from './routes.js';
import { crearServicioTickets } from './services/tickets.js';

export async function crearApp(rutaDb, { origen = process.env.CORS_ORIGIN } = {}) {
  const db = await abrirDb(rutaDb);
  const auth = crearAuth(db);
  const app = express();
  const http = createServer(app);
  const io = new Server(http, origen ? { cors: { origin: origen } } : {});

  io.use(async (socket, next) => {
    const u = await auth.usuarioDeToken(socket.handshake.auth?.token).catch(() => null);
    if (!u) return next(new Error('sin sesión'));
    socket.join(u.rol === 'usuario' ? `u:${u.id}` : 'staff');
    next();
  });

  // Solo se avisa que algo cambió; cada cliente vuelve a pedir lo que puede ver.
  const avisar = (usuarioId) => io.to([`u:${usuarioId}`, 'staff']).emit('cambio');
  const avisarBot = () => io.emit('bot');
  const tickets = crearServicioTickets(db, avisar);

  // La app y el panel viven en otro subdominio: solo ese origen puede llamar a la API.
  app.use((req, res, next) => {
    if (origen && req.get('origin') === origen) {
      res.set({ 'Access-Control-Allow-Origin': origen, 'Access-Control-Allow-Headers': 'authorization, content-type', Vary: 'Origin' });
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', crearRutas({ db, auth, tickets, avisarBot }));
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Error del servidor.' : err.message });
  });

  return { http, io, db };
}
