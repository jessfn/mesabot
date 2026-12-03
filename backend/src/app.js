import { createServer } from 'node:http';
import express from 'express';
import { Server } from 'socket.io';
import { abrirDb } from './db.js';
import { crearAuth } from './auth.js';
import { crearRutas } from './routes.js';
import { crearServicioTickets } from './services/tickets.js';

export function crearApp(rutaDb) {
  const db = abrirDb(rutaDb);
  const auth = crearAuth(db);
  const app = express();
  const http = createServer(app);
  const io = new Server(http);

  io.use((socket, next) => {
    const u = auth.usuarioDeToken(socket.handshake.auth?.token);
    if (!u) return next(new Error('sin sesión'));
    socket.join(u.rol === 'usuario' ? `u:${u.id}` : 'staff');
    next();
  });

  // Solo se avisa que algo cambió; cada cliente vuelve a pedir lo que puede ver.
  const avisar = (usuarioId) => io.to([`u:${usuarioId}`, 'staff']).emit('cambio');
  const avisarBot = () => io.emit('bot');
  const tickets = crearServicioTickets(db, avisar);

  app.use(express.json({ limit: '1mb' }));
  app.use('/api', crearRutas({ db, auth, tickets, avisarBot }));
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Error del servidor.' : err.message });
  });

  return { http, io, db };
}
