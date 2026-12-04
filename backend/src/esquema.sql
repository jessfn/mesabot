CREATE TABLE IF NOT EXISTS usuarios(
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, nombre TEXT NOT NULL, correo TEXT NOT NULL UNIQUE,
  rol TEXT NOT NULL CHECK (rol IN ('usuario','agente','tecnico','admin')), area TEXT, clave TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sesiones(
  token TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id), expira BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS tickets(
  id TEXT PRIMARY KEY, numero INTEGER GENERATED ALWAYS AS IDENTITY UNIQUE, usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  categoria TEXT NOT NULL, prioridad TEXT NOT NULL, estado TEXT NOT NULL,
  resuelto_por_bot BOOLEAN NOT NULL DEFAULT FALSE, asignado_id INTEGER REFERENCES usuarios(id),
  visita TEXT, calificacion INTEGER, creado BIGINT NOT NULL, actualizado BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS mensajes(
  id TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id), ticket_id TEXT REFERENCES tickets(id),
  autor TEXT NOT NULL, nombre TEXT, texto TEXT NOT NULL, creado BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS historial(
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES tickets(id), estado TEXT NOT NULL,
  actor_id INTEGER NOT NULL REFERENCES usuarios(id), creado BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS bot_versiones(
  version INTEGER PRIMARY KEY, arbol TEXT NOT NULL, creado BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS mensajes_usuario ON mensajes(usuario_id, creado);
CREATE INDEX IF NOT EXISTS mensajes_ticket ON mensajes(ticket_id);
CREATE INDEX IF NOT EXISTS tickets_usuario ON tickets(usuario_id);

-- Versión 2: adjuntos, cierre documentado, usuarios activos
CREATE TABLE IF NOT EXISTS archivos(
  id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES tickets(id), usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  nombre TEXT NOT NULL, tipo TEXT NOT NULL, tam INTEGER NOT NULL, creado BIGINT NOT NULL);
ALTER TABLE mensajes ADD COLUMN IF NOT EXISTS archivo_id TEXT REFERENCES archivos(id);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS diagnostico TEXT;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS solucion TEXT;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS cerrado BIGINT;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE;
UPDATE tickets SET cerrado = actualizado WHERE cerrado IS NULL AND estado IN ('finalizado','cancelado');

-- Versión 3: notificaciones push
CREATE TABLE IF NOT EXISTS config(clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS suscripciones(
  endpoint TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id), token TEXT NOT NULL,
  p256dh TEXT NOT NULL, auth TEXT NOT NULL, creado BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS suscripciones_usuario ON suscripciones(usuario_id);

-- Versión 4: acuse de lectura
ALTER TABLE mensajes ADD COLUMN IF NOT EXISTS leido BIGINT;

-- Versión 5: acuse de entrega
ALTER TABLE mensajes ADD COLUMN IF NOT EXISTS entregado BIGINT;
UPDATE mensajes SET entregado = leido WHERE entregado IS NULL AND leido IS NOT NULL;
