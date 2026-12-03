import { useEffect, useState } from 'react';
import { Upload } from 'lucide-react';
import { api, subir } from '../lib/api.js';

export default function Ajustes() {
  const [logos, setLogos] = useState([]);
  const [error, setError] = useState('');
  const cargar = () => api('/logos').then(setLogos).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, []);

  async function elegir(clave, e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setError('');
    try {
      await subir(`/logos/${clave}?${new URLSearchParams({ nombre: f.name })}`, f);
      cargar();
    } catch (err) { setError(err.message); }
  }

  return (
    <>
      <p className="mut">Sube los archivos oficiales autorizados (PNG o JPG, de preferencia PNG con fondo transparente). Aparecen en el encabezado de cada reporte PDF.</p>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="logos">
        {logos.map((l) => (
          <section key={l.clave} className="tarjeta">
            <h3>{l.nombre}</h3>
            <div className="muestra">{l.imagen ? <img src={`data:image/png;base64,${l.imagen}`} alt={`Logotipo de ${l.nombre}`} /> : <span className="mut">Sin logotipo: el PDF muestra el nombre</span>}</div>
            <label className="btn"><Upload size={16} />{l.imagen ? 'Reemplazar' : 'Subir logotipo'}<input type="file" accept=".png,.jpg,.jpeg" onChange={(e) => elegir(l.clave, e)} /></label>
          </section>
        ))}
      </div>
    </>
  );
}
