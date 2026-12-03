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
