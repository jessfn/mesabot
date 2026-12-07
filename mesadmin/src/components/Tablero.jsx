import { useEffect, useState } from 'react';
import { ESPERA_LARGA, ESTADOS, NIVELES, NIVEL_DE } from '@mesabot/shared';
import { duracion } from '../lib/formato.js';

const COLUMNAS = [
  ['En cola', ['en_cola']],
  ['En revisión', ['en_revision', 'esperando_usuario']],
  ['Soporte en sitio', ['visita_programada', 'en_reparacion']],
  ['Por confirmar', ['por_confirmar']]
];

export default function Tablero({ rol, yo, tickets, alAbrir, escribiendo }) {
  const [buscar, setBuscar] = useState('');
  const [nivel, setNivel] = useState(NIVEL_DE[rol] ?? 0); // 0 = todos
  const [mios, setMios] = useState(false);
  const [ahora, setAhora] = useState(Date.now);
  useEffect(() => { const r = setInterval(() => setAhora(Date.now()), 60_000); return () => clearInterval(r); }, []);
  const q = buscar.trim().toLowerCase();
  const filtrados = tickets.filter((t) => (!nivel || t.nivel === nivel) && (!mios || t.asignado_id === yo) && `${t.folio} ${t.usuario} ${t.area} ${t.categoria}`.toLowerCase().includes(q));
  return (
    <>
      <div className="barra-tickets">
        <input id="buscar" className="buscar" aria-label="Buscar tickets" placeholder="Buscar por folio, persona, área o categoría" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        {rol !== 'admin' && <label className="mios"><input type="checkbox" checked={mios} onChange={(e) => setMios(e.target.checked)} />Solo mis casos</label>}
        <div className="niveles" role="group" aria-label="Nivel de atención">
          {[0, 1, 2, 3].map((n) => <button key={n} aria-pressed={nivel === n} onClick={() => setNivel(n)}>{n ? `N${n} · ${NIVELES[n]}` : 'Todos'}</button>)}
        </div>
      </div>
      <div className="columnas">
        {COLUMNAS.map(([nombre, estados]) => {
          const lista = filtrados.filter((t) => estados.includes(t.estado));
          return (
            <section key={nombre}>
              <h3>{nombre} <span className="mut">{lista.length}</span></h3>
              {!lista.length && <p className="mut vacio">Sin tickets</p>}
              {lista.map((t) => (
                <button key={t.id} className="tarjeta ticket" onClick={() => alAbrir(t.id)}>
                  <span><b>{t.folio}</b> <span className={`pill nivel n${t.nivel}`} title={NIVELES[t.nivel]}>N{t.nivel}</span> <span className={`pill ${t.prioridad === 'alta' || t.prioridad === 'critica' ? 'warn' : 'mut'}`}>{t.prioridad}</span></span>
                  <span>{t.categoria}</span>
                  <small className="mut">{t.usuario} · {t.area}</small>
                  <small className={`atiende ${t.asignado_id === yo ? 'yo' : ''}`}>{t.asignado_id === yo ? 'Asignado a ti' : t.asignado ?? 'Sin asignar'}</small>
                  {t.estado === 'en_cola' && ahora - t.actualizado > ESPERA_LARGA && <span className="pill tarde">Sin atender · {duracion(ahora - t.actualizado)}</span>}
                  {t.respondio && <span className="pill ok">Respondió · revisar</span>}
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
