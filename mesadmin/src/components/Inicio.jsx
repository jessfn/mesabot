import { Bot, CheckCircle2, Clock, Inbox, Star, Timer } from 'lucide-react';
import { estaAbierto } from '@mesabot/shared';
import { duracion } from '../lib/formato.js';

function Barras({ titulo, datos }) {
  const orden = Object.entries(datos).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const max = orden[0]?.[1] || 1;
  return (
    <section className="tarjeta">
      <h3>{titulo}</h3>
      {!orden.length && <p className="mut">Sin datos todavía.</p>}
      {orden.map(([n, v]) => <div key={n} className="barra"><span>{n}</span><div><i style={{ width: `${(v / max) * 100}%` }} /></div><b>{v}</b></div>)}
    </section>
  );
}
const contar = (lista, llave) => lista.reduce((a, t) => { const k = llave(t); if (k) a[k] = (a[k] || 0) + 1; return a; }, {});

export default function Inicio({ tickets, ir }) {
  const cerrados = tickets.filter((t) => t.estado === 'finalizado');
  const notas = tickets.filter((t) => t.calificacion);
  const humanos = cerrados.filter((t) => !t.resuelto_por_bot && t.cerrado);
  const cifras = [
    ['Abiertos', tickets.filter((t) => estaAbierto(t.estado)).length, Inbox, 'tickets'],
    ['En cola', tickets.filter((t) => t.estado === 'en_cola').length, Clock, 'tickets'],
    ['Finalizados', cerrados.length, CheckCircle2, 'historial'],
    ['Resueltos por bot', cerrados.length ? `${Math.round((cerrados.filter((t) => t.resuelto_por_bot).length / cerrados.length) * 100)}%` : '—', Bot, 'historial'],
    ['Tiempo promedio', humanos.length ? duracion(humanos.reduce((s, t) => s + t.cerrado - t.creado, 0) / humanos.length) : '—', Timer, 'historial'],
    ['Calificación', notas.length ? (notas.reduce((s, t) => s + t.calificacion, 0) / notas.length).toFixed(1) : '—', Star, 'historial']
  ];
  return (
    <>
      <div className="indicadores">
        {cifras.map(([n, v, Icono, destino]) => <button key={n} className="tarjeta cifra" onClick={() => ir(destino)}><Icono size={20} /><b>{v}</b><span className="mut">{n}</span></button>)}
      </div>
      <div className="dos">
        <Barras titulo="Problemas por categoría" datos={contar(tickets, (t) => t.categoria)} />
        <Barras titulo="Tickets por área" datos={contar(tickets, (t) => t.area)} />
        <Barras titulo="Finalizados por quien atendió" datos={contar(cerrados, (t) => (t.resuelto_por_bot ? 'Asistente virtual' : t.asignado))} />
        <Barras titulo="Abiertos por prioridad" datos={contar(tickets.filter((t) => estaAbierto(t.estado)), (t) => t.prioridad)} />
      </div>
    </>
  );
}
