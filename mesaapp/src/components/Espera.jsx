import { useEffect, useState } from 'react';
import { BellRing, Volume2, VolumeX } from 'lucide-react';
import Personaje from './Personaje.jsx';
import { sonidoEspera } from '../lib/sonido.js';
import { soportado, suscribir } from '../lib/push.js';

export default function Espera({ ticket, enLinea, escribiendo }) {
  const [permiso, setPermiso] = useState(() => (soportado() ? Notification.permission : 'no'));
  const [mudo, setMudo] = useState(() => { try { return localStorage.getItem('sin-sonido') === '1'; } catch { return false; } });
  const buscando = enLinea && ticket.estado !== 'pendiente_envio';
  useEffect(() => (buscando && !mudo ? sonidoEspera() : undefined), [buscando, mudo]);
  const alternar = () => { try { localStorage.setItem('sin-sonido', mudo ? '0' : '1'); } catch { /* sin almacenamiento */ } setMudo(!mudo); };
  const activar = async () => {
    const p = await Notification.requestPermission();
    setPermiso(p);
    if (p === 'granted') suscribir().catch(() => {});
  };
  const [titulo, texto] = escribiendo ? [`${escribiendo} está escribiendo`, 'Tu respuesta viene en camino.']
    : ticket.estado === 'pendiente_envio' || !enLinea ? ['Sin conexión por ahora', 'Tu caso está guardado y la búsqueda sigue al volver la señal.']
    : ticket.estado === 'en_revision' ? [`${ticket.asignado ?? 'Un agente'} tomó tu caso`, 'En cuanto te responda podrás escribir.']
    : ['Buscando un agente que te pueda ayudar', 'Podrás escribir cuando te responda.'];
  return (
    <div className={`espera ${enLinea ? '' : 'quieta'}`} role="status">
      <button className="volumen" onClick={alternar} aria-pressed={!mudo} aria-label={mudo ? 'Activar sonido' : 'Silenciar'}>{mudo ? <VolumeX size={15} /> : <Volume2 size={15} />}</button>
      <Personaje />
      <b>{titulo}<span className="puntos" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></b>
      <p>{texto}</p>
      {permiso === 'granted' && <small><BellRing size={13} />Puedes salir: te avisaremos cuando contesten.</small>}
      {permiso === 'default' && <button className="btn p" onClick={activar}><BellRing size={15} />Avisarme cuando contesten</button>}
    </div>
  );
}
