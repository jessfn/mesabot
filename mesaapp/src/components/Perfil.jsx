import { Building2, CheckCircle2, ChevronRight, Download, LogOut, Mail, Wifi, WifiOff } from 'lucide-react';
import { estaAbierto } from '@mesabot/shared';
import Avisos from './Avisos.jsx';

export default function Perfil({ usuario, tickets, enLinea, pendientes, instalar, verTickets, salir }) {
  const iniciales = usuario.nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const enviados = tickets.filter((t) => t.estado !== 'diagnostico');
  const cifras = [
    ['Solicitudes', enviados.length, 'curso'],
    ['En curso', enviados.filter((t) => estaAbierto(t.estado)).length, 'curso'],
    ['Resueltas', tickets.filter((t) => t.estado === 'finalizado').length, 'historial']
  ];
  return (
    <div className="perfil">
      {/* La portada queda fuera de la zona que se desplaza: así ni el rebote del scroll la despega. */}
      <section className="portada">
        <span className="iniciales" aria-hidden="true">{iniciales}</span>
        <h2>{usuario.nombre}</h2>
        {usuario.area && <span className="area">{usuario.area}</span>}
      </section>

      <div className="cifras">
        {cifras.map(([nombre, valor, destino]) => (
          <button key={nombre} onClick={() => verTickets(destino)}><b>{valor}</b><span>{nombre}</span></button>
        ))}
      </div>

      <div className="lista">
      <h3>Mi cuenta</h3>
      <div className="grupo-filas">
        <div className="renglon"><i><Mail size={17} /></i><div><small>Correo</small><span>{usuario.correo}</span></div></div>
        <div className="renglon"><i><Building2 size={17} /></i><div><small>Área</small><span>{usuario.area || 'Sin área'}</span></div></div>
      </div>

      <h3>Aplicación</h3>
      <div className="grupo-filas">
        <Avisos enLinea={enLinea} />
        <div className="renglon">
          <i>{enLinea ? <Wifi size={17} /> : <WifiOff size={17} />}</i>
          <div><span>{enLinea ? 'Conectado' : 'Sin conexión'}</span><small>{pendientes ? `${pendientes} mensajes por enviar` : 'Todo está sincronizado'}</small></div>
          {enLinea && !pendientes && <CheckCircle2 size={18} className="bien" />}
        </div>
        {instalar && (
          <button className="renglon" onClick={instalar}>
            <i><Download size={17} /></i><div><span>Instalar la aplicación</span><small>Ábrela desde tu pantalla de inicio</small></div><ChevronRight size={18} />
          </button>
        )}
      </div>

      <button className="salir" onClick={salir}><LogOut size={17} />Cerrar sesión</button>
      <p className="firma">Mesa de Servicio</p>
      </div>
    </div>
  );
}
