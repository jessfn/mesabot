import Dexie from 'dexie';

export const db = new Dexie('mesabot');
db.version(1).stores({
  meta: 'clave',
  tickets: 'id, creado',
  mensajes: 'id, ticket_id, creado'
});

export const leerMeta = async (clave) => (await db.meta.get(clave))?.valor;
export const guardarMeta = (clave, valor) => db.meta.put({ clave, valor });

// randomUUID solo existe en contextos seguros (https o localhost).
export const nuevoId = () =>
  crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
