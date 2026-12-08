import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { db, guardarMeta, leerMeta } from './db.js';
import { API, api } from './api.js';
import { subirPendientes } from './archivos.js';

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

export { enviarUsos };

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
        // Los adjuntos se suben aparte, cuando su ticket ya existe en el servidor.
        .filter((m) => m.pendiente && !m.archivo_id && (!m.ticket_id || !locales.has(m.ticket_id) || enviando.has(m.ticket_id)));
      const hayEnvio = tickets.length || mensajes.length;
      await aplicar(await api(hayEnvio ? '/mi/sync' : '/mi/estado', hayEnvio ? { tickets, mensajes } : undefined));
      const conTicket = new Set((await db.tickets.toArray()).filter((t) => !t.pendiente).map((t) => t.id));
      const adjuntos = (await db.mensajes.toArray()).filter((m) => m.pendiente && m.archivo_id && conTicket.has(m.ticket_id));
      if (adjuntos.length) {
        await subirPendientes(adjuntos);
        await aplicar(await api('/mi/estado'));
      }
    } while (repetir);
  })().finally(() => { enCurso = null; });
  return enCurso;
}

// Resultados de las vacunas probadas, aunque haya sido sin señal.
async function enviarUsos() {
  const usos = (await leerMeta('usos')) ?? [];
  if (!usos.length) return;
  await api('/vacunas/usos', { usos: usos.slice(0, 100) });
  await guardarMeta('usos', ((await leerMeta('usos')) ?? []).slice(Math.min(usos.length, 100)));
}

async function traerBot() {
  await enviarUsos().catch(() => {});
  await guardarMeta('vacunas', await api('/vacunas/activas'));
  const bot = await api('/bot');
  if ((await leerMeta('bot'))?.version !== bot.version) await guardarMeta('bot', bot);
}

// Mantiene la conexión en vivo. "En línea" significa que el servidor responde, no solo que hay WiFi.
let activo = null;
let ultimoAviso = 0;
export function avisarEscribiendo(ticketId) {
  if (!activo?.connected || Date.now() - ultimoAviso < 1500) return;
  ultimoAviso = Date.now();
  activo.emit('escribiendo', ticketId);
}

export function useConexion(token, alExpirar) {
  const [enLinea, setEnLinea] = useState(false);
  const [escribiendo, setEscribiendo] = useState(null);
  useEffect(() => {
    const socket = io(API, { auth: { token }, autoConnect: false, reconnectionDelayMax: 5000 });
    const refrescar = () => Promise.all([sincronizar(), traerBot()])
      .catch((e) => { if (e.status === 401) alExpirar(); });
    socket.on('connect', () => { setEnLinea(true); refrescar(); });
    socket.on('disconnect', () => setEnLinea(false));
    socket.on('connect_error', (e) => { setEnLinea(false); if (e.message === 'sin sesión') alExpirar(); });
    activo = socket;
    let espera;
    socket.on('escribiendo', (e) => { setEscribiendo(e); clearTimeout(espera); espera = setTimeout(() => setEscribiendo(null), 3000); });
    socket.on('cambio', () => { setEscribiendo(null); refrescar(); });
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
  return { enLinea, escribiendo };
}
