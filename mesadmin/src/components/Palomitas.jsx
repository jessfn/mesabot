import { Check, CheckCheck, Clock } from 'lucide-react';

// Como en la mensajería: reloj = por enviar, una = enviado, dos grises = entregado, dos azules = leído.
export default function Palomitas({ m }) {
  const [Icono, clase, texto] = m.leido ? [CheckCheck, 'leida', 'Leído']
    : m.entregado ? [CheckCheck, '', 'Entregado']
      : m.pendiente ? [Clock, '', 'Pendiente de enviar']
        : [Check, '', 'Enviado'];
  return (
    <span className={`palomitas ${clase}`} role="img" aria-label={texto} title={texto}>
      <Icono size={Icono === Clock ? 12 : 17} strokeWidth={2.4} />
    </span>
  );
}
