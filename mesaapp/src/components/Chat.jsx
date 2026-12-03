import { useEffect, useRef, useState } from 'react';
import { Check, CheckCheck, Clock, LifeBuoy, Paperclip, SendHorizontal, Star } from 'lucide-react';
import Adjunto from './Adjunto.jsx';
import { ACEPTA, adjuntar } from '../lib/archivos.js';
import { ESTADOS, estaAbierto, opcionesDeNodo } from '@mesabot/shared';
import Popup from './Popup.jsx';
import { api } from '../lib/api.js';
import { avisarEscribiendo, sincronizar } from '../lib/sync.js';
import { elegir, escalar, escribir, folioDe, nuevoTicket } from '../lib/conversacion.js';

const hora = (ms) => new Date(ms).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
const leer = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

export default function Chat({ tickets, mensajes, enLinea, elegido, setElegido, escribiendo }) {
  const [popup, setPopup] = useState(null);
  const [borrador, setBorrador] = useState(() => leer('borrador'));
  const [error, setError] = useState('');
  const fin = useRef(null);
  const avisados = useRef(new Set());

  const abiertos = tickets.filter((t) => estaAbierto(t.estado));
  const ticket = abiertos.find((t) => t.id === elegido) ?? abiertos.at(-1);
  const enBot = ticket?.estado === 'diagnostico';
  const porCalificar = [...tickets].reverse().find((t) => t.estado === 'finalizado' && t.folio && !t.resuelto_por_bot && !t.calificacion);

  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }); }, [mensajes.length, ticket?.estado, !!escribiendo]);

  async function elegirArchivo(e) {
    const archivo = e.target.files[0];
    e.target.value = '';
    if (!archivo) return;
    setError('');
    try {
      await adjuntar(ticket.id, archivo);
      sincronizar().catch(() => {});
    } catch (err) { setError(err.message); }
  }
  useEffect(() => guardar('borrador', borrador), [borrador]);

  async function remoto(ruta, body) {
    setError('');
    try {
      await api(ruta, body);
      await sincronizar();
    } catch (e) { setError(e.message); }
  }
  const accion = (t, nombre) => remoto(`/tickets/${t.id}/accion`, { accion: nombre });

  const preguntarResuelto = (t) => setPopup({
    titulo: '¿Quedó resuelto?', texto: `${folioDe(t)}: confirma para cerrar el ticket.`,
    acciones: [{ texto: 'Sí, cerrar', principal: true, hacer: () => accion(t, 'confirmar') }, { texto: 'Sigue fallando', hacer: () => accion(t, 'reabrir') }]
  });
  const calificar = (t) => setPopup({
    titulo: 'Califica la atención', texto: folioDe(t),
    acciones: [{ texto: 'Ahora no' }],
    extra: (cerrar) => (
      <div className="estrellas">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} aria-label={`${n} estrellas`} onClick={() => { cerrar(); remoto(`/tickets/${t.id}/calificar`, { estrellas: n }); }}><Star />{n}</button>
        ))}
      </div>
    )
  });

  // Popups que nacen de un cambio hecho en el panel.
  useEffect(() => {
    const t = abiertos.find((x) => x.estado === 'por_confirmar') ?? porCalificar;
    if (!t || !enLinea || popup) return;
    const llave = `${t.id}:${t.estado}`;
    if (avisados.current.has(llave)) return;
    avisados.current.add(llave);
    t.estado === 'por_confirmar' ? preguntarResuelto(t) : calificar(t);
  }, [tickets, enLinea, popup]);

  function pedirAgente() {
    if (!enLinea) {
      return setPopup({
        titulo: 'Sin conexión', texto: 'Para hablar con un agente se necesita internet. Puedo guardar tu caso y enviarlo cuando vuelva la señal.',
        acciones: [{ texto: 'Enviar al reconectar', principal: true, hacer: () => escalar(ticket, false) }, { texto: 'Ahora no' }]
      });
    }
    setPopup({
      titulo: '¿Pasar con un agente?', texto: 'Enviaremos tus respuestas para que no tengas que repetirlas.',
      acciones: [{ texto: 'Sí, enviar', principal: true, hacer: () => escalar(ticket, true) }, { texto: 'Cancelar' }]
    });
  }

  function otraAyuda() {
    if (!abiertos.length) return nuevoTicket();
    if (abiertos.some((t) => t.estado === 'diagnostico')) {
      return setPopup({ titulo: 'Termina la solicitud actual', texto: 'Ya hay una solicitud en diagnóstico. Resuélvela o ciérrala para abrir otra.',
        acciones: [{ texto: 'Continuar', principal: true, hacer: () => setElegido(abiertos.find((t) => t.estado === 'diagnostico').id) }] });
    }
    setPopup({ titulo: 'Ya tienes un ticket abierto', texto: '¿Es un problema distinto?',
      acciones: [{ texto: 'Crear otro ticket', principal: true, hacer: async () => { setElegido(null); await nuevoTicket(); } }, { texto: 'Continuar el actual' }] });
  }

  function enviarTexto(e) {
    e.preventDefault();
    const texto = borrador.trim();
    if (!texto || !ticket) return;
    setBorrador('');
    escribir(ticket.id, texto);
  }

  return (
    <>
      {ticket && (
        <div className="estatus">
          {abiertos.length > 1 && (
            <div className="chips">
              {abiertos.map((t) => <button key={t.id} className={t.id === ticket.id ? 'activo' : ''} onClick={() => setElegido(t.id)}>{folioDe(t)}</button>)}
            </div>
          )}
          <div className="linea"><b>{folioDe(ticket)}</b><span className="mut">{ticket.categoria}</span><span className={`pill ${ESTADOS[ticket.estado].tono}`}>{ESTADOS[ticket.estado].etiqueta}</span></div>
          <div className="pasos">{[1, 2, 3, 4].map((n) => <i key={n} className={n <= ESTADOS[ticket.estado].paso ? 'on' : ''} />)}</div>
          {ticket.visita && <small>Visita: {new Date(ticket.visita).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}{ticket.asignado && ` · atiende ${ticket.asignado}`}</small>}
        </div>
      )}

      <div className="mensajes" aria-live="polite">
        {!mensajes.length && <div className="burbuja">Hola, soy MesaBot. Puedo ayudarte incluso sin internet.</div>}
        {mensajes.map((m) => m.autor === 'sistema'
          ? <div key={m.id} className="separador">{m.texto}</div>
          : (
            <div key={m.id} className={`burbuja ${m.autor === 'usuario' ? 'mia' : ''}`}>
              {m.nombre && <b>{m.nombre}</b>}
              {m.archivo_id ? <Adjunto m={m} /> : <span>{m.texto}</span>}
              {m.error && <span className="error">No se envió: {m.error}</span>}
              <time>{hora(m.creado)}{m.autor === 'usuario' && (!m.pendiente ? <CheckCheck size={14} aria-label="Enviado" /> : enLinea ? <Check size={14} aria-label="Guardado" /> : <Clock size={13} aria-label="Pendiente" />)}</time>
            </div>
          ))}
        {escribiendo && escribiendo.ticketId === ticket?.id && (
          <div className="burbuja escribe" aria-label={`${escribiendo.nombre} está escribiendo`}><i /><i /><i /></div>
        )}
        <div ref={fin} />
      </div>

      <div className="pie">
        {error && <div className="error" role="alert">{error}</div>}
        {enBot && opcionesDeNodo(ticket.arbol, ticket.nodo).map((o) => (
          <button key={o.texto} className={`btn ${o.accion === 'escalar' ? 'p' : ''}`} onClick={() => (o.accion === 'escalar' ? pedirAgente() : elegir(ticket, o))}>{o.texto}</button>
        ))}
        {ticket?.estado === 'por_confirmar' && <button className="btn p" disabled={!enLinea} onClick={() => preguntarResuelto(ticket)}>Confirmar solución</button>}
        {ticket?.estado === 'en_cola' && <button className="btn peligro" disabled={!enLinea} onClick={() => setPopup({ titulo: '¿Cancelar el ticket?', acciones: [{ texto: 'Sí, cancelar', principal: true, hacer: () => accion(ticket, 'cancelar') }, { texto: 'No' }] })}>Cancelar ticket</button>}
        {ticket && !enBot && (
          <form onSubmit={enviarTexto}>
            <label className="btn clip" aria-label="Adjuntar archivo o foto"><Paperclip size={18} /><input type="file" accept={ACEPTA} onChange={elegirArchivo} /></label>
            <input id="mensaje" aria-label="Mensaje" placeholder={enLinea ? 'Escribe un mensaje' : 'Se enviará al volver la señal'} value={borrador} maxLength={2000} onChange={(e) => { setBorrador(e.target.value); avisarEscribiendo(ticket.id); }} />
            <button className="btn p" aria-label="Enviar" disabled={!borrador.trim()}><SendHorizontal size={18} /></button>
          </form>
        )}
        {!enBot && <button className={`btn ${ticket ? '' : 'p'}`} onClick={otraAyuda}><LifeBuoy size={18} />{tickets.length ? 'Solicitar otra ayuda' : 'Solicitar ayuda'}</button>}
      </div>

      {popup && (
        <Popup titulo={popup.titulo} texto={popup.texto} acciones={popup.acciones} alCerrar={() => setPopup(null)}>
          {popup.extra?.(() => setPopup(null))}
        </Popup>
      )}
    </>
  );
}
