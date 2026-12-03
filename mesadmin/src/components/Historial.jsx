import { useState } from 'react';
import { Download, Eye, FileDown } from 'lucide-react';
import { ESTADOS, estaAbierto } from '@mesabot/shared';
import { bajarBlob, guardarComo } from '../lib/api.js';
import { csv, duracion, fecha } from '../lib/formato.js';

export default function Historial({ tickets, alAbrir }) {
  const [f, setF] = useState({ q: '', categoria: '', desde: '', hasta: '' });
  const [error, setError] = useState('');
  const cambiar = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const cerrados = tickets.filter((t) => !estaAbierto(t.estado));
  const lista = cerrados.filter((t) =>
    `${t.folio} ${t.usuario} ${t.area} ${t.asignado ?? ''}`.toLowerCase().includes(f.q.toLowerCase()) &&
    (!f.categoria || t.categoria === f.categoria) &&
    (!f.desde || t.cerrado >= new Date(`${f.desde}T00:00`).getTime()) &&
    (!f.hasta || t.cerrado <= new Date(`${f.hasta}T23:59:59`).getTime()));
  const atendio = (t) => (t.resuelto_por_bot ? 'Asistente virtual' : t.asignado ?? '—');

  const pdf = (t) => bajarBlob(`/tickets/${t.id}/pdf`).then((b) => guardarComo(b, `${t.folio}.pdf`)).catch((e) => setError(e.message));
  const exportar = () => guardarComo(new Blob([csv([
    ['Folio', 'Estado', 'Solicitante', 'Área', 'Categoría', 'Atendió', 'Creado', 'Cerrado', 'Duración', 'Calificación', 'Trabajo realizado'],
    ...lista.map((t) => [t.folio, ESTADOS[t.estado].etiqueta, t.usuario, t.area, t.categoria, atendio(t), fecha(t.creado), fecha(t.cerrado), duracion(t.cerrado - t.creado), t.calificacion, t.solucion])
  ])], { type: 'text/csv;charset=utf-8' }), 'historial-tickets.csv');

  return (
    <>
      <div className="filtros">
        <input id="f-q" aria-label="Buscar" placeholder="Folio, persona, área o agente" value={f.q} onChange={cambiar('q')} />
        <select id="f-cat" aria-label="Categoría" value={f.categoria} onChange={cambiar('categoria')}>
          <option value="">Todas las categorías</option>
          {[...new Set(cerrados.map((t) => t.categoria))].map((c) => <option key={c}>{c}</option>)}
        </select>
        <input id="f-desde" type="date" aria-label="Cerrado desde" value={f.desde} onChange={cambiar('desde')} />
        <input id="f-hasta" type="date" aria-label="Cerrado hasta" value={f.hasta} onChange={cambiar('hasta')} />
        <button className="btn" onClick={exportar} disabled={!lista.length}><Download size={16} />Excel (CSV)</button>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="tabla tarjeta">
        <table>
          <thead><tr><th>Folio</th><th>Solicitante</th><th>Categoría</th><th>Atendió</th><th>Cerrado</th><th>Duración</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            {lista.map((t) => (
              <tr key={t.id}>
                <td><b>{t.folio}</b></td><td>{t.usuario}<small>{t.area}</small></td><td>{t.categoria}</td><td>{atendio(t)}</td>
                <td>{fecha(t.cerrado)}</td><td>{duracion(t.cerrado - t.creado)}</td>
                <td><span className={`pill ${ESTADOS[t.estado].tono}`}>{ESTADOS[t.estado].etiqueta}</span></td>
                <td className="botones">
                  <button className="btn" onClick={() => alAbrir(t.id)} aria-label={`Ver ${t.folio}`}><Eye size={16} /></button>
                  {t.estado === 'finalizado' && <button className="btn p" onClick={() => pdf(t)}><FileDown size={16} />PDF</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!lista.length && <p className="mut">No hay tickets cerrados con esos filtros.</p>}
      </div>
    </>
  );
}
