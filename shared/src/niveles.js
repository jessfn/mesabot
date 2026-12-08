// Tres niveles de atención. El ticket y su chat son los mismos; solo cambia quién responde.
export const NIVELES = { 1: 'Mesa de ayuda', 2: 'Soporte técnico', 3: 'Subdirección' };
export const NIVEL_DE = { agente: 1, tecnico: 2, subdirector: 3 };
export const ESPERA_LARGA = 30 * 60_000; // en cola sin que nadie lo tome

export const puedeAtender = (rol, nivel = 1) => rol === 'admin' || NIVEL_DE[rol] === nivel;

export const MAX_CASOS = 5; // casos activos por persona antes de dejar de asignarle más
// Lo que ocupa a una persona. "Por confirmar" ya no cuenta: solo falta que responda el usuario.
export const EN_ATENCION = ['en_cola', 'en_revision', 'esperando_usuario', 'visita_programada', 'en_reparacion'];

// Publicar una solución para todos requiere visto bueno.
export const apruebaVacunas = (rol) => rol === 'subdirector' || rol === 'admin';

export const ROLES_NOMBRE = { usuario: 'Usuario de la app', agente: 'Nivel 1 · Mesa de ayuda', tecnico: 'Nivel 2 · Soporte técnico', subdirector: 'Nivel 3 · Subdirección', admin: 'Administrador' };
