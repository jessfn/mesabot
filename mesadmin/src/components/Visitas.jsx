import { CalendarClock } from 'lucide-react';
import { ESTADOS, estaAbierto } from '@mesabot/shared';
import { fecha } from '../lib/formato.js';

export default function Visitas({ tickets, alAbrir }) {
  const lista = tickets.filter((t) => t.visita && t.nivel === 2 && estaAbierto(t.estado)).sort((a, b) => a.visita.localeCompare(b.visita));
  if (!lista.length) return <div className="tarjeta"><p className="mut">No hay visitas pendientes.</p></div>;
  return (
    <div className="agenda">
      {lista.map((t) => (
        <button key={t.id} className="tarjeta visita" onClick={() => alAbrir(t.id)}>
          <CalendarClock size={26} />
          <span><b>{fecha(t.visita)}</b><span>{t.folio} · {t.categoria}</span><small className="mut">{t.usuario} · {t.area}</small></span>
          <span className={`pill ${ESTADOS[t.estado].tono}`}>{ESTADOS[t.estado].etiqueta}</span>
        </button>
      ))}
    </div>
  );
}
