import { api } from './api.js';

export const soportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const esIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

const aBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const registro = async () => ((await navigator.serviceWorker.getRegistration()) ? navigator.serviceWorker.ready : null);

// Crea (o reutiliza) la suscripción del celular y la liga a la sesión actual. Repetirlo no duplica nada.
export async function suscribir() {
  if (!soportado() || Notification.permission !== 'granted') return false;
  const sw = await registro();
  if (!sw) return false;
  const llave = aBytes((await api('/push/clave')).clave);
  let sub = await sw.pushManager.getSubscription();
  const anterior = sub?.options.applicationServerKey;
  if (anterior && String(new Uint8Array(anterior)) !== String(llave)) { await sub.unsubscribe(); sub = null; }
  sub ??= await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: llave });
  await api('/push/alta', sub.toJSON());
  return true;
}

export async function desuscribir() {
  if (!soportado()) return;
  const sub = await (await registro())?.pushManager.getSubscription();
  if (!sub) return;
  await api('/push/baja', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}
