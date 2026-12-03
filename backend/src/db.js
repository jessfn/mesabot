import { readFileSync } from 'node:fs';
import { ARBOL_INICIAL } from '@mesabot/shared';
import { sembrarUsuarios } from './seed.js';

const ESQUEMA = readFileSync(new URL('./esquema.sql', import.meta.url), 'utf8');

// En el servidor se usa PostgreSQL (variables PGHOST, PGUSER, PGPASSWORD, PGDATABASE).
// En desarrollo, sin PGDATABASE, se usa PGlite: un PostgreSQL embebido que no requiere instalar nada.
export async function abrirDb(rutaLocal) {
  const db = process.env.PGDATABASE ? await conectarPostgres() : await abrirLocal(rutaLocal);
  await db.exec(ESQUEMA);
  await db.query('INSERT INTO bot_versiones VALUES (1, $1, $2) ON CONFLICT DO NOTHING', [JSON.stringify(ARBOL_INICIAL), Date.now()]);
  // Las cuentas de prueba solo existen en la base local; nunca en el servidor.
  if (db.local && process.env.NODE_ENV !== 'production') await sembrarUsuarios(db);
  return db;
}

async function conectarPostgres() {
  const { default: pg } = await import('pg');
  pg.types.setTypeParser(20, Number); // BIGINT (milisegundos) como número
  const pool = new pg.Pool();
  pool.on('error', (e) => console.error('PostgreSQL:', e.message));
  return {
    local: false,
    query: (sql, params) => pool.query(sql, params),
    exec: (sql) => pool.query(sql),
    async tx(fn) {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const r = await fn({ query: (sql, params) => c.query(sql, params) });
        await c.query('COMMIT');
        return r;
      } catch (e) {
        await c.query('ROLLBACK');
        throw e;
      } finally {
        c.release();
      }
    },
    cerrar: () => pool.end()
  };
}

async function abrirLocal(ruta) {
  if (process.env.NODE_ENV === 'production') throw new Error('Falta configurar PGDATABASE.');
  const { PGlite } = await import('@electric-sql/pglite');
  const { mkdirSync } = await import('node:fs');
  if (ruta) mkdirSync(ruta, { recursive: true });
  const pg = new PGlite(ruta);
  const envolver = (c) => ({
    async query(sql, params) {
      const r = await c.query(sql, params);
      return { rows: r.rows, rowCount: r.rows.length || r.affectedRows || 0 };
    }
  });
  return {
    local: true,
    ...envolver(pg),
    exec: (sql) => pg.exec(sql),
    tx: (fn) => pg.transaction((t) => fn(envolver(t))),
    cerrar: () => pg.close()
  };
}
