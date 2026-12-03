import { Router } from 'express';
import { validarArbol } from '@mesabot/shared';
import { HttpError } from './errores.js';

export function crearRutas({ db, auth, tickets, avisarBot }) {
  const r = Router();
  const sesion = auth.requerir();
  const usuario = auth.requerir('usuario');
  const staff = auth.requerir('agente', 'tecnico', 'admin');

  r.get('/salud', (_req, res) => res.json({ ok: true }));

  r.post('/auth/entrar', (req, res) => res.json(auth.entrar(req.body?.correo, req.body?.clave)));
  r.post('/auth/salir', sesion, (req, res) => { auth.salir(req.token); res.json({ ok: true }); });

  // App móvil
  r.get('/mi/estado', usuario, (req, res) => res.json(tickets.deUsuario(req.usuario.id)));
  r.post('/mi/sync', usuario, (req, res) => {
    tickets.sincronizar(req.usuario, req.body || {});
    res.json(tickets.deUsuario(req.usuario.id));
  });
  r.post('/tickets/:id/calificar', usuario, (req, res) => {
    tickets.calificar(req.usuario, req.params.id, req.body?.estrellas);
    res.json({ ok: true });
  });

  // Compartidas y panel
  r.post('/tickets/:id/accion', sesion, (req, res) => {
    tickets.accion(req.usuario, req.params.id, req.body?.accion, req.body);
    res.json({ ok: true });
  });
  r.get('/tickets', staff, (req, res) => res.json(tickets.listar(req.usuario)));
  r.get('/tickets/:id', staff, (req, res) => res.json(tickets.detalle(req.usuario, req.params.id)));
  r.post('/tickets/:id/mensajes', staff, (req, res) => {
    tickets.responder(req.usuario, req.params.id, req.body?.texto);
    res.json({ ok: true });
  });

  // Chatbot
  const botActual = () => {
    const v = db.prepare('SELECT * FROM bot_versiones ORDER BY version DESC LIMIT 1').get();
    return { version: v.version, arbol: JSON.parse(v.arbol) };
  };
  r.get('/bot', sesion, (_req, res) => res.json(botActual()));
  r.post('/bot', auth.requerir('admin'), (req, res) => {
    const errores = validarArbol(req.body?.arbol);
    if (errores.length) throw new HttpError(400, errores.slice(0, 5).join(' '));
    db.prepare('INSERT INTO bot_versiones VALUES (?, ?, ?)')
      .run(botActual().version + 1, JSON.stringify(req.body.arbol), Date.now());
    avisarBot();
    res.json(botActual());
  });

  return r;
}
