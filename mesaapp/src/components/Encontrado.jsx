import Personaje from './Personaje.jsx';

// Queda en la conversación, justo donde terminó la búsqueda.
export default function Encontrado({ nombre }) {
  return (
    <div className="espera lograda" role="status">
      <Personaje feliz />
      <b>¡Ya encontramos un agente!</b>
      <p>{nombre ? `${nombre} te está atendiendo.` : 'La mesa de servicio ya te está atendiendo.'}</p>
    </div>
  );
}
