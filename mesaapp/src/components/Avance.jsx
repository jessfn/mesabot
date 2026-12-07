import { Flag, Search, Send, Wrench } from 'lucide-react';

// Posición del estatus en el recorrido; 4 significa todo terminado y -1 cancelado.
const ACTUAL = { diagnostico: 0, pendiente_envio: 0, en_cola: 0, en_revision: 1, esperando_usuario: 1, visita_programada: 2, en_reparacion: 2, por_confirmar: 3, finalizado: 4, cancelado: -1 };

export default function Avance({ estado, nivel }) {
  // Un caso escalado vuelve a la cola de otro equipo, pero para la persona no retrocede.
  const actual = estado === 'en_cola' && nivel > 1 ? 1 : ACTUAL[estado];
  const enviado = estado !== 'diagnostico' && estado !== 'pendiente_envio';
  const pasos = [[enviado ? 'Enviado' : 'Solicitud', Send], ['Revisión', Search], ['Atención', Wrench], ['Listo', Flag]];
  return (
    <ol className="avance">
      {pasos.map(([nombre, Icono], i) => (
        <li key={i} className={i < actual ? 'ok' : i === actual ? 'ya' : ''} aria-current={i === actual ? 'step' : undefined}>
          <b><Icono size={15} /></b>{nombre}{i < 3 && <u />}
        </li>
      ))}
    </ol>
  );
}
