import { Fragment } from 'react';
import { Check, CheckCheck, Clock } from 'lucide-react';
import Adjunto from './Adjunto.jsx';

const hora = (ms) => new Date(ms).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

export default function Burbujas({ mensajes, enLinea, antes = {} }) {
  const burbuja = (m) => (m.autor === 'sistema'
    ? <div className="separador">{m.texto}</div>
    : (
      <div className={`burbuja ${m.autor === 'usuario' ? 'mia' : ''}`}>
        {m.nombre && <b>{m.nombre}</b>}
        {m.archivo_id ? <Adjunto m={m} /> : <span>{m.texto}</span>}
        {m.error && <span className="error">No se envió: {m.error}</span>}
        <time>{hora(m.creado)}{m.autor === 'usuario' && (
          m.leido ? <span className="visto"><CheckCheck size={16} strokeWidth={3} />Visto</span>
            : !m.pendiente ? <CheckCheck size={14} aria-label="Enviado, sin leer" />
              : enLinea ? <Check size={14} aria-label="Guardado" /> : <Clock size={13} aria-label="Pendiente" />
        )}</time>
      </div>
    ));
  return mensajes.map((m) => <Fragment key={m.id}>{antes[m.id]}{burbuja(m)}</Fragment>);
}
