import { CheckCircle2, ChevronRight, CircleHelp, Headset, Mail, Monitor, Printer, RotateCcw, ShieldCheck, Wifi, X } from 'lucide-react';

const POR_ACCION = { escalar: Headset, cerrar: X, resuelto: CheckCircle2 };
const POR_CATEGORIA = { Computadora: Monitor, Internet: Wifi, Impresora: Printer, Correo: Mail, Otro: CircleHelp };

export default function Opciones({ opciones, alElegir }) {
  return (
    <div className="opciones">
      {opciones.map((o) => {
        const Icono = POR_ACCION[o.accion] ?? POR_CATEGORIA[o.categoria] ?? (typeof o.vacuna === 'number' ? ShieldCheck : o.texto.startsWith('No, sigue') ? RotateCcw : ChevronRight);
        return (
          <button key={o.texto} className={`opcion ${o.accion === 'escalar' ? 'principal' : ''}`} onClick={() => alElegir(o)}>
            <i><Icono size={14} /></i>{o.texto}
          </button>
        );
      })}
    </div>
  );
}
