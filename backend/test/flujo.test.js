import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { ARBOL_INICIAL, validarArbol } from '@mesabot/shared';
import { crearApp } from '../src/app.js';
import { CLAVE_DEMO } from '../src/seed.js';

let srv, base;
before(async () => {
  delete process.env.PGDATABASE; // las pruebas siempre usan la base en memoria
  srv = await crearApp();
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
