import { db, leerMeta, nuevoId } from './db.js';
import { API } from './api.js';

export const MAXIMO = 8 * 1024 * 1024;
export const ACEPTA = '.jpg,.jpeg,.png,.webp,.pdf,.txt,.csv,.docx,.xlsx';

async function pedir(ruta, opciones = {}) {
  const sesion = await leerMeta('sesion');
  const res = await fetch(`${API}/api${ruta}`, { ...opciones, headers: { ...opciones.headers, authorization: `Bearer ${sesion?.token}` } })
    .catch(() => { throw Object.assign(new Error('No hay conexión con el servidor.'), { sinRed: true }); });
  if (!res.ok) throw Object.assign(new Error((await res.json().catch(() => null))?.error || 'No se pudo completar.'), { status: res.status });
  return res;
}

// Las fotos del celular se reducen antes de guardarlas.
async function reducir(archivo) {
  if (!/^image\/(jpeg|png|webp)$/.test(archivo.type) || archivo.size < 600_000) return archivo;
  try {
    const img = await createImageBitmap(archivo);
    const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement('canvas'), { width: img.width * escala, height: img.height * escala });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
    return new File([blob], archivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { return archivo; }
}

export async function adjuntar(ticketId, original) {
  const f = await reducir(original);
  if (f.size > MAXIMO) throw new Error('El archivo supera 8 MB.');
  const ext = f.name.slice(f.name.lastIndexOf('.')).toLowerCase();
  if (!ACEPTA.split(',').includes(ext)) throw new Error('Usa imágenes, PDF, Word, Excel o texto.');
  const id = nuevoId();
  await db.blobs.put({ id, blob: f });
  await db.mensajes.add({ id: nuevoId(), ticket_id: ticketId, autor: 'usuario', texto: f.name, creado: Date.now(), pendiente: 1,
    archivo_id: id, archivo_nombre: f.name, archivo_tipo: f.type, archivo_tam: f.size });
}

export async function subirPendientes(mensajes) {
  for (const m of mensajes) {
    const copia = await db.blobs.get(m.archivo_id);
    if (!copia) continue;
    const q = new URLSearchParams({ id: m.archivo_id, mensaje: m.id, nombre: m.archivo_nombre });
    try {
      await pedir(`/tickets/${m.ticket_id}/archivos?${q}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: copia.blob });
      await db.mensajes.update(m.id, { pendiente: 0 });
    } catch (e) {
      if (!e.status || e.status >= 500 || e.status === 401) throw e;
      await db.mensajes.update(m.id, { pendiente: 0, error: e.message }); // rechazado: no reintentar
    }
  }
}

async function obtener(llave, ruta) {
  const copia = await db.blobs.get(llave);
  if (copia) return copia.blob;
  const blob = await (await pedir(ruta)).blob();
  await db.blobs.put({ id: llave, blob });
  return blob;
}
export const blobDeArchivo = (id) => obtener(id, `/archivos/${id}`);
// La llave incluye la calificación para regenerar el reporte si cambia.
export const blobDePdf = (t) => obtener(`pdf:${t.id}:${t.calificacion ?? 0}`, `/tickets/${t.id}/pdf`);

export function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: nombre }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
