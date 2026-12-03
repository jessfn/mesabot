export const fecha = (v) => (v ? new Date(v).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const duracion = (ms) => {
  if (!(ms >= 0)) return '—';
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : m < 1440 ? `${(m / 60).toFixed(1)} h` : `${(m / 1440).toFixed(1)} días`;
};
// Las celdas que empiezan con = + - @ se neutralizan para que Excel no las ejecute.
export const csv = (filas) => '﻿' + filas.map((f) => f.map((c) => {
  const t = String(c ?? '');
  return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replaceAll('"', '""')}"`;
}).join(',')).join('\r\n');
