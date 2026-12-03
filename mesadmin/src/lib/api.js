export const API = import.meta.env.VITE_API_URL || '';
// La sesión del panel dura mientras la pestaña esté abierta.
export const sesion = {
  leer: () => JSON.parse(sessionStorage.getItem('sesion') || 'null'),
  guardar: (s) => sessionStorage.setItem('sesion', JSON.stringify(s)),
  borrar: () => sessionStorage.removeItem('sesion')
};

export async function api(ruta, body) {
  const s = sesion.leer();
  const res = await fetch(`${API}/api${ruta}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(s && { authorization: `Bearer ${s.token}` }) },
    body: body && JSON.stringify(body)
  }).catch(() => null);
  const data = await res?.json().catch(() => null);
  if (!res?.ok || !data) throw Object.assign(new Error(data?.error || 'No hay conexión con el servidor.'), { status: res?.status });
  return data;
}

async function binario(ruta, opciones = {}) {
  const s = sesion.leer();
  const res = await fetch(`${API}/api${ruta}`, { ...opciones, headers: { ...opciones.headers, authorization: `Bearer ${s?.token}` } }).catch(() => null);
  if (!res?.ok) throw new Error((await res?.json().catch(() => null))?.error || 'No hay conexión con el servidor.');
  return res;
}
export const bajarBlob = async (ruta) => (await binario(ruta)).blob();
export const subir = (ruta, archivo) => binario(ruta, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: archivo });

export function guardarComo(blob, nombre) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: nombre }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
