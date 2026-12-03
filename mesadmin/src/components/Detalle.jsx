import { useEffect, useState } from 'react';
import { SendHorizontal, X } from 'lucide-react';
import { ESTADOS, accionesPara, estaAbierto } from '@mesabot/shared';
import { api } from '../lib/api.js';

const fecha = (v) => new Date(v).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });

export default function Detalle({ id, rol, revision, alCerrar }) {
  const [d, setD] = useState(null);
  const [texto, setTexto] = useState('');
  const [visita, setVisita] = useState('');
  const [error, setError] = useState('');

  const cargar = () => api(`/tickets/${id}`).then(setD).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, [id, revision]);

  async function hacer(ruta, body) {
    setError('');
    try {
      await api(`/tickets/${id}/${ruta}`, body);
      await cargar();
      return true;
    } catch (e) { setError(e.message); return false; }
  }

  async function responder(e) {
    e.preventDefault();
    if (await hacer('mensajes', { texto })) setTexto('');
  }

  const t = d?.ticket;
  const acciones = t ? accionesPara(t.estado, rol) : [];
  return (
    <div className="velo" onClick={alCerrar}>
      <div className="detalle" role="dialog" aria-modal="true" aria-label="Detalle del ticket" onClick={(e) => e.stopPropagation()}>
        <div className="encabezado">
          <div><b>{t?.folio ?? 'Cargando…'}</b>{t && <span className="mut"> · {t.usuario} · {t.area} · {t.categoria}</span>}</div>
          <button className="btn" onClick={alCerrar} aria-label="Cerrar"><X size={18} /></button>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        {t && (
          <div className="cuerpo">
            <div className="conversacion">
              <div className="mensajes">
                {d.mensajes.map((m) => (
                  <div key={m.id} className={`msg ${m.autor}`}>
                    {m.autor !== 'sistema' && <b>{m.nombre ?? (m.autor === 'bot' ? 'Bot' : t.usuario)}</b>}
                    <span>{m.texto}</span>
                  </div>
                ))}
              </div>
              {estaAbierto(t.estado) && (
                <form onSubmit={responder}>
                  <input id="respuesta" aria-label="Respuesta" placeholder="Responder al usuario" value={texto} maxLength={2000} onChange={(e) => setTexto(e.target.value)} />
                  <button className="btn p" aria-label="Enviar" disabled={!texto.trim()}><SendHorizontal size={18} /></button>
                </form>
              )}
            </div>
            <aside>
              <span className={`pill ${ESTADOS[t.estado].tono}`}>{ESTADOS[t.estado].etiqueta}</span>
              <div className="mut">Prioridad: {t.prioridad}<br />Asignado: {t.asignado ?? 'nadie'}{t.visita && <><br />Visita: {fecha(t.visita)}</>}{t.calificacion && <><br />Calificación: {t.calificacion}/5</>}</div>
              {acciones.map((a) => a.id === 'programar_visita' ? (
                <div key={a.id} className="grupo">
                  <input id="visita" type="datetime-local" aria-label="Fecha de visita" value={visita} onChange={(e) => setVisita(e.target.value)} />
                  <button className="btn" disabled={!visita} onClick={() => hacer('accion', { accion: a.id, visita: new Date(visita).toISOString() })}>{a.texto}</button>
                </div>
              ) : (
                <button key={a.id} className={`btn ${a.id === 'cancelar' ? 'peligro' : 'p'}`} onClick={() => hacer('accion', { accion: a.id })}>{a.texto}</button>
              ))}
              <h4>Historial</h4>
              <ol>{d.historial.map((h, i) => <li key={i}>{ESTADOS[h.estado].etiqueta}<br /><small className="mut">{h.actor} · {fecha(h.creado)}</small></li>)}</ol>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
