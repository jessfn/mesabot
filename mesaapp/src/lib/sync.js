import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { db, guardarMeta, leerMeta } from './db.js';
import { API, api } from './api.js';

// `pendiente: 1` marca lo creado en el celular que el servidor todavía no tiene.
const paraEnviar = (t) => t.pendiente && (t.estado === 'pendiente_envio' || t.estado === 'finalizado');

async function aplicar(remoto) {
  await db.transaction('rw', db.tickets, db.mensajes, async () => {
    for (const t of remoto.tickets) await db.tickets.put({ ...t, pendiente: 0 });
    for (const m of remoto.mensajes) await db.mensajes.put({ ...m, pendiente: 0 });
  });
}

let enCurso = null;
let repetir = false;

export function sincronizar() {
  if (enCurso) { repetir = true; return enCurso; }
  enCurso = (async () => {
    do {
      repetir = false;
      const tickets = (await db.tickets.toArray()).filter(paraEnviar)
        .map((t) => ({ ...t, estado: t.estado === 'pendiente_envio' ? 'en_cola' : t.estado }));
      // Los mensajes de un ticket en diagnóstico esperan a que el ticket se envíe.
      const locales = new Set((await db.tickets.toArray()).filter((t) => t.pendiente).map((t) => t.id));
      const enviando = new Set(tickets.map((t) => t.id));
      const mensajes = (await db.mensajes.toArray())
        .filter((m) => m.pendiente && (!m.ticket_id || !locales.has(m.ticket_id) || enviando.has(m.ticket_id)));
      const hayEnvio = tickets.length || mensajes.length;
      await aplicar(await api(hayEnvio ? '/mi/sync' : '/mi/estado', hayEnvio ? { tickets, mensajes } : undefined));
    } while (repetir);
  })().finally(() => { enCurso = null; });
  return enCurso;
}

async function traerBot() {
  const bot = await api('/bot');
  if ((await leerMeta('bot'))?.version !== bot.version) await guardarMeta('bot', bot);
}

// Mantiene la conexión en vivo. "En línea" significa que el servidor responde, no solo que hay WiFi.
export function useConexion(token, alExpirar) {
  const [enLinea, setEnLinea] = useState(false);
  useEffect(() => {
    const socket = io(API, { auth: { token }, autoConnect: false, reconnectionDelayMax: 5000 });
    const refrescar = () => Promise.all([sincronizar(), traerBot()])
      .catch((e) => { if (e.status === 401) alExpirar(); });
    socket.on('connect', () => { setEnLinea(true); refrescar(); });
    socket.on('disconnect', () => setEnLinea(false));
    socket.on('connect_error', (e) => { setEnLinea(false); if (e.message === 'sin sesión') alExpirar(); });
    socket.on('cambio', refrescar);
    socket.on('bot', refrescar);
    const conectar = () => socket.connect();
    const cortar = () => { socket.disconnect(); setEnLinea(false); };
    addEventListener('online', conectar);
    addEventListener('offline', cortar);
    if (navigator.onLine) conectar();
    return () => {
      removeEventListener('online', conectar);
      removeEventListener('offline', cortar);
      socket.disconnect();
    };
  }, [token]);
  return enLinea;
}
