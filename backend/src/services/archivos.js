import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { HttpError } from '../errores.js';

export const MAXIMO = 8 * 1024 * 1024;
const TIPOS = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.pdf': 'application/pdf', '.txt': 'text/plain', '.csv': 'text/csv',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};

// Los primeros bytes de una imagen deben corresponder a lo que dice la extensión.
const esImagen = (b, tipo) =>
  (tipo === 'image/png' && b.subarray(0, 4).toString('hex') === '89504e47') ||
  (tipo === 'image/jpeg' && b.subarray(0, 3).toString('hex') === 'ffd8ff') ||
  (tipo === 'image/webp' && b.subarray(8, 12).toString() === 'WEBP');

export function revisarArchivo(nombre, datos) {
  const limpio = String(nombre || '').replace(/[\\/\x00-\x1f"]/g, '_').slice(-120);
  const tipo = TIPOS[extname(limpio).toLowerCase()];
  if (!tipo) throw new HttpError(400, 'Tipo de archivo no permitido. Usa imágenes, PDF, Word, Excel o texto.');
  if (!Buffer.isBuffer(datos) || !datos.length) throw new HttpError(400, 'El archivo está vacío.');
  if (datos.length > MAXIMO) throw new HttpError(413, 'El archivo supera 8 MB.');
  if (tipo.startsWith('image/') && !esImagen(datos, tipo)) throw new HttpError(400, 'La imagen no es válida.');
  return { nombre: limpio, tipo };
}

export function crearAlmacen(carpeta) {
  const ruta = (id) => join(carpeta, id);
  return {
    async guardar(id, datos) {
      await mkdir(carpeta, { recursive: true });
      await writeFile(ruta(id), datos);
    },
    leer: (id) => readFile(ruta(id)).catch(() => null)
  };
}
