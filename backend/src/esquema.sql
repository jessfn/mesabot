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

-- Versión 6: tres niveles de atención
ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_check;
ALTER TABLE usuarios ADD CONSTRAINT usuarios_rol_check CHECK (rol IN ('usuario','agente','tecnico','subdirector','admin'));
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS nivel INTEGER;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS nivel_max INTEGER;
UPDATE tickets SET nivel = CASE WHEN visita IS NULL THEN 1 ELSE 2 END WHERE nivel IS NULL;
UPDATE tickets SET nivel_max = nivel WHERE nivel_max IS NULL;
ALTER TABLE tickets ALTER COLUMN nivel SET DEFAULT 1;
ALTER TABLE tickets ALTER COLUMN nivel_max SET DEFAULT 1;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS decision TEXT;
CREATE TABLE IF NOT EXISTS escalamientos(
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES tickets(id),
  de INTEGER NOT NULL, a INTEGER NOT NULL, motivo TEXT NOT NULL, intentado TEXT,
  actor_id INTEGER NOT NULL REFERENCES usuarios(id), creado BIGINT NOT NULL);

-- Versión 7: reparto de casos
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS disponible BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS ultima_asignacion BIGINT NOT NULL DEFAULT 0;

-- Versión 8: se retiró "pedir información" (se pregunta por el chat); nada queda atorado en esa espera.
UPDATE tickets SET estado = 'en_revision' WHERE estado = 'esperando_usuario';

-- Versión 9: una sola solicitud abierta por persona; las anteriores que quedaron abiertas se cierran.
UPDATE tickets t SET cerrado = (EXTRACT(EPOCH FROM now()) * 1000)::bigint,
  estado = CASE WHEN EXISTS (SELECT 1 FROM mensajes m WHERE m.ticket_id = t.id AND m.autor IN ('agente','tecnico')) THEN 'finalizado' ELSE 'cancelado' END
WHERE t.estado NOT IN ('finalizado','cancelado')
  AND EXISTS (SELECT 1 FROM tickets n WHERE n.usuario_id = t.usuario_id AND n.numero > t.numero AND n.estado NOT IN ('finalizado','cancelado'));

-- Versión 10: vacunas (soluciones ya probadas que el asistente ofrece a todos)
CREATE TABLE IF NOT EXISTS vacunas(
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, ticket_id TEXT NOT NULL UNIQUE REFERENCES tickets(id),
  categoria TEXT NOT NULL, titulo TEXT NOT NULL, pasos TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('propuesta','activa','retirada')),
  autor_id INTEGER NOT NULL REFERENCES usuarios(id), aprobo_id INTEGER REFERENCES usuarios(id),
  creado BIGINT NOT NULL, actualizado BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS vacuna_usos(
  vacuna_id INTEGER NOT NULL REFERENCES vacunas(id), caso TEXT NOT NULL, usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  funciono BOOLEAN NOT NULL, creado BIGINT NOT NULL, PRIMARY KEY (vacuna_id, caso));

-- Versión 11: ficha completa de cada cuenta, contraseña temporal y bitácora
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS telefono TEXT;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS cargo TEXT;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS cambiar_clave BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS bitacora(
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id INTEGER NOT NULL REFERENCES usuarios(id),
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id), detalle TEXT NOT NULL, creado BIGINT NOT NULL);

-- Versión 12: quienes usan la aplicación tienen su propia tabla; "usuarios" queda solo para el equipo.
-- Comparten la secuencia de ids, así un id identifica a una sola persona en historial, sesiones y archivos.
CREATE TABLE IF NOT EXISTS usuarios_app(
  id INTEGER PRIMARY KEY DEFAULT nextval('usuarios_id_seq'), nombre TEXT NOT NULL, correo TEXT NOT NULL UNIQUE, clave TEXT NOT NULL,
  telefono TEXT, cargo TEXT, area TEXT, activo BOOLEAN NOT NULL DEFAULT TRUE, cambiar_clave BOOLEAN NOT NULL DEFAULT FALSE);
-- Referencias que pueden ser de cualquiera de las dos tablas
ALTER TABLE sesiones DROP CONSTRAINT IF EXISTS sesiones_usuario_id_fkey;
ALTER TABLE historial DROP CONSTRAINT IF EXISTS historial_actor_id_fkey;
ALTER TABLE archivos DROP CONSTRAINT IF EXISTS archivos_usuario_id_fkey;
ALTER TABLE bitacora DROP CONSTRAINT IF EXISTS bitacora_usuario_id_fkey;
-- Referencias que siempre son de la persona que pide ayuda
ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_usuario_id_fkey;
ALTER TABLE mensajes DROP CONSTRAINT IF EXISTS mensajes_usuario_id_fkey;
ALTER TABLE suscripciones DROP CONSTRAINT IF EXISTS suscripciones_usuario_id_fkey;
ALTER TABLE vacuna_usos DROP CONSTRAINT IF EXISTS vacuna_usos_usuario_id_fkey;
INSERT INTO usuarios_app(id, nombre, correo, clave, telefono, cargo, area, activo, cambiar_clave)
  SELECT id, nombre, correo, clave, telefono, cargo, area, activo, cambiar_clave FROM usuarios WHERE rol = 'usuario'
  ON CONFLICT (id) DO NOTHING;
DELETE FROM usuarios u WHERE u.rol = 'usuario' AND EXISTS (SELECT 1 FROM usuarios_app a WHERE a.id = u.id);
-- NOT VALID: se exige en lo nuevo sin rechazar historial antiguo de quien cambió de rol.
ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_persona_fkey;
ALTER TABLE tickets ADD CONSTRAINT tickets_persona_fkey FOREIGN KEY (usuario_id) REFERENCES usuarios_app(id) NOT VALID;
ALTER TABLE mensajes DROP CONSTRAINT IF EXISTS mensajes_persona_fkey;
ALTER TABLE mensajes ADD CONSTRAINT mensajes_persona_fkey FOREIGN KEY (usuario_id) REFERENCES usuarios_app(id) NOT VALID;
ALTER TABLE suscripciones DROP CONSTRAINT IF EXISTS suscripciones_persona_fkey;
ALTER TABLE suscripciones ADD CONSTRAINT suscripciones_persona_fkey FOREIGN KEY (usuario_id) REFERENCES usuarios_app(id) NOT VALID;
ALTER TABLE vacuna_usos DROP CONSTRAINT IF EXISTS vacuna_usos_persona_fkey;
ALTER TABLE vacuna_usos ADD CONSTRAINT vacuna_usos_persona_fkey FOREIGN KEY (usuario_id) REFERENCES usuarios_app(id) NOT VALID;
-- Solo para leer: iniciar sesión y poner nombre a quien hizo algo.
CREATE OR REPLACE VIEW cuentas AS
  SELECT id, nombre, correo, clave, rol, area, cargo, telefono, activo, cambiar_clave FROM usuarios
  UNION ALL SELECT id, nombre, correo, clave, 'usuario', area, cargo, telefono, activo, cambiar_clave FROM usuarios_app;
