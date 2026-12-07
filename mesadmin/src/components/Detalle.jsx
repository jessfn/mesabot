import { Fragment, useEffect, useRef, useState } from 'react';
import { Check, Clock, FileDown, FileText, Paperclip, SendHorizontal, X } from 'lucide-react';
import { EN_ATENCION, ESTADOS, NIVELES, accionesPara, estaAbierto, porMarcar, puedeAtender } from '@mesabot/shared';
import { api, bajarBlob, guardarComo, subir } from '../lib/api.js';
import { duracion, fecha } from '../lib/formato.js';
import Palomitas from './Palomitas.jsx';
import { opcion, sePuedeAsignar } from '../lib/equipo.js';

function Adjunto({ m, onError }) {
  const [url, setUrl] = useState(null);
  const esImagen = m.archivo_tipo?.startsWith('image/');
  useEffect(() => {
    if (!esImagen) return;
    let creado, vivo = true;
    bajarBlob(`/archivos/${m.archivo_id}`).then((b) => { if (vivo) setUrl((creado = URL.createObjectURL(b))); }).catch(() => {});
    return () => { vivo = false; if (creado) URL.revokeObjectURL(creado); };
  }, [m.archivo_id]);
  const abrir = () => bajarBlob(`/archivos/${m.archivo_id}`).then((b) => guardarComo(b, m.archivo_nombre)).catch((e) => onError(e.message));
  return (
    <button type="button" className="adjunto" onClick={abrir} aria-label={`Descargar ${m.archivo_nombre}`}>
      {url ? <img src={url} alt={m.archivo_nombre} /> : <span className="doc"><FileText size={22} />{m.archivo_nombre}</span>}
    </button>
  );
}

const dia = (v) => new Date(v).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
const hora = (v) => new Date(v).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
const PREGUNTAS = ['¿Me compartes una foto del error?', '¿Desde cuándo ocurre?', '¿Qué mensaje aparece en la pantalla?', '¿En qué oficina o lugar está el equipo?'];
const iniciales = (n = '') => n.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

const RAPIDAS = ['Hola, ya estoy revisando tu caso.', '¿Me compartes una foto del error, por favor?', '¿Puedes reiniciar el equipo y decirme si continúa?'];

