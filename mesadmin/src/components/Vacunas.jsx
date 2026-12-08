import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apruebaVacunas } from '@mesabot/shared';
import { api } from '../lib/api.js';

const ESTADO = { propuesta: ['Por aprobar', 'warn'], activa: ['Activa', 'ok'], retirada: ['Retirada', 'mut'] };
const ORDEN = { propuesta: 0, activa: 1, retirada: 2 };

export default function Vacunas({ rol, cambios, alAbrir }) {
  const [lista, setLista] = useState(null);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const cargar = () => api('/vacunas').then(setLista).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, [cambios]);
  const puede = apruebaVacunas(rol);

  async function guardar(v, datos) {
    setError('');
    try { await api(`/vacunas/${v.id}`, datos); setEdit(null); await cargar(); } catch (e) { setError(e.message); }
  }
  if (!lista) return error ? <div className="error" role="alert">{error}</div> : <p className="mut">Cargando…</p>;

  const cifras = [
    ['Activas', lista.filter((v) => v.estado === 'activa').length],
    ['Por aprobar', lista.filter((v) => v.estado === 'propuesta').length],
    ['Casos resueltos sin agente', lista.reduce((n, v) => n + v.funciono, 0)]
  ];
  return (
    <>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="vac-cifras">{cifras.map(([k, n]) => <div key={k} className="tarjeta"><b>{n}</b><span>{k}</span></div>)}</div>
      {!lista.length && (
        <div className="tarjeta vac-vacio"><ShieldCheck size={28} /><b>Todavía no hay vacunas</b><p className="mut">Al resolver un caso, usa «Crear vacuna» en su detalle.</p></div>
      )}
      <div className="vac-lista">
        {[...lista].sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado]).map((v) => (
          <article key={v.id} className="tarjeta">
            <div className="vac-cab"><span className="mut">{v.categoria}</span><span className={`pill ${ESTADO[v.estado][1]}`}>{ESTADO[v.estado][0]}</span></div>
            {edit?.id === v.id ? (
              <form onSubmit={(e) => { e.preventDefault(); guardar(v, { titulo: edit.titulo, pasos: edit.pasos }); }}>
                <input aria-label="Problema" value={edit.titulo} minLength={8} maxLength={90} required onChange={(e) => setEdit({ ...edit, titulo: e.target.value })} />
                <textarea aria-label="Pasos" rows={5} value={edit.pasos} minLength={15} maxLength={1000} required onChange={(e) => setEdit({ ...edit, pasos: e.target.value })} />
                <div className="vac-botones"><button className="btn p">Guardar</button><button type="button" className="btn" onClick={() => setEdit(null)}>Cancelar</button></div>
              </form>
            ) : <>
              <h3>{v.titulo}</h3>
              <p className="vac-pasos">{v.pasos}</p>
              <small className="mut">Propuso {v.autor} · funcionó {v.funciono} · no funcionó {v.fallo}</small>
              <div className="vac-botones">
                {puede && v.estado !== 'activa' && <button className="btn p" onClick={() => guardar(v, { estado: 'activa' })}>{v.estado === 'propuesta' ? 'Aprobar y publicar' : 'Reactivar'}</button>}
                {puede && <button className="btn" onClick={() => setEdit(v)}>Corregir</button>}
                {puede && v.estado !== 'retirada' && <button className="btn peligro" onClick={() => guardar(v, { estado: 'retirada' })}>{v.estado === 'propuesta' ? 'Descartar' : 'Retirar'}</button>}
                <button className="btn" onClick={() => alAbrir(v.ticket_id)}>Ver caso</button>
              </div>
            </>}
          </article>
        ))}
      </div>
    </>
  );
}
