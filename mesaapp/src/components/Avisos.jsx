import { useEffect, useState } from 'react';
import { Bell, BellRing, CheckCircle2, X } from 'lucide-react';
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
  const detalle = {
    no: esIos() ? 'En iPhone: toca Compartir, «Agregar a inicio» y abre la app desde ese icono.' : 'Este navegador no las admite.',
    denied: 'Bloqueadas. Actívalas en los ajustes de tu celular.',
    default: 'Recibe avisos aunque cierres la app.',
    granted: listo ? 'Te avisamos de mensajes y cambios.' : 'Activando…'
  }[permiso];
  return (
    <>
      <div className="renglon" role="status">
        <i>{permiso === 'granted' ? <BellRing size={17} /> : <Bell size={17} />}</i>
        <div><span>Notificaciones</span><small>{detalle}</small></div>
        {permiso === 'default' && <button className="accion" onClick={activar}>Activar</button>}
        {permiso === 'granted' && listo && <CheckCircle2 size={18} className="bien" />}
      </div>
      {error && <div className="renglon"><div className="error" role="alert">{error}</div><button className="accion" onClick={registrar}>Reintentar</button></div>}
    </>
  );
}