export default function Detalle({ id, equipo, rol, revision, alCerrar, escribiendo, avisarEscribiendo }) {
  const [d, setD] = useState(null);
  const [texto, setTexto] = useState('');
  const [visita, setVisita] = useState('');
  const [formulario, setFormulario] = useState(null);
  const [nota, setNota] = useState({ motivo: '', intentado: '', decision: '', pregunta: '', a: '' });
  const [cierre, setCierre] = useState({ diagnostico: '', solucion: '' });
  const [error, setError] = useState('');
  const [pestana, setPestana] = useState('chat'); // solo se usa en pantallas angostas
  const lista = useRef(null);
  const teclea = escribiendo?.ticketId === id ? escribiendo : null;

  const cargar = () => api(`/tickets/${id}`).then(setD).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, [id, revision]);
  // Lo que escribió el usuario queda como visto mientras el ticket esté abierto en una pestaña a la vista.
  const [aLaVista, setALaVista] = useState(() => !document.hidden);
  useEffect(() => {
    const cambiar = () => setALaVista(!document.hidden);
    document.addEventListener('visibilitychange', cambiar);
    return () => document.removeEventListener('visibilitychange', cambiar);
  }, []);
  useEffect(() => {
    if (!d || !aLaVista || d.ticket.id !== id || !puedeAtender(rol, d.ticket.nivel)) return;
    for (const [ticket, ids] of porMarcar(d.mensajes, ['usuario'])) api(`/tickets/${ticket}/leido`, { ids: ids.slice(0, 500) }).catch(() => {});
  }, [d, aLaVista]);
  // Se mueve solo la lista de mensajes, nunca la ventana completa.
  useEffect(() => { if (lista.current) lista.current.scrollTop = lista.current.scrollHeight; }, [d?.mensajes.length, !!teclea, pestana]);
  useEffect(() => {
    const tecla = (e) => e.key === 'Escape' && alCerrar();
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);

  async function intentar(fn) {
    setError('');
    try { await fn(); await cargar(); return true; } catch (e) { setError(e.message); return false; }
  }
  const hacer = (ruta, body) => intentar(() => api(`/tickets/${id}/${ruta}`, body));

  async function responder(e) {
    e.preventDefault();
    if (await hacer('mensajes', { texto })) setTexto('');
  }
  function adjuntar(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const q = new URLSearchParams({ id: crypto.randomUUID(), mensaje: crypto.randomUUID(), nombre: f.name });
    intentar(() => subir(`/tickets/${id}/archivos?${q}`, f));
  }
  async function resolver(e) {
    e.preventDefault();
    if (await hacer('accion', { accion: 'resolver', ...cierre })) setFormulario(null);
  }

  async function anotar(e) {
    e.preventDefault();
    if (await hacer('accion', { accion: formulario, ...nota })) {
      setFormulario(null);
      setNota({ motivo: '', intentado: '', decision: '', pregunta: '', a: '' });
    }
  }
  const area = (campo, etiqueta) => (
    <textarea aria-label={etiqueta} placeholder={etiqueta} rows={3} required minLength={10} maxLength={1000} value={nota[campo]} onChange={(e) => setNota({ ...nota, [campo]: e.target.value })} />
  );

  const t = d?.ticket;
  const acciones = t ? accionesPara(t, rol) : [];
  const atiendo = !!t && puedeAtender(rol, t.nivel);
  const delNivel = (n) => equipo.filter((u) => u.nivel === n);
  const opciones = (n) => delNivel(n).map((u) => <option key={u.id} value={u.id} disabled={!sePuedeAsignar(u)}>{opcion(u)}</option>);
  const datos = t && [
    ['Solicitante', t.usuario], ['Área', t.area], ['Correo', t.correo, true], ['Categoría', t.categoria],
    ['Atiende', t.resuelto_por_bot ? 'Asistente virtual' : t.asignado ?? 'Sin asignar'], ['Reportado', fecha(t.creado)],
    t.visita && ['Visita en sitio', fecha(t.visita)], t.cerrado && ['Cerrado', fecha(t.cerrado)],
    t.calificacion && ['Calificación', `${t.calificacion} de 5`],
    t.diagnostico && ['Diagnóstico', t.diagnostico, true], t.solucion && ['Trabajo realizado', t.solucion, true],
    t.decision && ['Decisión de Subdirección', t.decision, true]
  ].filter(Boolean);

  return (
    <div className="velo" onClick={alCerrar}>
      <div className="tk" role="dialog" aria-modal="true" aria-label="Detalle del ticket" onClick={(e) => e.stopPropagation()}>
        <header className="tk-cab">
          <span className="tk-avatar" aria-hidden="true">{iniciales(t?.usuario)}</span>
          <div className="tk-titulo">
            <h2>{t ? `${t.folio} · ${t.categoria}` : 'Cargando…'}</h2>
            {t && <p>{t.usuario} · {t.area}</p>}
          </div>
          {t && (
            <div className="tk-pills">
              <span className={`pill ${ESTADOS[t.estado].tono}`}>{ESTADOS[t.estado].etiqueta}</span>
              <span className={`pill ${t.prioridad === 'alta' || t.prioridad === 'critica' ? 'warn' : 'mut'}`}>Prioridad {t.prioridad}</span>
            </div>
          )}
          <button className="tk-cerrar" onClick={alCerrar} aria-label="Cerrar"><X size={17} /></button>
        </header>
        {error && <div className="error tk-error" role="alert">{error}</div>}
        {t && <>
          <ol className="tk-niveles" aria-label="Nivel de atención">
            {[1, 2, 3].map((n) => (
              <li key={n} className={n === t.nivel ? 'actual' : n <= t.nivel_max ? 'paso-por' : ''} aria-current={n === t.nivel ? 'step' : undefined}>
                <b>{n < t.nivel ? <Check size={13} /> : n}</b><span>{NIVELES[n]}</span>
              </li>
            ))}
          </ol>
          <div className="tk-pestanas" role="tablist">
            <button role="tab" aria-selected={pestana === 'chat'} onClick={() => setPestana('chat')}>Conversación</button>
            <button role="tab" aria-selected={pestana === 'datos'} onClick={() => setPestana('datos')}>Detalles y acciones</button>
          </div>
          <div className={`tk-cuerpo ver-${pestana}`}>
            <section className="tk-chat" aria-label="Conversación">
              <div className="mensajes" ref={lista}>
                {d.mensajes.map((m, i) => (
                  <Fragment key={m.id}>
                    {(i === 0 || dia(m.creado) !== dia(d.mensajes[i - 1].creado)) && <div className="tk-dia">{dia(m.creado)}</div>}
                    <div className={`msg ${m.autor}`}>
                      {m.autor !== 'sistema' && <b>{m.nombre ?? (m.autor === 'bot' ? 'Asistente virtual' : t.usuario)}</b>}
                      {m.archivo_id ? <Adjunto m={m} onError={setError} /> : <span>{m.texto}</span>}
                      {m.autor !== 'sistema' && <time>{hora(m.creado)}{(m.autor === 'agente' || m.autor === 'tecnico') && <Palomitas m={m} />}</time>}
                    </div>
                  </Fragment>
                ))}
                {teclea && <div className="msg escribe" aria-label={`${teclea.nombre} está escribiendo`}><i /><i /><i /></div>}
              </div>
              {estaAbierto(t.estado) && !atiendo && <div className="consulta">El caso está en {NIVELES[t.nivel]}. Puedes consultarlo, pero no responder.</div>}
              {t.estado === 'esperando_usuario' && (
                <div className="tk-espera" role="status">
                  <Clock size={16} />
                  <div><b>Esperando respuesta · {duracion(Date.now() - t.actualizado)}</b><span>{t.pregunta}</span></div>
                </div>
              )}
              {estaAbierto(t.estado) && atiendo && (
                <div className="tk-redactar">
                  {teclea && <small className="mut">{teclea.nombre} está escribiendo…</small>}
                  <div className="tk-rapidas">{RAPIDAS.map((r) => <button key={r} onClick={() => setTexto(r)} title={r}>{r}</button>)}</div>
                  <form onSubmit={responder}>
                    <label className="btn clip" aria-label="Adjuntar archivo"><Paperclip size={18} /><input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.csv,.docx,.xlsx" onChange={adjuntar} /></label>
                    <textarea id="respuesta" aria-label="Respuesta" placeholder="Responder al usuario" rows={1} value={texto} maxLength={2000}
                      onChange={(e) => { setTexto(e.target.value); avisarEscribiendo(id); }}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (texto.trim()) e.target.form.requestSubmit(); } }} />
                    <button className="btn p" aria-label="Enviar" disabled={!texto.trim()}><SendHorizontal size={18} /></button>
                  </form>
                </div>
              )}
            </section>
            <div className="tk-lado">
              {(acciones.length > 0 || t.estado === 'finalizado' || (atiendo && EN_ATENCION.includes(t.estado))) && (
                <section className="tk-bloque">
                  <h4>Acciones</h4>
                  {t.estado === 'finalizado' && <button className="btn p" onClick={() => intentar(async () => guardarComo(await bajarBlob(`/tickets/${id}/pdf`), `${t.folio}.pdf`))}><FileDown size={16} />Descargar reporte PDF</button>}
              {acciones.map((a) => {
                if (a.id === 'programar_visita') return (
                  <div key={a.id} className="grupo">
                    <input id="visita" type="datetime-local" aria-label="Fecha de visita" value={visita} onChange={(e) => setVisita(e.target.value)} />
                    <button className="btn" disabled={!visita} onClick={() => hacer('accion', { accion: a.id, visita: new Date(visita).toISOString() })}>{a.texto}</button>
                  </div>
                );
                if (a.id === 'pedir_info') return formulario === a.id ? (
                  <form key={a.id} className="grupo paso" onSubmit={anotar}>
                    <b>¿Qué necesitas saber?</b>
                    <div className="tk-rapidas">{PREGUNTAS.map((p) => <button type="button" key={p} onClick={() => setNota((n) => ({ ...n, pregunta: p }))}>{p}</button>)}</div>
                    <textarea aria-label="Pregunta para el usuario" placeholder="Escribe tu pregunta" rows={3} required autoFocus minLength={5} maxLength={500} value={nota.pregunta} onChange={(e) => setNota({ ...nota, pregunta: e.target.value })} />
                    <small className="mut">Se envía al chat y le llega una notificación.</small>
                    <button className="btn p">Enviar pregunta</button>
                    <button type="button" className="btn" onClick={() => setFormulario(null)}>Cancelar</button>
                  </form>
                ) : <button key={a.id} className="btn p" onClick={() => { setFormulario(a.id); setPestana('datos'); }}>{a.texto}</button>;
                if (a.salto || a.id === 'decidir') {
                  const titulo = a.salto ? `${a.texto} a ${NIVELES[t.nivel + a.salto]}` : a.texto;
                  return formulario === a.id ? (
                    <form key={a.id} className="grupo paso" onSubmit={anotar}>
                      <b>{titulo}</b>
                      {a.salto ? area('motivo', a.salto > 0 ? '¿Por qué se escala?' : '¿Por qué se devuelve?') : area('decision', 'Decisión (el usuario la verá)')}
                      {a.salto > 0 && area('intentado', '¿Qué ya se intentó?')}
                      {a.salto && (
                        <select aria-label="Asignar a" value={nota.a} onChange={(e) => setNota({ ...nota, a: e.target.value })}>
                          <option value="">Asignar automáticamente (recomendado)</option>
                          {opciones(t.nivel + a.salto)}
                        </select>
                      )}
                      {a.salto && <small className="mut">Queda registrado en el reporte PDF.</small>}
                      <button className="btn p">Confirmar</button>
                      <button type="button" className="btn" onClick={() => setFormulario(null)}>Cancelar</button>
                    </form>
                  ) : <button key={a.id} className={`btn ${a.salto > 0 ? 'escalar' : ''}`} onClick={() => { setFormulario(a.id); setNota((n) => ({ ...n, a: '' })); }}>{titulo}</button>;
                }
                if (a.id === 'resolver') return formulario === 'resolver' ? (
                  <form key={a.id} className="grupo" onSubmit={resolver}>
                    <textarea id="diagnostico" aria-label="Diagnóstico" placeholder="Diagnóstico: ¿qué fallaba?" rows={2} value={cierre.diagnostico} onChange={(e) => setCierre({ ...cierre, diagnostico: e.target.value })} />
                    <textarea id="solucion" aria-label="Trabajo realizado" placeholder="Trabajo realizado (aparece en el PDF)" rows={4} required minLength={10} value={cierre.solucion} onChange={(e) => setCierre({ ...cierre, solucion: e.target.value })} />
                    <button className="btn p">Guardar y resolver</button>
                  </form>
                ) : <button key={a.id} className="btn p" onClick={() => setFormulario('resolver')}>{a.texto}</button>;
                return <button key={a.id} className={`btn ${a.id === 'cancelar' ? 'peligro' : 'p'}`} onClick={() => hacer('accion', { accion: a.id })}>{a.texto}</button>;
              })}
              {atiendo && EN_ATENCION.includes(t.estado) && (
                <select aria-label="Reasignar a un compañero" value="" onChange={(e) => hacer('asignar', { a: Number(e.target.value) })}>
                  <option value="" disabled>Reasignar a un compañero…</option>
                  {opciones(t.nivel)}
                </select>
              )}
                </section>
              )}
              <section className="tk-bloque">
                <h4>Información</h4>
                <dl>{datos.map(([k, v, ancho]) => <div key={k} className={ancho ? 'ancho' : ''}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
              </section>
              {d.escalamientos.length > 0 && (
                <section className="tk-bloque">
                  <h4>Escalamientos</h4>
                  <ol className="tk-linea">{d.escalamientos.map((e, i) => (
                    <li key={i}>
                      <b>{NIVELES[e.de]} → {NIVELES[e.a]}</b>
                      <span>{e.motivo}</span>
                      {e.intentado && <span>Se intentó: {e.intentado}</span>}
                      <small>{e.actor} · {fecha(e.creado)}</small>
                    </li>
                  ))}</ol>
                </section>
              )}
              <section className="tk-bloque">
                <h4>Historial</h4>
                <ol className="tk-linea">{d.historial.map((h, i) => <li key={i}><b>{ESTADOS[h.estado].etiqueta}</b><small>{h.actor} · {fecha(h.creado)}</small></li>)}</ol>
              </section>
            </div>
          </div>
        </>}
      </div>
    </div>
  );
}
