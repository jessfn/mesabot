import { useState } from 'react';
import { KeyRound } from 'lucide-react';

// Primer ingreso: la contraseña temporal se cambia por una propia.
export default function NuevaClave({ nombre, guardar, salir }) {
  const [error, setError] = useState('');
  async function enviar(e) {
    e.preventDefault();
    const { nueva, repetida } = Object.fromEntries(new FormData(e.target));
    if (nueva !== repetida) return setError('Las contraseñas no coinciden.');
    try { await guardar(nueva); } catch (err) { setError(err.message); }
  }
  return (
    <div className="login">
      <form onSubmit={enviar}>
        <h1><KeyRound /> Crea tu contraseña</h1>
        <span className="mut">Hola, {nombre}. Cambia la contraseña temporal para continuar.</span>
        <input name="nueva" type="password" placeholder="Contraseña nueva (mínimo 8)" aria-label="Contraseña nueva" minLength={8} autoComplete="new-password" required />
        <input name="repetida" type="password" placeholder="Repítela" aria-label="Repetir contraseña" minLength={8} autoComplete="new-password" required />
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn p">Guardar y entrar</button>
        <button type="button" className="btn" onClick={salir}>Salir</button>
      </form>
    </div>
  );
}
