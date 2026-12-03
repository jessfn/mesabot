export const API = import.meta.env.VITE_API_URL || '';
import { leerMeta } from './db.js';

export async function api(ruta, body) {
  const sesion = await leerMeta('sesion');
  let res;
  try {
    res = await fetch(`${API}/api${ruta}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...(sesion && { authorization: `Bearer ${sesion.token}` }) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    throw Object.assign(new Error('No hay conexión con el servidor.'), { sinRed: true });
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw Object.assign(new Error(data?.error || 'No hay conexión con el servidor.'), { status: res.status, sinRed: !data });
  }
  return data;
}
