import { EN_ATENCION, MAX_CASOS, NIVELES } from '@mesabot/shared';
import { situacion } from '../lib/equipo.js';

export default function Equipo({ equipo, tickets, yo, alAbrir }) {
  return (
    <div className="equipo">
      {[1, 2, 3].map((n) => {
        const gente = equipo.filter((u) => u.nivel === n);
        const sinAsignar = tickets.filter((t) => t.nivel === n && t.estado === 'en_cola' && !t.asignado_id);
        return (
          <section key={n}>
            <h3><span className={`pill nivel n${n}`}>N{n}</span>{NIVELES[n]}{sinAsignar.length > 0 && <span className="pill tarde">{sinAsignar.length} sin asignar</span>}</h3>
            {!gente.length && <p className="mut vacio">Aún no hay cuentas en este nivel.</p>}
            {gente.map((u) => {
              const [clase, texto] = situacion(u);
              return (
                <article key={u.id} className="tarjeta persona">
                  <div><i className={`punto ${clase}`} /><b>{u.nombre}{u.id === yo && ' (tú)'}</b><small className="mut">{texto}</small></div>
                  <div className="carga" role="meter" aria-label="Casos activos" aria-valuenow={u.carga} aria-valuemin={0} aria-valuemax={MAX_CASOS}>
                    <span><u style={{ width: `${Math.min(u.carga / MAX_CASOS, 1) * 100}%` }} /></span><small>{u.carga} de {MAX_CASOS}</small>
                  </div>
                  <div className="casos">
                    {tickets.filter((t) => t.asignado_id === u.id && EN_ATENCION.includes(t.estado)).map((t) => (
                      <button key={t.id} onClick={() => alAbrir(t.id)} title={`${t.usuario} · ${t.categoria}`}>{t.folio}</button>
                    ))}
                  </div>
                </article>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
