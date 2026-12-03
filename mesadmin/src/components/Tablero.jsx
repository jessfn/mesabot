import { useState } from 'react';
import { ESTADOS, estaAbierto } from '@mesabot/shared';

const COLUMNAS = [
  ['En cola', ['en_cola']],
  ['En revisión', ['en_revision', 'esperando_usuario']],
  ['Soporte en sitio', ['visita_programada', 'en_reparacion']],
  ['Por confirmar', ['por_confirmar']],
  ['Cerrados', ['finalizado', 'cancelado']]
];

export default function Tablero({ tickets, alAbrir }) {
  const [buscar, setBuscar] = useState('');
  const q = buscar.trim().toLowerCase();
  const filtrados = tickets.filter((t) => `${t.folio} ${t.usuario} ${t.area} ${t.categoria}`.toLowerCase().includes(q));
  const finalizados = tickets.filter((t) => t.estado === 'finalizado');
  const notas = tickets.filter((t) => t.calificacion);
  const indicadores = [
    ['Abiertos', tickets.filter((t) => estaAbierto(t.estado)).length],
    ['En cola', tickets.filter((t) => t.estado === 'en_cola').length],
    ['Resueltos por bot', finalizados.length ? `${Math.round((finalizados.filter((t) => t.resuelto_por_bot).length / finalizados.length) * 100)}%` : '—'],
    ['Calificación', notas.length ? (notas.reduce((s, t) => s + t.calificacion, 0) / notas.length).toFixed(1) : '—']
  ];
  return (
    <>
      <div className="indicadores">{indicadores.map(([n, v]) => <div key={n} className="tarjeta"><b>{v}</b><span className="mut">{n}</span></div>)}</div>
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
                  <span className={`pill ${ESTADOS[t.estado].tono}`}>{t.resuelto_por_bot ? 'Resuelto por bot' : ESTADOS[t.estado].etiqueta}</span>
                </button>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
