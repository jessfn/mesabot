import { Router, raw } from 'express';
import { validarArbol } from '@mesabot/shared';
import { HttpError } from './errores.js';
import { MAXIMO, revisarArchivo } from './services/archivos.js';
import { LOGOS, generarPdf } from './services/pdf.js';

export function crearRutas({ db, auth, tickets, admin, almacen, avisarBot, push, reparto, avisarEquipo, vacunas }) {
  const r = Router();
  const sesion = auth.requerir();
  const usuario = auth.requerir('usuario');
  const staff = auth.requerir('agente', 'tecnico', 'subdirector', 'admin');

  r.get('/salud', (_req, res) => res.json({ ok: true }));

  r.post('/auth/entrar', async (req, res) => res.json(await auth.entrar(req.body?.correo, req.body?.clave)));
  r.post('/auth/clave', auth.sesionTemporal(), async (req, res) => { await auth.cambiarClave(req.usuario, req.token, req.body?.nueva); res.json({ ok: true }); });
  r.post('/auth/salir', auth.sesionTemporal(), async (req, res) => { await auth.salir(req.token); res.json({ ok: true }); });

  // App móvil
  const miEstado = async (req, res) => { await tickets.recibirUsuario(req.usuario.id); res.json(await tickets.deUsuario(req.usuario.id)); };
  r.get('/mi/estado', usuario, miEstado);
  r.post('/mi/sync', usuario, async (req, res) => {
    await tickets.sincronizar(req.usuario, req.body || {});
    await miEstado(req, res);
  });
  r.post('/tickets/:id/calificar', usuario, async (req, res) => {
    await tickets.calificar(req.usuario, req.params.id, req.body?.estrellas);
    res.json({ ok: true });
  });

  // Notificaciones con la app cerrada
  r.get('/push/clave', usuario, async (_req, res) => res.json({ clave: await push.publica() }));
  r.post('/push/alta', usuario, async (req, res) => { await push.alta(req.usuario.id, req.token, req.body); res.json({ ok: true }); });
  r.post('/push/baja', usuario, async (req, res) => { await push.baja(req.usuario.id, req.body?.endpoint); res.json({ ok: true }); });

  // Compartidas y panel
  r.post('/tickets/:id/leido', sesion, async (req, res) => { await tickets.leer(req.usuario, req.params.id, req.body?.ids); res.json({ ok: true }); });
  r.post('/tickets/:id/accion', sesion, async (req, res) => {
    await tickets.accion(req.usuario, req.params.id, req.body?.accion, req.body);
    res.json({ ok: true });
  });
  r.get('/tickets', staff, async (req, res) => { await tickets.recibirMesa(req.usuario); res.json(await tickets.listar(req.usuario)); });
  r.get('/tickets/:id', staff, async (req, res) => res.json(await tickets.detalle(req.usuario, req.params.id)));
  r.post('/tickets/:id/mensajes', staff, async (req, res) => {
    await tickets.responder(req.usuario, req.params.id, req.body?.texto);
    res.json({ ok: true });
  });

  // Equipo y reparto
  r.get('/equipo', staff, async (_req, res) => res.json((await reparto.equipo()).map(({ ultima, ...u }) => u)));
  r.post('/equipo/disponible', staff, async (req, res) => {
    await db.query('UPDATE usuarios SET disponible = $1 WHERE id = $2', [req.body?.disponible === true, req.usuario.id]);
    await reparto.repartir();
    avisarEquipo();
    res.json({ ok: true });
  });
  r.post('/tickets/:id/asignar', staff, async (req, res) => {
    await tickets.asignar(req.usuario, req.params.id, Number(req.body?.a) || 0);
    res.json({ ok: true });
  });

  // Adjuntos
  const binario = raw({ type: () => true, limit: MAXIMO });
  r.post('/tickets/:id/archivos', sesion, binario, async (req, res) => {
    const { nombre, tipo } = revisarArchivo(req.query.nombre, req.body);
    await tickets.adjuntar(req.usuario, req.params.id, { id: req.query.id, mensajeId: req.query.mensaje, nombre, tipo, datos: req.body }, almacen);
    res.json({ ok: true });
  });
  const entregar = (res, datos, tipo, nombre) => res
    .set({ 'Content-Type': tipo, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}` })
    .send(datos);
  r.get('/archivos/:id', sesion, async (req, res) => {
    const a = await tickets.archivo(req.usuario, req.params.id);
    const datos = await almacen.leer(a.id);
    if (!datos) throw new HttpError(404, 'Archivo no encontrado.');
    entregar(res, datos, a.tipo, a.nombre);
  });

  // Reporte PDF
  const leerLogos = async () => Object.fromEntries(await Promise.all(Object.keys(LOGOS).map(async (k) => [k, await almacen.leer(`logo-${k}`)])));
  r.get('/tickets/:id/pdf', sesion, async (req, res) => {
    const exp = await tickets.detalle(req.usuario, req.params.id);
    if (exp.ticket.estado !== 'finalizado') throw new HttpError(409, 'El reporte está disponible cuando el ticket finaliza.');
    const imagenes = [];
    for (const a of exp.archivos.filter((x) => ['image/png', 'image/jpeg'].includes(x.tipo)).slice(0, 6)) {
      const datos = await almacen.leer(a.id);
      if (datos) imagenes.push({ nombre: a.nombre, datos });
    }
    entregar(res, await generarPdf(exp, { logos: await leerLogos(), imagenes }), 'application/pdf', `${exp.ticket.folio}.pdf`);
  });

  // Administración
  const soloAdmin = auth.requerir('admin');
  r.get('/usuarios', soloAdmin, async (_req, res) => res.json(await admin.listar()));
  r.post('/usuarios', soloAdmin, async (req, res) => { if (req.body?.rol === 'usuario') throw new HttpError(400, 'Las cuentas de la aplicación se crean en su propia lista.'); await admin.crear(req.usuario, req.body || {}); res.json({ ok: true }); });
  r.post('/usuarios/:id', soloAdmin, async (req, res) => { await admin.editar(req.usuario, Number(req.params.id) || 0, req.body || {}); res.json({ ok: true }); });
  r.get('/bitacora', soloAdmin, async (_req, res) => res.json(await admin.bitacora(false)));
  r.get('/usuarios-app', soloAdmin, async (_req, res) => res.json(await admin.listarApp()));
  r.get('/usuarios-app/bitacora', soloAdmin, async (_req, res) => res.json(await admin.bitacora(true)));
  r.post('/usuarios-app', soloAdmin, async (req, res) => { await admin.crear(req.usuario, { ...req.body, rol: 'usuario' }); res.json({ ok: true }); });
  r.post('/usuarios-app/:id', soloAdmin, async (req, res) => { await admin.editar(req.usuario, Number(req.params.id) || 0, req.body || {}, true); res.json({ ok: true }); });
  r.get('/logos', soloAdmin, async (_req, res) => {
    const l = await leerLogos();
    res.json(Object.entries(LOGOS).map(([clave, nombre]) => ({ clave, nombre, imagen: l[clave] ? l[clave].toString('base64') : null })));
  });
  r.post('/logos/:clave', soloAdmin, binario, async (req, res) => {
    if (!Object.hasOwn(LOGOS, req.params.clave)) throw new HttpError(404, 'Logotipo desconocido.');
    const { tipo } = revisarArchivo(req.query.nombre, req.body);
    if (!['image/png', 'image/jpeg'].includes(tipo)) throw new HttpError(400, 'El logotipo debe ser PNG o JPG.');
    await almacen.guardar(`logo-${req.params.clave}`, req.body);
    res.json({ ok: true });
  });

  // Vacunas
  r.get('/vacunas/activas', sesion, async (_req, res) => res.json(await vacunas.activas()));
  r.post('/vacunas/usos', usuario, async (req, res) => { await vacunas.usos(req.usuario, req.body?.usos); res.json({ ok: true }); });
  r.get('/vacunas', staff, async (_req, res) => res.json(await vacunas.listar()));
  r.post('/tickets/:id/vacuna', staff, async (req, res) => { await vacunas.proponer(req.usuario, req.params.id, req.body || {}); res.json({ ok: true }); });
  r.post('/vacunas/:id', auth.requerir('subdirector', 'admin'), async (req, res) => { await vacunas.editar(req.usuario, Number(req.params.id) || 0, req.body || {}); res.json({ ok: true }); });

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
