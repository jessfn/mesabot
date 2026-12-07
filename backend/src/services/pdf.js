import PDFDocument from 'pdfkit';
import { ESTADOS, NIVELES } from '@mesabot/shared';

const GUINDA = '#611232', ORO = '#a57f2c', VERDE = '#1e5b4f', GRIS = '#6b6265', LINEA = '#e0d8cc', FONDO = '#f8f4ee', NEGRO = '#1f1a1c';
export const LOGOS = { gobierno: 'Gobierno de México', agricultura: 'Agricultura', dgtic: 'DGTIC' };

const fecha = (v) => (v ? new Date(v).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' }) : '—');
const duracion = (ms) => {
  if (!(ms >= 0)) return '—';
  const min = Math.round(ms / 60000);
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60);
  return [d && `${d} d`, h && `${h} h`, `${min % 60} min`].filter(Boolean).join(' ');
};
// Las fuentes base del PDF no tienen emojis ni alfabetos fuera de Latin-1.
const limpio = (t) => String(t ?? '').replace(/[  ]/g, ' ').replace(/[^\n\x20-\x7e¡-ÿ–—‘’“”•…]/g, '');

export function generarPdf({ ticket: t, mensajes, historial, archivos, escalamientos = [] }, { logos = {}, imagenes = [] } = {}) {
  const doc = new PDFDocument({ size: 'LETTER', margins: { top: 108, bottom: 64, left: 48, right: 48 }, bufferPages: true,
    info: { Title: `Reporte de atención ${t.folio}`, Author: 'Mesa de Servicio' } });
  const partes = [];
  doc.on('data', (p) => partes.push(p));
  const fin = new Promise((r) => doc.on('end', () => r(Buffer.concat(partes))));
  const x = 48, ancho = doc.page.width - 96;
  const espacio = (alto) => { if (doc.y + alto > doc.page.height - 72) doc.addPage(); };

  function seccion(titulo) {
    espacio(64);
    doc.y += 12;
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(GUINDA).text(titulo.toUpperCase(), x, doc.y, { characterSpacing: 0.6 });
    doc.moveTo(x, doc.y + 2).lineTo(x + ancho, doc.y + 2).lineWidth(1).strokeColor(ORO).stroke();
    doc.y += 10;
  }
  function datos(pares) {
    const col = ancho / 2;
    for (let i = 0; i < pares.length; i += 2) {
      const fila = pares.slice(i, i + 2);
      const alto = Math.max(...fila.map(([, v]) => doc.font('Helvetica').fontSize(10).heightOfString(limpio(v) || '—', { width: col - 12 }))) + 18;
      espacio(alto);
      const y = doc.y;
      fila.forEach(([k, v], j) => {
        doc.font('Helvetica').fontSize(7.5).fillColor(GRIS).text(k.toUpperCase(), x + j * col, y, { width: col - 12 });
        doc.fontSize(10).fillColor(NEGRO).text(limpio(v) || '—', x + j * col, y + 11, { width: col - 12 });
      });
      doc.y = y + alto;
    }
  }
  const parrafo = (texto) => { doc.font('Helvetica').fontSize(10).fillColor(NEGRO).text(limpio(texto), x, doc.y, { width: ancho, lineGap: 2 }); };

  const personal = [...new Set([
    t.asignado,
    ...historial.filter((h) => h.rol !== 'usuario').map((h) => h.actor),
    ...mensajes.filter((m) => ['agente', 'tecnico'].includes(m.autor)).map((m) => m.nombre)
  ].filter(Boolean))];
  const primera = historial.find((h) => h.estado === 'en_revision')?.creado;

  // Resumen
  const y0 = doc.y;
  doc.roundedRect(x, y0, ancho, 56, 6).fill(FONDO);
  doc.font('Helvetica-Bold').fontSize(15).fillColor(GUINDA).text('Reporte de atención de servicio', x + 14, y0 + 13, { width: ancho - 170 });
  doc.font('Helvetica').fontSize(9).fillColor(GRIS).text('Mesa de servicio de tecnologías de la información', x + 14, y0 + 35);
  doc.font('Helvetica-Bold').fontSize(16).fillColor(GUINDA).text(t.folio, x + ancho - 150, y0 + 12, { width: 136, align: 'right' });
  doc.fontSize(9).fillColor(VERDE).text(ESTADOS[t.estado].etiqueta.toUpperCase(), x + ancho - 150, y0 + 35, { width: 136, align: 'right' });
  doc.y = y0 + 58;

  seccion('Solicitante');
  datos([['Nombre', t.usuario], ['Correo', t.correo], ['Área', t.area], ['Categoría', t.categoria]]);
  seccion('Atención');
  datos([
    ['Atendido por', t.resuelto_por_bot ? 'Asistente virtual (sin intervención de personal)' : personal.join(', ')],
    ['Prioridad', t.prioridad],
    ['Fecha y hora del reporte', fecha(t.creado)], ['Primera atención', fecha(primera)],
    ['Fecha y hora de cierre', fecha(t.cerrado)], ['Tiempo total', duracion(t.cerrado - t.creado)],
    ['Visita en sitio', t.visita ? fecha(t.visita) : 'No requerida'], ['Calificación', t.calificacion ? `${t.calificacion} de 5` : 'Sin calificar'],
    ['Nivel que cerró', t.resuelto_por_bot ? 'Asistente virtual' : NIVELES[t.nivel]]
  ]);
  seccion('Diagnóstico');
  parrafo(t.diagnostico || (t.resuelto_por_bot ? 'Diagnóstico guiado por el asistente virtual (ver conversación).' : 'Sin diagnóstico capturado.'));
  seccion('Trabajo realizado');
  parrafo(t.solucion || (t.resuelto_por_bot ? 'La persona usuaria confirmó que los pasos sugeridos resolvieron el problema.' : 'Sin descripción capturada.'));

  if (escalamientos.length) {
    seccion('Niveles de atención');
    for (const e of escalamientos) {
      espacio(48);
      doc.font('Helvetica-Bold').fontSize(9).fillColor(GUINDA).text(limpio(`${NIVELES[e.de]} a ${NIVELES[e.a]}  ·  ${fecha(e.creado)}  ·  ${e.actor}`), x, doc.y, { width: ancho });
      parrafo(`Motivo: ${e.motivo}`);
      if (e.intentado) parrafo(`Se intentó: ${e.intentado}`);
      doc.y += 6;
    }
  }
  if (t.decision) {
    seccion('Decisión de Subdirección');
    parrafo(t.decision);
  }

  seccion('Línea de tiempo');
  for (const h of historial) {
    espacio(16);
    const y = doc.y;
    doc.circle(x + 3, y + 4, 3).fill(ORO);
    doc.font('Helvetica').fontSize(9).fillColor(GRIS).text(limpio(fecha(h.creado)), x + 14, y, { width: 134 });
    doc.font('Helvetica-Bold').fillColor(NEGRO).text(ESTADOS[h.estado].etiqueta, x + 152, y, { width: 160 });
    doc.font('Helvetica').fillColor(GRIS).text(limpio(h.actor), x + 318, y, { width: ancho - 318, height: 11, ellipsis: true });
    doc.y = y + 15;
  }

  seccion('Conversación');
  for (const m of mensajes.filter((x) => x.autor !== 'sistema')) {
    const quien = m.nombre || (m.autor === 'bot' ? 'Asistente' : t.usuario);
    espacio(36);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(m.autor === 'usuario' ? VERDE : GUINDA).text(limpio(`${quien}  ·  ${fecha(m.creado)}`), x, doc.y, { width: ancho });
    doc.font('Helvetica').fontSize(9.5).fillColor(NEGRO).text(limpio(m.archivo_id ? `[Archivo] ${m.archivo_nombre}` : m.texto), x, doc.y + 1, { width: ancho });
    doc.y += 6;
  }

  if (archivos.length) {
    seccion('Archivos y evidencias');
    for (const a of archivos) parrafo(`• ${a.nombre} (${Math.ceil(a.tam / 1024)} KB) – ${fecha(a.creado)}`);
    for (const img of imagenes) {
      espacio(210);
      const y = doc.y + 6;
      try {
        doc.image(img.datos, x, y, { fit: [ancho / 1.6, 180] });
        doc.font('Helvetica').fontSize(8).fillColor(GRIS).text(limpio(img.nombre), x, y + 184);
      } catch { doc.y = y; }
    }
  }

  espacio(110);
  const y = doc.y + 56, w = ancho / 2 - 24;
  [[personal.join(', ') || 'Mesa de servicio', 'Atendió'], [t.usuario, 'Recibió de conformidad']].forEach(([n, rol], i) => {
    const px = x + i * (w + 48);
    doc.moveTo(px, y).lineTo(px + w, y).lineWidth(0.7).strokeColor(GRIS).stroke();
    doc.font('Helvetica-Bold').fontSize(9).fillColor(NEGRO).text(limpio(n), px, y + 6, { width: w, align: 'center', height: 11, ellipsis: true });
    doc.font('Helvetica').fontSize(8).fillColor(GRIS).text(rol, px, y + 19, { width: w, align: 'center' });
  });

  // Encabezado y pie en todas las páginas
  const paginas = doc.bufferedPageRange().count;
  for (let i = 0; i < paginas; i++) {
    doc.switchToPage(i);
    doc.page.margins.top = 0;
    doc.page.margins.bottom = 0;
    const cw = ancho / 3;
    Object.entries(LOGOS).forEach(([clave, nombre], j) => {
      const px = x + j * cw;
      if (logos[clave]) {
        try {
          doc.image(logos[clave], px, 28, { fit: [cw - 12, 46], align: ['left', 'center', 'right'][j] === 'left' ? undefined : ['left', 'center', 'right'][j], valign: 'center' });
          return;
        } catch { /* imagen no legible: se muestra el nombre */ }
      }
      doc.font('Helvetica-Bold').fontSize(10).fillColor(GUINDA).text(nombre, px, 48, { width: cw, align: ['left', 'center', 'right'][j], lineBreak: false });
    });
    doc.rect(x, 84, ancho, 3).fill(GUINDA);
    doc.rect(x, 88, ancho, 1).fill(ORO);
    const py = doc.page.height - 44;
    doc.moveTo(x, py - 8).lineTo(x + ancho, py - 8).lineWidth(0.5).strokeColor(LINEA).stroke();
    doc.font('Helvetica').fontSize(7.5).fillColor(GRIS).text(limpio(`Documento generado el ${fecha(Date.now())} · ${t.folio}`), x, py, { width: ancho - 90, lineBreak: false });
    doc.text(`Página ${i + 1} de ${paginas}`, x + ancho - 90, py, { width: 90, align: 'right', lineBreak: false });
  }
  doc.end();
  return fin;
}
