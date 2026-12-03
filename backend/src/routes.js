import { Router } from 'express';
import { validarArbol } from '@mesabot/shared';
import { HttpError } from './errores.js';

export function crearRutas({ db, auth, tickets, avisarBot }) {
  const r = Router();
  const sesion = auth.requerir();
  const usuario = auth.requerir('usuario');
  const staff = auth.requerir('agente', 'tecnico', 'admin');

  r.get('/salud', (_req, res) => res.json({ ok: true }));

  r.post('/auth/entrar', async (req, res) => res.json(await auth.entrar(req.body?.correo, req.body?.clave)));
  r.post('/auth/salir', sesion, async (req, res) => { await auth.salir(req.token); res.json({ ok: true }); });

  // App móvil
  r.get('/mi/estado', usuario, async (req, res) => res.json(await tickets.deUsuario(req.usuario.id)));
  r.post('/mi/sync', usuario, async (req, res) => {
    await tickets.sincronizar(req.usuario, req.body || {});
    res.json(await tickets.deUsuario(req.usuario.id));
  });
  r.post('/tickets/:id/calificar', usuario, async (req, res) => {
    await tickets.calificar(req.usuario, req.params.id, req.body?.estrellas);
    res.json({ ok: true });
  });

  // Compartidas y panel
  r.post('/tickets/:id/accion', sesion, async (req, res) => {
    await tickets.accion(req.usuario, req.params.id, req.body?.accion, req.body);
    res.json({ ok: true });
  });
  r.get('/tickets', staff, async (req, res) => res.json(await tickets.listar(req.usuario)));
  r.get('/tickets/:id', staff, async (req, res) => res.json(await tickets.detalle(req.usuario, req.params.id)));
  r.post('/tickets/:id/mensajes', staff, async (req, res) => {
    await tickets.responder(req.usuario, req.params.id, req.body?.texto);
    res.json({ ok: true });
  });

  // Chatbot
  const botActual = async () => {
    const v = (await db.query('SELECT * FROM bot_versiones ORDER BY version DESC LIMIT 1')).rows[0];
    return { version: v.version, arbol: JSON.parse(v.arbol) };
  };
  r.get('/bot', sesion, async (_req, res) => res.json(await botActual()));
  r.post('/bot', auth.requerir('admin'), async (req, res) => {
    const errores = validarArbol(req.body?.arbol);
    if (errores.length) throw new HttpError(400, errores.slice(0, 5).join(' '));
    await db.query('INSERT INTO bot_versiones SELECT MAX(version) + 1, $1, $2 FROM bot_versiones',
      [JSON.stringify(req.body.arbol), Date.now()]);
    avisarBot();
    res.json(await botActual());
  });

  return r;
}
