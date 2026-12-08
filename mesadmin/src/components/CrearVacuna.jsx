import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apruebaVacunas } from '@mesabot/shared';
import { api } from '../lib/api.js';

// De un caso resuelto sale la solución que el asistente ofrecerá a los demás.
export default function CrearVacuna({ ticket, rol }) {
  const [previa, setPrevia] = useState(undefined);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const cargar = () => api('/vacunas').then((l) => setPrevia(l.find((v) => v.ticket_id === ticket.id) ?? null)).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, [ticket.id]);

  async function crear(e) {
    e.preventDefault();
    setError('');
    try { await api(`/tickets/${ticket.id}/vacuna`, form); setForm(null); await cargar(); } catch (err) { setError(err.message); }
  }
  if (previa === undefined && !error) return null;
  return (
    <section className="tk-bloque">
      <h4>Vacuna</h4>
      {error && <div className="error" role="alert">{error}</div>}
      {previa ? <small className="mut">«{previa.titulo}» · {previa.estado === 'activa' ? 'publicada: el asistente ya la ofrece' : previa.estado === 'propuesta' ? 'esperando aprobación' : 'retirada'}</small>
        : form ? (
          <form className="grupo" onSubmit={crear}>
            <input aria-label="Problema" placeholder="Problema, como lo diría el usuario" value={form.titulo} minLength={8} maxLength={90} required onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
            <textarea aria-label="Pasos para el usuario" placeholder="Pasos sencillos que el usuario pueda hacer" rows={4} value={form.pasos} minLength={15} maxLength={1000} required onChange={(e) => setForm({ ...form, pasos: e.target.value })} />
            <small className="mut">La verán todos los usuarios: no incluyas nombres, claves ni datos del caso.</small>
            <button className="btn p">{apruebaVacunas(rol) ? 'Publicar para todos' : 'Enviar a aprobación'}</button>
            <button type="button" className="btn" onClick={() => setForm(null)}>Cancelar</button>
          </form>
        ) : <button className="btn" onClick={() => setForm({ titulo: '', pasos: '' })}><ShieldCheck size={16} />Crear vacuna</button>}
    </section>
  );
}
