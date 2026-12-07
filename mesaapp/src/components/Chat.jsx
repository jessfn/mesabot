import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Camera, CheckCircle2, HelpCircle, LifeBuoy, Paperclip, PenLine, SendHorizontal, Star, X } from 'lucide-react';
import Burbujas from './Burbujas.jsx';
import Opciones from './Opciones.jsx';
import { ACEPTA, adjuntar } from '../lib/archivos.js';
import { ESTADOS, NIVELES, esperandoAgente, estaAbierto, opcionesDeNodo } from '@mesabot/shared';
import Popup from './Popup.jsx';
import Avance from './Avance.jsx';
import Espera from './Espera.jsx';
import Encontrado from './Encontrado.jsx';
import { sonidoListo } from '../lib/sonido.js';
import { useLectura } from '../lib/lectura.js';
import { api } from '../lib/api.js';
import { avisarEscribiendo, sincronizar } from '../lib/sync.js';
import { elegir, escalar, escribir, folioDe, nuevoTicket } from '../lib/conversacion.js';

const leer = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

export default function Chat({ tickets, mensajes, enLinea, elegido, setElegido, escribiendo, verHistorial }) {
  const [popup, setPopup] = useState(null);
  const [borrador, setBorrador] = useState(() => leer('borrador'));
  const [error, setError] = useState('');
  const fin = useRef(null);
  const avisados = useRef(new Set(leer('avisados').split(' ')));

  const abiertos = tickets.filter((t) => estaAbierto(t.estado));
  const ticket = abiertos.find((t) => t.id === elegido) ?? abiertos.at(-1);
  const enBot = ticket?.estado === 'diagnostico';
  const enEspera = esperandoAgente(ticket, mensajes);
  // Hay una pregunta sin contestar (si la respuesta ya está guardada para enviarse, no se insiste).
  const teToca = ticket?.estado === 'esperando_usuario' && !mensajes.some((m) => m.ticket_id === ticket.id && m.autor === 'usuario' && m.pendiente);
  const campo = useRef(null);
  const teclea = escribiendo && escribiendo.ticketId === ticket?.id ? escribiendo.nombre : null;
  const porCalificar = [...tickets].reverse().find((t) => t.estado === 'finalizado' && t.folio && !t.resuelto_por_bot && !t.calificacion);

  // Lo cerrado vive solo en el historial; aquí queda la conversación de lo que sigue abierto.
  const idsAbiertos = new Set(abiertos.map((t) => t.id));
  const visibles = mensajes.filter((m) => idsAbiertos.has(m.ticket_id));
  const previos = useRef(null);
  const [recienCerrado, setRecienCerrado] = useState(null);
  useEffect(() => {
    const cerrado = tickets.find((t) => previos.current?.has(t.id) && !estaAbierto(t.estado));
    if (cerrado) setRecienCerrado(cerrado.id);
    previos.current = idsAbiertos;
  }, [tickets]);
  useLectura(visibles, enLinea && !popup);
  const aviso = tickets.find((t) => t.id === recienCerrado && !estaAbierto(t.estado));

  // Celebración en cada ticket abierto que ya consiguió quien lo atienda.
  const antes = {};
  let alFinal = null;
  for (const t of abiertos) {
    if (t.estado === 'diagnostico' || esperandoAgente(t, mensajes)) continue;
    const primero = mensajes.find((m) => m.ticket_id === t.id && (m.autor === 'agente' || m.autor === 'tecnico'));
    if (primero) antes[primero.id] = <Encontrado nombre={primero.nombre} />;
    else if (t.id === ticket?.id && t.asignado) alFinal = <Encontrado nombre={t.asignado} />;
  }

  // Campanita solo cuando la espera termina frente a la persona, no al volver a abrir el chat.
  const buscados = useRef(new Set());
  useEffect(() => {
    for (const t of abiertos) {
      if (esperandoAgente(t, mensajes)) buscados.current.add(t.id);
      else if (buscados.current.delete(t.id)) sonidoListo();
    }
  }, [tickets, mensajes]);

  // La barra va encima de la conversación, no dentro: así el rebote del scroll no la despega.
  // Su alto cambia (visita, varios tickets), por eso se mide para reservarle el espacio.
  const medirBarra = useCallback((barra) => {
    const zona = barra.parentElement;
    const observador = new ResizeObserver(() => {
      const lista = zona.querySelector('.mensajes');
      const alFinal = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 40;
      zona.style.setProperty('--barra', `${barra.offsetHeight}px`);
      if (alFinal) lista.scrollTop = lista.scrollHeight;
    });
    observador.observe(barra);
    return () => { observador.disconnect(); zona.style.removeProperty('--barra'); };
  }, []);

  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }); }, [visibles.length, ticket?.estado, !!escribiendo, aviso?.id, enEspera, teToca]);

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
    // La calificación se pide una sola vez; la confirmación vuelve a aparecer hasta que se responda.
    if (t.estado === 'finalizado') guardar('avisados', `${leer('avisados')} ${llave}`.trim());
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
      <div className="conversacion">
        {ticket && (
          <div className="estatus" ref={medirBarra}>
            {abiertos.length > 1 && (
              <div className="chips">
                {abiertos.map((t) => <button key={t.id} className={t.id === ticket.id ? 'activo' : ''} onClick={() => setElegido(t.id)}>{folioDe(t)}</button>)}
              </div>
            )}
            <div className="linea"><b>{folioDe(ticket)}</b><span className="mut">{ticket.categoria}</span><span className={`pill ${ESTADOS[ticket.estado].tono}`}>{ESTADOS[ticket.estado].etiqueta}</span></div>
            <Avance estado={ticket.estado} nivel={ticket.nivel} />
            {ticket.nivel_max > 1 && <small>Atiende: <b>{NIVELES[ticket.nivel]}</b></small>}
            {ticket.visita && ticket.estado !== 'en_cola' && <small>Visita: {new Date(ticket.visita).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}{ticket.asignado && ` · atiende ${ticket.asignado}`}</small>}
          </div>
        )}
      <div className="mensajes" aria-live="polite">
        {aviso && (
          <div className="cerrado" role="status">
            <CheckCircle2 size={20} />
            <div><b>{aviso.estado === 'finalizado' ? 'Ticket resuelto' : 'Solicitud cerrada'}</b><small>{folioDe(aviso)} quedó en tu historial.</small></div>
            <button onClick={() => verHistorial()}>Ver</button>
            <button onClick={() => setRecienCerrado(null)} aria-label="Ocultar aviso"><X size={14} /></button>
          </div>
        )}
        {!ticket && (
          <div className="bienvenida">
            <span><Bot size={24} /></span>
            <b>¿En qué te ayudo?</b>
            <p>Toca «Solicitar ayuda». Funciono incluso sin internet.</p>
          </div>
        )}
        <Burbujas mensajes={visibles} enLinea={enLinea} antes={antes} />
        {alFinal}
        {enEspera && <Espera ticket={ticket} enLinea={enLinea} escribiendo={teclea} />}
        {!enEspera && teclea && (
          <div className="burbuja escribe" aria-label={`${teclea} está escribiendo`}><i /><i /><i /></div>
        )}
        <div ref={fin} />
      </div>
      </div>

      <div className="pie">
        {error && <div className="error" role="alert">{error}</div>}
        {enBot && <Opciones opciones={opcionesDeNodo(ticket.arbol, ticket.nodo)} alElegir={(o) => (o.accion === 'escalar' ? pedirAgente() : elegir(ticket, o))} />}
        {ticket?.estado === 'por_confirmar' && <button className="btn p" disabled={!enLinea} onClick={() => preguntarResuelto(ticket)}>Confirmar solución</button>}
        {ticket?.estado === 'en_cola' && !(ticket.nivel_max > 1) && <button className="btn peligro" disabled={!enLinea} onClick={() => setPopup({ titulo: '¿Cancelar el ticket?', acciones: [{ texto: 'Sí, cancelar', principal: true, hacer: () => accion(ticket, 'cancelar') }, { texto: 'No' }] })}>Cancelar ticket</button>}
        {teToca && (
          <div className="pregunta" role="status">
            <HelpCircle size={20} />
            <div><b>Necesitan un dato tuyo</b><span>{ticket.pregunta ?? 'Revisa el último mensaje y contesta.'}</span></div>
            <div className="opc">
              <button type="button" onClick={() => campo.current?.focus()}><PenLine size={14} />Escribir</button>
              <label><Camera size={14} />Enviar foto<input type="file" accept={ACEPTA} onChange={elegirArchivo} /></label>
            </div>
          </div>
        )}
        {ticket && !enBot && !enEspera && (
          <form onSubmit={enviarTexto}>
            <label className="btn clip" aria-label="Adjuntar archivo o foto"><Paperclip size={18} /><input type="file" accept={ACEPTA} onChange={elegirArchivo} /></label>
            <input ref={campo} id="mensaje" aria-label="Mensaje" placeholder={!enLinea ? 'Se enviará al volver la señal' : teToca ? 'Escribe tu respuesta' : 'Escribe un mensaje'} value={borrador} maxLength={2000} onChange={(e) => { setBorrador(e.target.value); avisarEscribiendo(ticket.id); }} />
            <button className="btn p" aria-label="Enviar" disabled={!borrador.trim()}><SendHorizontal size={18} /></button>
          </form>
        )}
        {!enBot && <button className={`btn ${ticket ? '' : 'p'}`} onClick={otraAyuda}><LifeBuoy size={16} />{ticket ? 'Solicitar otra ayuda' : 'Solicitar ayuda'}</button>}
      </div>

      {popup && (
        <Popup titulo={popup.titulo} texto={popup.texto} acciones={popup.acciones} alCerrar={() => setPopup(null)}>
          {popup.extra?.(() => setPopup(null))}
        </Popup>
      )}
    </>
  );
}
