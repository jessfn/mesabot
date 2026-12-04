import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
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
  assert.equal((await pedir(`/tickets/${id}`, tecnico)).status, 404, 'el técnico solo ve visitas');
  assert.equal((await accion(agente, 'tomar')).status, 200);
  assert.equal((await accion(agente, 'tomar')).status, 409);
  assert.equal((await accion(agente, 'programar_visita', {})).status, 400);
  assert.equal((await accion(agente, 'programar_visita', { visita: '2030-01-01T10:00' })).status, 200);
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
