import { useState } from 'react';
import { ChevronRight, FileDown, MessageSquareText, Share2, Ticket } from 'lucide-react';
import Burbujas from './Burbujas.jsx';
import { useLectura } from '../lib/lectura.js';
import { ESTADOS, estaAbierto } from '@mesabot/shared';
import { blobDePdf, descargar } from '../lib/archivos.js';
import { folioDe } from '../lib/conversacion.js';

const fecha = (v) => new Date(v).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

export default function MisTickets({ tickets, mensajes, abrir, inicial }) {
  const [pestana, setPestana] = useState(inicial);
  const [viendo, setViendo] = useState(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState('');
  const curso = tickets.filter((t) => estaAbierto(t.estado));
  const cerrados = tickets.filter((t) => !estaAbierto(t.estado));
  useLectura(mensajes.filter((m) => m.ticket_id === viendo), !!viendo);
  const lista = [...(pestana === 'curso' ? curso : cerrados)].reverse();

  async function pdf(t, compartir) {
    setError('');
    setOcupado(t.id);
    try {
      const blob = await blobDePdf(t);
      const archivo = new File([blob], `${t.folio}.pdf`, { type: 'application/pdf' });
      if (compartir && navigator.canShare?.({ files: [archivo] })) await navigator.share({ files: [archivo], title: t.folio });
      else descargar(blob, archivo.name);
    } catch (e) { if (e.name !== 'AbortError') setError(e.message); }
    setOcupado('');
  }

  return (
    <div className="lista">
      <div className="segmentos" role="tablist">
        <button role="tab" aria-selected={pestana === 'curso'} onClick={() => setPestana('curso')}>En curso ({curso.length})</button>
        <button role="tab" aria-selected={pestana === 'historial'} onClick={() => setPestana('historial')}>Historial ({cerrados.length})</button>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      {!lista.length && <div className="vacio"><Ticket size={40} /><p>{pestana === 'curso' ? 'No tienes solicitudes en curso.' : 'Aquí aparecerán tus reportes en PDF.'}</p></div>}
      {lista.map((t) => (
        <article key={t.id} className="ficha">
          <div className="ficha-cab"><b>{folioDe(t)}</b><span className={`pill ${ESTADOS[t.estado].tono}`}>{ESTADOS[t.estado].etiqueta}</span></div>
          <div>{t.categoria}</div>
          <small className="mut">Reportado {fecha(t.creado)}{t.cerrado && <><br />Cerrado {fecha(t.cerrado)}</>}<br />{t.resuelto_por_bot ? 'Resuelto con el asistente' : t.asignado ? `Atendió: ${t.asignado}` : 'Sin asignar'}</small>
          {t.solucion && <p className="solucion">{t.solucion}</p>}
          {!estaAbierto(t.estado) && (
            <button className="ver" aria-expanded={viendo === t.id} onClick={() => setViendo(viendo === t.id ? null : t.id)}><MessageSquareText size={14} />{viendo === t.id ? 'Ocultar conversación' : 'Ver conversación'}</button>
          )}
          {viendo === t.id && <div className="mensajes pasada"><Burbujas mensajes={mensajes.filter((m) => m.ticket_id === t.id)} enLinea /></div>}
          <div className="ficha-pie">
            {estaAbierto(t.estado) && <button className="btn p" onClick={() => abrir(t.id)}>Abrir chat<ChevronRight size={16} /></button>}
            {t.estado === 'finalizado' && (t.folio ? <>
              <button className="btn p" disabled={ocupado === t.id} onClick={() => pdf(t)}><FileDown size={16} />{ocupado === t.id ? 'Preparando…' : 'Descargar PDF'}</button>
              <button className="btn" disabled={ocupado === t.id} onClick={() => pdf(t, true)} aria-label="Compartir PDF"><Share2 size={16} /></button>
            </> : <small className="mut">El PDF se genera al sincronizar.</small>)}
          </div>
        </article>
      ))}
    </div>
  );
}
