import { useState } from 'react';
import { ESTADOS } from '@mesabot/shared';

const COLUMNAS = [
  ['En cola', ['en_cola']],
  ['En revisión', ['en_revision', 'esperando_usuario']],
  ['Soporte en sitio', ['visita_programada', 'en_reparacion']],
  ['Por confirmar', ['por_confirmar']]
];

export default function Tablero({ tickets, alAbrir, escribiendo }) {
  const [buscar, setBuscar] = useState('');
  const q = buscar.trim().toLowerCase();
  const filtrados = tickets.filter((t) => `${t.folio} ${t.usuario} ${t.area} ${t.categoria}`.toLowerCase().includes(q));
  return (
    <>
      <input id="buscar" className="buscar" aria-label="Buscar tickets" placeholder="Buscar por folio, persona, área o categoría" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      <div className="columnas">
        {COLUMNAS.map(([nombre, estados]) => {
          const lista = filtrados.filter((t) => estados.includes(t.estado));
          return (
            <section key={nombre}>
              <h3>{nombre} <span className="mut">{lista.length}</span></h3>
              {!lista.length && <p className="mut vacio">Sin tickets</p>}
              {lista.map((t) => (
                <button key={t.id} className="tarjeta ticket" onClick={() => alAbrir(t.id)}>
                  <span><b>{t.folio}</b> <span className={`pill ${t.prioridad === 'alta' || t.prioridad === 'critica' ? 'warn' : 'mut'}`}>{t.prioridad}</span></span>
                  <span>{t.categoria}</span>
                  <small className="mut">{t.usuario} · {t.area}</small>
                  {escribiendo?.ticketId === t.id ? <span className="pill ok">escribiendo…</span> : <span className={`pill ${ESTADOS[t.estado].tono}`}>{ESTADOS[t.estado].etiqueta}</span>}
                </button>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
