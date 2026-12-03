import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { ARBOL_INICIAL } from '@mesabot/shared';
import { sembrarUsuarios } from './seed.js';

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS usuarios(
  id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, correo TEXT NOT NULL UNIQUE,
  rol TEXT NOT NULL, area TEXT, clave TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sesiones(
  token TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id), expira INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tickets(
  id TEXT PRIMARY KEY, numero INTEGER NOT NULL UNIQUE, usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  categoria TEXT NOT NULL, prioridad TEXT NOT NULL, estado TEXT NOT NULL,
  resuelto_por_bot INTEGER NOT NULL DEFAULT 0, asignado_id INTEGER REFERENCES usuarios(id),
  visita TEXT, calificacion INTEGER, creado INTEGER NOT NULL, actualizado INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mensajes(
  id TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id), ticket_id TEXT REFERENCES tickets(id),
  autor TEXT NOT NULL, nombre TEXT, texto TEXT NOT NULL, creado INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS historial(
  id INTEGER PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES tickets(id), estado TEXT NOT NULL,
  actor_id INTEGER NOT NULL REFERENCES usuarios(id), creado INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS bot_versiones(
  version INTEGER PRIMARY KEY, arbol TEXT NOT NULL, creado INTEGER NOT NULL);
`;

export function abrirDb(ruta) {
  if (ruta !== ':memory:') mkdirSync(dirname(ruta), { recursive: true });
  const db = new DatabaseSync(ruta);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(ESQUEMA);
  if (!db.prepare('SELECT 1 FROM bot_versiones').get()) {
    db.prepare('INSERT INTO bot_versiones VALUES (1, ?, ?)').run(JSON.stringify(ARBOL_INICIAL), Date.now());
  }
  sembrarUsuarios(db); // no duplica: ignora los correos que ya existen
  return db;
}
