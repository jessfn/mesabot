import { guardarUsuario } from './usuarios.js';

// Cuentas SOLO para la base local de desarrollo. En el servidor se crean con `npm run usuario`.
export const CLAVE_DEMO = process.env.CLAVE_DEMO || 'demo1234';

export const USUARIOS_DEMO = [
  ['Usuario Demo', 'usuario@demo.local', 'usuario', 'Contabilidad'],
  ['Agente Demo', 'agente@demo.local', 'agente', 'Mesa de servicio'],
  ['Técnico Demo', 'tecnico@demo.local', 'tecnico', 'Soporte en sitio'],
  ['Subdirector Demo', 'subdirector@demo.local', 'subdirector', 'Subdirección'],
  ['Admin Demo', 'admin@demo.local', 'admin', 'Sistemas']
];

// Cuentas de prueba locales con contraseña propia.
const CUENTAS_PRUEBA = [
  ['Jess', 'jess@gmail.com', 'usuario', 'Contabilidad', '123456'],
  ['Jess Admin', 'jess1@gmail.com', 'admin', 'Sistemas', '123456']
];

export async function sembrarUsuarios(db) {
  for (const [nombre, correo, rol, area] of USUARIOS_DEMO) await guardarUsuario(db, { nombre, correo, rol, area, clave: CLAVE_DEMO });
  for (const [nombre, correo, rol, area, clave] of CUENTAS_PRUEBA) await guardarUsuario(db, { nombre, correo, rol, area, clave });
}
