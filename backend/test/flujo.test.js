import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import { ARBOL_INICIAL, esperandoAgente, validarArbol } from '@mesabot/shared';
import { crearApp } from '../src/app.js';
import { CLAVE_DEMO } from '../src/seed.js';

let srv, base;
const enviados = [];
before(async () => {
  delete process.env.PGDATABASE; // las pruebas siempre usan la base en memoria
  srv = await crearApp(undefined, { enviarPush: async (s, cuerpo) => { enviados.push({ endpoint: s.endpoint, ...JSON.parse(cuerpo) }); } });
  await new Promise((r) => srv.http.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${srv.http.address().port}/api`;
});
after(async () => { await srv.io.close(); await srv.db.cerrar(); });

async function pedir(ruta, token, body) {
  const res = await fetch(base + ruta, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body)
  });
  return { status: res.status, data: await res.json() };
}
const entrar = async (rol) => (await pedir('/auth/entrar', null, { correo: `${rol}@demo.local`, clave: CLAVE_DEMO })).data.token;

test('el árbol inicial es válido', () => assert.deepEqual(validarArbol(ARBOL_INICIAL), []));

test('flujo completo: sincronizar, atender, visitar, confirmar y calificar', async () => {
  const [usuario, agente, tecnico] = await Promise.all(['usuario', 'agente', 'tecnico'].map(entrar));
  const id = randomUUID();
  const envio = {
    tickets: [{ id, categoria: 'Computadora', prioridad: 'alta', estado: 'en_cola', creado: Date.now() }],
    mensajes: [{ id: randomUUID(), ticket_id: id, autor: 'usuario', texto: 'No enciende' }]
  };
  await pedir('/mi/sync', usuario, envio);
  const { data } = await pedir('/mi/sync', usuario, envio);
  assert.equal(data.tickets.length, 1, 'reenviar no duplica');
  assert.equal(data.mensajes.length, 1);
  assert.equal(data.tickets[0].folio, 'MS-0001');

  const accion = (token, a, extra) => pedir(`/tickets/${id}/accion`, token, { accion: a, ...extra });
  assert.equal((await accion(usuario, 'tomar')).status, 403, 'el usuario no puede tomar tickets');
  assert.equal((await pedir(`/tickets/${id}`, tecnico)).status, 404, 'el técnico solo ve lo escalado a su nivel');
  assert.equal((await accion(agente, 'tomar')).status, 200);
  assert.equal((await accion(agente, 'tomar')).status, 409);
  assert.equal((await accion(agente, 'escalar', { motivo: 'Requiere revisar el equipo', intentado: 'Reinicio y cambio de cable' })).status, 200);
  assert.equal((await accion(tecnico, 'tomar')).status, 200);
  assert.equal((await accion(tecnico, 'programar_visita', {})).status, 400);
  assert.equal((await accion(tecnico, 'programar_visita', { visita: '2030-01-01T10:00' })).status, 200);
  assert.equal((await accion(tecnico, 'iniciar_reparacion')).status, 200);
  assert.equal((await accion(tecnico, 'resolver')).status, 400, 'exige describir el trabajo');
  const subir = (nombre, datos) => fetch(`${base}/tickets/${id}/archivos?id=${randomUUID()}&mensaje=${randomUUID()}&nombre=${nombre}`,
    { method: 'POST', headers: { authorization: `Bearer ${usuario}`, 'content-type': 'application/octet-stream' }, body: datos });
  assert.equal((await subir('virus.exe', 'x')).status, 400);
  assert.equal((await subir('foto.png', 'no soy png')).status, 400);
  assert.equal((await subir('notas.txt', 'evidencia')).status, 200);
  assert.equal((await accion(tecnico, 'resolver', { solucion: 'Se reemplazó la fuente de poder del equipo.', diagnostico: 'Fuente dañada' })).status, 200);
  const pdf = () => fetch(`${base}/tickets/${id}/pdf`, { headers: { authorization: `Bearer ${usuario}` } });
  assert.equal((await pdf()).status, 409);
  assert.equal((await accion(usuario, 'confirmar')).status, 200);
  assert.equal((await pedir(`/tickets/${id}/calificar`, usuario, { estrellas: 5 })).status, 200);
  const final = (await pedir(`/tickets/${id}`, agente)).data;
  assert.equal(final.ticket.estado, 'finalizado');
  assert.equal(final.ticket.calificacion, 5);
  assert.ok(final.ticket.cerrado);
  assert.equal(final.archivos.length, 1);
  const doc = await pdf();
  assert.equal(doc.status, 200);
  const bytes = Buffer.from(await doc.arrayBuffer());
  assert.equal(bytes.subarray(0, 4).toString(), '%PDF');
  if (process.env.GUARDAR_PDF) (await import('node:fs')).writeFileSync(process.env.GUARDAR_PDF, bytes);
});

test('permisos y validaciones', async () => {
  assert.equal((await pedir('/tickets')).status, 401);
  const usuario = await entrar('usuario');
  assert.equal((await pedir('/tickets', usuario)).status, 403);
  assert.equal((await pedir('/usuarios', usuario)).status, 403);
  assert.equal((await pedir('/mi/sync', usuario, { tickets: [{ id: randomUUID(), estado: 'en_revision' }] })).status, 400);
  const admin = await entrar('admin');
  assert.equal((await pedir('/bot', admin, { arbol: { inicio: 'x', nodos: {} } })).status, 400);
  assert.equal((await pedir('/bot', admin, { arbol: ARBOL_INICIAL })).data.version, 2);
});

test('notificaciones: llegan al dueño del ticket y se apagan al cerrar sesión', async () => {
  const [usuario, agente] = await Promise.all(['usuario', 'agente'].map(entrar));
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/prueba', keys: { p256dh: 'B'.repeat(80), auth: 'a'.repeat(22) } };
  assert.ok((await pedir('/push/clave', usuario)).data.clave.length > 60);
  assert.equal((await pedir('/push/alta', usuario, { ...sub, endpoint: 'https://127.0.0.1/x' })).status, 400, 'solo servicios de avisos conocidos');
  assert.equal((await pedir('/push/alta', agente, sub)).status, 403);
  assert.equal((await pedir('/push/alta', usuario, sub)).status, 200);

  const id = randomUUID();
  await pedir('/mi/sync', usuario, { tickets: [{ id, categoria: 'Correo', estado: 'en_cola', creado: Date.now() }], mensajes: [] });
  const llegar = () => new Promise((r) => setTimeout(r, 150));
  await pedir(`/tickets/${id}/accion`, agente, { accion: 'tomar' });
  await pedir(`/tickets/${id}/mensajes`, agente, { texto: 'Hola, ya lo reviso' });
  await llegar();
  assert.equal(enviados.length, 2);
  assert.ok(enviados.some((e) => e.cuerpo === 'Hola, ya lo reviso' && e.ticketId === id));

  await pedir('/auth/salir', usuario, {});
  await pedir(`/tickets/${id}/mensajes`, agente, { texto: '¿Sigues ahí?' });
  await llegar();
  assert.equal(enviados.length, 2, 'sin sesión no se envía');
});

test('espera de agente: dura hasta que una persona contesta o el ticket avanza', () => {
  const t = { id: 'a', estado: 'en_cola' };
  assert.ok(esperandoAgente(t, [{ ticket_id: 'a', autor: 'bot' }, { ticket_id: 'b', autor: 'agente' }]));
  assert.ok(esperandoAgente({ ...t, estado: 'en_revision' }, []), 'tomado pero sin respuesta');
  assert.ok(!esperandoAgente({ ...t, estado: 'en_revision' }, [{ ticket_id: 'a', autor: 'agente' }]));
  for (const estado of ['diagnostico', 'esperando_usuario', 'visita_programada', 'por_confirmar', 'finalizado']) {
    assert.ok(!esperandoAgente({ ...t, estado }, []), estado);
  }
});

test('lectura: cada lado marca solo lo que escribió el otro', async () => {
  const [usuario, agente] = await Promise.all(['usuario', 'agente'].map(entrar));
  const id = randomUUID(), mio = randomUUID();
  await pedir('/mi/sync', usuario, { tickets: [{ id, categoria: 'Correo', estado: 'en_cola', creado: Date.now() }], mensajes: [{ id: mio, ticket_id: id, autor: 'usuario', texto: 'Ayuda' }] });
  await pedir(`/tickets/${id}/mensajes`, agente, { texto: 'Hola' });
  const ver = async () => (await pedir(`/tickets/${id}`, agente)).data.mensajes;
  const suyo = (await ver()).find((m) => m.autor === 'agente').id;
  const marcar = (token, ids) => pedir(`/tickets/${id}/leido`, token, { ids });

  await marcar(usuario, [mio]);
  await marcar(agente, [suyo]);
  assert.ok((await ver()).every((m) => !m.leido), 'nadie marca sus propios mensajes');
  assert.equal((await marcar(usuario, [])).status, 400);
  await marcar(usuario, [suyo]);
  await marcar(agente, [mio]);
  assert.ok((await ver()).filter((m) => ['usuario', 'agente'].includes(m.autor)).every((m) => m.leido > 0));
});

test('palomitas: entregado cuando el otro lado descarga, leído cuando lo abre', async () => {
  const [usuario, agente] = await Promise.all(['usuario', 'agente'].map(entrar));
  const id = randomUUID(), mio = randomUUID();
  const r = await pedir('/mi/sync', usuario, { tickets: [{ id, categoria: 'Correo', estado: 'en_cola', creado: Date.now() }], mensajes: [{ id: mio, ticket_id: id, autor: 'usuario', texto: 'Ayuda' }] });
  const de = (data, i) => data.mensajes.find((m) => m.id === i);
  assert.ok(!de(r.data, mio).entregado, 'la mesa aún no lo descarga');
  await pedir('/tickets', agente);
  const visto = (await pedir('/mi/estado', usuario)).data;
  assert.ok(de(visto, mio).entregado && !de(visto, mio).leido);

  await pedir(`/tickets/${id}/mensajes`, agente, { texto: 'Hola' });
  const detalle = async () => (await pedir(`/tickets/${id}`, agente)).data.mensajes.find((m) => m.autor === 'agente');
  assert.ok(!(await detalle()).entregado);
  await pedir('/mi/estado', usuario);
  const d = await detalle();
  assert.ok(d.entregado && !d.leido);
  await pedir(`/tickets/${id}/leido`, usuario, { ids: [d.id] });
  assert.ok((await detalle()).leido);
});

test('niveles: escalar, devolver, decidir y quién puede responder', async () => {
  const [usuario, agente, tecnico, jefe] = await Promise.all(['usuario', 'agente', 'tecnico', 'subdirector'].map(entrar));
  const id = randomUUID();
  await pedir('/mi/sync', usuario, { tickets: [{ id, categoria: 'Computadora', estado: 'en_cola', creado: Date.now() }], mensajes: [] });
  const accion = async (token, a, extra) => (await pedir(`/tickets/${id}/accion`, token, { accion: a, ...extra })).status;
  const decir = async (token) => (await pedir(`/tickets/${id}/mensajes`, token, { texto: 'Hola' })).status;
  const ver = async (token) => (await pedir(`/tickets/${id}`, token)).data;
  const porque = { motivo: 'No se resolvió por mensaje', intentado: 'Reinicio y limpieza' };

  assert.equal((await ver(jefe)).ticket, undefined, 'aún no llega a subdirección');
  assert.equal(await decir(agente), 200);
  assert.equal((await ver(agente)).ticket.estado, 'en_revision', 'contestar toma el caso');
  assert.equal(await accion(agente, 'escalar', { motivo: 'corto' }), 400);
  assert.equal(await accion(agente, 'escalar', porque), 200);
  let t = (await ver(agente)).ticket;
  assert.deepEqual([t.nivel, t.estado, t.asignado], [2, 'en_cola', null]);
  assert.equal(await decir(agente), 403, 'el nivel anterior solo consulta');
  assert.equal(await accion(agente, 'tomar'), 403);
  assert.equal(await accion(usuario, 'cancelar'), 409, 'un caso escalado ya no se cancela');

  assert.equal(await accion(tecnico, 'escalar', porque), 200);
  assert.equal(await accion(jefe, 'escalar', porque), 409, 'no hay nivel 4');
  assert.equal(await accion(jefe, 'tomar'), 200);
  assert.equal(await decir(jefe), 200);
  assert.equal(await accion(jefe, 'decidir', { decision: 'Se autoriza el cambio de equipo.' }), 200);
  assert.equal(await accion(jefe, 'devolver', { motivo: 'Instalar el equipo nuevo' }), 200);
  assert.equal(await decir(jefe), 403);
  assert.equal(await accion(tecnico, 'tomar'), 200);
  assert.equal(await accion(tecnico, 'resolver', { solucion: 'Se instaló el equipo nuevo.' }), 200);
  assert.equal(await accion(usuario, 'confirmar'), 200);

  const d = await ver(jefe);
  assert.deepEqual(d.escalamientos.map((e) => [e.de, e.a]), [[1, 2], [2, 3], [3, 2]]);
  assert.ok(d.ticket.decision);
  const mios = (await pedir('/mi/estado', usuario)).data;
  assert.ok(mios.mensajes.some((m) => m.texto.includes('pasó a Soporte técnico')));
  assert.ok(!JSON.stringify(mios).includes('Reinicio y limpieza'), 'las notas internas no llegan a la app');
  const pdf = await fetch(`${base}/tickets/${id}/pdf`, { headers: { authorization: `Bearer ${jefe}` } });
  assert.equal(pdf.status, 200);
});

test('reparto: al menos cargado, con tope, y se mueve si alguien se ausenta', async () => {
  const admin = await entrar('admin');
  const clave = 'clave-larga-1';
  const crear = (n) => pedir('/usuarios', admin, { nombre: `${n} Prueba`, correo: `${n}@demo.local`, rol: 'tecnico', clave, telefono: '5512345678', cargo: 'Técnico', area: 'Soporte' });
  await crear('ana'); await crear('beto');
  await srv.db.query('UPDATE usuarios SET cambiar_clave = FALSE');
  // Se vacía la cola que dejaron las demás pruebas.
  await srv.db.query("UPDATE tickets SET estado = 'cancelado'");
  const sesionDe = async (c, k) => (await pedir('/auth/entrar', null, { correo: `${c}@demo.local`, clave: k })).data.token;
  const [ana, beto, agente, usuario] = [await sesionDe('ana', clave), await sesionDe('beto', clave), await entrar('agente'), await entrar('usuario')];
  const abrir = (token) => new Promise((r, no) => { const s = io(base.replace('/api', ''), { auth: { token }, transports: ['websocket'] }); s.on('connect', () => r(s)); s.on('connect_error', no); });
  const sockets = [await abrir(ana), await abrir(beto)];
  const equipo = async () => (await pedir('/equipo', agente)).data;
  const de = async (n) => (await equipo()).find((u) => u.nombre === `${n} Prueba`);
  const porque = { motivo: 'Requiere visita al sitio', intentado: 'Se reinició el equipo' };
  const nuevo = async (extra) => {
    const id = randomUUID();
    await pedir('/mi/sync', usuario, { tickets: [{ id, categoria: 'Red', estado: 'en_cola', creado: Date.now() }], mensajes: [] });
    const r = await pedir(`/tickets/${id}/accion`, agente, { accion: 'escalar', ...porque, ...extra });
    return { id, status: r.status };
  };
  for (let i = 0; i < 4; i++) await nuevo();
  assert.deepEqual([(await de('ana')).carga, (await de('beto')).carga], [2, 2], 'parejo');
  for (let i = 0; i < 7; i++) await nuevo();
  assert.deepEqual([(await de('ana')).carga, (await de('beto')).carga], [5, 5], 'tope de 5');
  const lista = (await pedir('/tickets', agente)).data;
  assert.equal(lista.filter((t) => t.nivel === 2 && t.estado === 'en_cola' && !t.asignado_id).length, 1, 'el sobrante espera');

  await pedir('/equipo/disponible', ana, { disponible: false });
  assert.equal((await de('ana')).carga, 0, 'suelta lo que no había tomado');
  const idAna = (await de('ana')).id;
  assert.equal((await nuevo({ a: idAna })).status, 409, 'no se asigna a un ausente');
  await pedir('/equipo/disponible', ana, { disponible: true });
  assert.equal((await de('ana')).carga, 5);

  const suyo = (await pedir('/tickets', agente)).data.find((t) => t.asignado === 'beto Prueba' && t.estado === 'en_cola');
  assert.equal((await pedir(`/tickets/${suyo.id}/asignar`, agente, { a: idAna })).status, 403, 'otro nivel no reasigna');
  assert.equal((await pedir(`/tickets/${suyo.id}/asignar`, beto, { a: idAna })).status, 200);
  sockets.forEach((s) => s.close());
});

test('cerrar desde la app: finalizada si ya la atendían, cancelada si no', async () => {
  const [usuario, agente] = await Promise.all(['usuario', 'agente'].map(entrar));
  const crear = async () => {
    const id = randomUUID();
    await pedir('/mi/sync', usuario, { tickets: [{ id, categoria: 'Correo', estado: 'en_cola', creado: Date.now() }], mensajes: [] });
    return id;
  };
  const cerrar = async (id, token = usuario) => (await pedir(`/tickets/${id}/accion`, token, { accion: 'cerrar' })).status;
  const ver = async (id) => (await pedir(`/tickets/${id}`, agente)).data.ticket;

  const sinAtender = await crear();
  assert.equal(await cerrar(sinAtender, agente), 403, 'solo la persona dueña');
  assert.equal(await cerrar(sinAtender), 200);
  assert.equal((await ver(sinAtender)).estado, 'cancelado');
  assert.equal(await cerrar(sinAtender), 409);

  const atendido = await crear();
  await pedir(`/tickets/${atendido}/mensajes`, agente, { texto: 'Hola' });
  assert.equal(await cerrar(atendido), 200);
  const t = await ver(atendido);
  assert.equal(t.estado, 'finalizado');
  assert.ok(t.cerrado && t.solucion);
});

test('vacunas: proponer, aprobar, usar y retirar sola', async () => {
  const [usuario, agente, subdirector] = await Promise.all(['usuario', 'agente', 'subdirector'].map(entrar));
  const id = randomUUID();
  await pedir('/mi/sync', usuario, { tickets: [{ id, categoria: 'Impresora', estado: 'en_cola', creado: Date.now() }], mensajes: [] });
  const datos = { titulo: 'La impresora no imprime', pasos: '1. Apagar. 2. Encender de nuevo.' };
  assert.equal((await pedir(`/tickets/${id}/vacuna`, agente, datos)).status, 409, 'aún no está resuelto');
  await pedir(`/tickets/${id}/accion`, agente, { accion: 'tomar' });
  await pedir(`/tickets/${id}/accion`, agente, { accion: 'resolver', solucion: 'Se reinició la impresora.' });
  assert.equal((await pedir(`/tickets/${id}/vacuna`, usuario, datos)).status, 403);
  assert.equal((await pedir(`/tickets/${id}/vacuna`, agente, datos)).status, 200);
  assert.equal((await pedir(`/tickets/${id}/vacuna`, agente, datos)).status, 409, 'una por caso');
  const activas = async () => (await pedir('/vacunas/activas', usuario)).data;
  assert.equal((await activas()).length, 0, 'sin aprobar no se publica');
  const [v] = (await pedir('/vacunas', agente)).data;
  assert.equal((await pedir(`/vacunas/${v.id}`, agente, { estado: 'activa' })).status, 403);
  assert.equal((await pedir(`/vacunas/${v.id}`, subdirector, { estado: 'activa' })).status, 200);
  assert.deepEqual(Object.keys((await activas())[0]).sort(), ['categoria', 'id', 'pasos', 'titulo']);

  const usar = (caso, funciono) => pedir('/vacunas/usos', usuario, { usos: [{ vacuna: v.id, caso, funciono }] });
  const bueno = randomUUID();
  await usar(bueno, true);
  await usar(bueno, true);
  assert.equal((await pedir('/vacunas', agente)).data[0].funciono, 1, 'reenviar no cuenta doble');
  for (let i = 0; i < 3; i++) await usar(randomUUID(), false);
  assert.equal((await activas()).length, 0, 'se retira sola');
  await pedir(`/vacunas/${v.id}`, subdirector, { estado: 'activa' });
  assert.equal((await pedir('/vacunas', agente)).data[0].fallo, 0, 'al reactivar empieza de nuevo');
});

test('cuentas: ficha completa, contraseña temporal, bitácora y casos liberados', async () => {
  const [usuario, admin] = await Promise.all(['usuario', 'admin'].map(entrar));
  const d = { nombre: 'Nora Prueba Uno', correo: 'nora@demo.local', rol: 'agente', clave: 'temporal123', telefono: '55 1234 5678', cargo: 'Analista', area: 'Sistemas' };
  assert.equal((await pedir('/usuarios', admin, { ...d, telefono: '123' })).status, 400);
  assert.equal((await pedir('/usuarios', admin, { ...d, nombre: 'Nora' })).status, 400);
  assert.equal((await pedir('/usuarios', admin, d)).status, 200);
  const s = (await pedir('/auth/entrar', null, { correo: d.correo, clave: d.clave })).data;
  assert.equal(s.usuario.cambiar_clave, true);
  assert.equal((await pedir('/tickets', s.token)).status, 403, 'no entra sin cambiarla');
  assert.equal((await pedir('/auth/clave', s.token, { nueva: d.clave })).status, 400);
  assert.equal((await pedir('/auth/clave', s.token, { nueva: 'propia-segura-9' })).status, 200);
  assert.equal((await pedir('/tickets', s.token)).status, 200);

  const id = randomUUID();
  await pedir('/mi/sync', usuario, { tickets: [{ id, categoria: 'Correo', estado: 'en_cola', creado: Date.now() }], mensajes: [] });
  await pedir(`/tickets/${id}/accion`, s.token, { accion: 'tomar' });
  const nora = (await pedir('/usuarios', admin)).data.find((u) => u.correo === d.correo);
  assert.equal(nora.casos, 1);
  assert.equal(nora.telefono, '5512345678');
  assert.equal((await pedir(`/usuarios/${nora.id}`, admin, { ...d, clave: '', activo: false })).status, 200);
  const t = (await pedir(`/tickets/${id}`, admin)).data.ticket;
  assert.equal(t.estado, 'en_cola');
  assert.notEqual(t.asignado_id, nora.id);
  const log = (await pedir('/bitacora', admin)).data.map((x) => x.detalle);
  assert.ok(log.includes('Suspendió la cuenta') && log.some((x) => x.startsWith('Creó la cuenta')));
  assert.equal((await pedir('/bitacora', usuario)).status, 403);
});

test('usuarios de la aplicación: lista y tabla aparte del equipo', async () => {
  const admin = await entrar('admin');
  const d = { nombre: 'Paco Prueba', correo: 'paco@demo.local', clave: 'temporal123', telefono: '5512345678', cargo: 'Auxiliar', area: 'Archivo' };
  assert.equal((await pedir('/usuarios', admin, { ...d, rol: 'usuario' })).status, 400);
  assert.equal((await pedir('/usuarios-app', admin, { ...d, rol: 'admin' })).status, 200);
  assert.equal((await pedir('/usuarios-app', admin, d)).status, 409);
  assert.equal((await pedir('/usuarios', admin, { ...d, rol: 'agente' })).status, 409, 'un correo no se repite entre listas');
  const app = (await pedir('/usuarios-app', admin)).data;
  const paco = app.find((u) => u.correo === d.correo);
  assert.ok(app.some((u) => u.correo === 'usuario@demo.local' && u.solicitudes > 0));
  assert.ok(!(await pedir('/usuarios', admin)).data.some((u) => u.rol === 'usuario' || u.correo === d.correo));
  const s = (await pedir('/auth/entrar', null, { correo: d.correo, clave: d.clave })).data;
  assert.equal(s.usuario.rol, 'usuario');
  assert.equal((await pedir('/auth/clave', s.token, { nueva: 'propia-segura-9' })).status, 200);
  assert.equal((await pedir('/usuarios-app', s.token)).status, 403);
  assert.equal((await pedir(`/usuarios/${paco.id}`, admin, { ...d, rol: 'admin' })).status, 404, 'no se vuelve equipo');
  assert.equal((await pedir(`/usuarios-app/${paco.id}`, admin, { ...d, clave: '', activo: false })).status, 200);
  assert.equal((await pedir('/mi/sync', s.token, { tickets: [], mensajes: [] })).status, 401);
  assert.ok((await pedir('/usuarios-app/bitacora', admin)).data.some((x) => x.detalle === 'Suspendió la cuenta'));
  assert.ok(!(await pedir('/bitacora', admin)).data.some((x) => x.usuario === d.nombre));
});

