import { useEffect, useState } from 'react';
import { Bell, BellRing, X } from 'lucide-react';
import { esIos, soportado, suscribir } from '../lib/push.js';

const leer = () => { try { return localStorage.getItem('sin-banner'); } catch { return null; } };

// `compacto` es la franja del chat; sin él, la sección completa del perfil.
export default function Avisos({ enLinea, compacto }) {
  const [permiso, setPermiso] = useState(() => (soportado() ? Notification.permission : 'no'));
  const [listo, setListo] = useState(false);
  const [error, setError] = useState('');
  const [oculto, setOculto] = useState(leer);

  const registrar = () => suscribir().then((ok) => { setListo(ok); setError(''); })
    .catch(() => setError('No se pudieron activar. Revisa tu conexión e inténtalo de nuevo.'));
  useEffect(() => { if (enLinea && permiso === 'granted') registrar(); }, [enLinea, permiso]);

  const activar = async () => setPermiso(await Notification.requestPermission());
  const ocultar = () => { try { localStorage.setItem('sin-banner', '1'); } catch { /* sin almacenamiento */ } setOculto('1'); };

  if (compacto) {
    if (permiso !== 'default' || oculto) return null;
    return (
      <div className="franja">
        <BellRing size={18} /><span>Recibe avisos aunque cierres la app.</span>
        <button onClick={activar}>Activar</button>
        <button className="x" onClick={ocultar} aria-label="Ahora no"><X size={14} /></button>
      </div>
    );
  }
  if (permiso === 'no') return <p className="mut">{esIos() ? 'Para recibir notificaciones en iPhone: toca Compartir, «Agregar a inicio» y abre Mesa de Servicio desde ese icono.' : 'Este navegador no admite notificaciones.'}</p>;
  if (permiso === 'denied') return <p className="mut">Las notificaciones están bloqueadas. Actívalas en los ajustes de tu celular para Mesa de Servicio.</p>;
  if (permiso === 'default') return <button className="btn" onClick={activar}><Bell size={18} />Activar notificaciones</button>;
  return (
    <>
      <p className="mut" role="status"><BellRing size={14} /> {listo ? 'Notificaciones activadas.' : 'Activando notificaciones…'}</p>
      {error && <div className="error" role="alert">{error} <button className="btn" onClick={registrar}>Reintentar</button></div>}
    </>
  );
}
