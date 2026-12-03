import Dexie from 'dexie';

export const db = new Dexie('mesabot');
db.version(1).stores({
  meta: 'clave',
  tickets: 'id, creado',
  mensajes: 'id, ticket_id, creado'
});
// Copias locales de adjuntos y reportes PDF, para verlos sin internet.
db.version(2).stores({ blobs: 'id' });

export const leerMeta = async (clave) => (await db.meta.get(clave))?.valor;
export const guardarMeta = (clave, valor) => db.meta.put({ clave, valor });
export const borrarDatos = () => Promise.all([db.tickets.clear(), db.mensajes.clear(), db.blobs.clear()]);

// randomUUID solo existe en contextos seguros (https o localhost).
export const nuevoId = () =>
  crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
