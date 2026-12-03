import { hashClave } from './auth.js';

// Cuentas SOLO para desarrollo local. En producción define otras y no uses estas.
export const CLAVE_DEMO = process.env.CLAVE_DEMO || 'demo1234';

export const USUARIOS_DEMO = [
  ['Usuario Demo', 'usuario@demo.local', 'usuario', 'Contabilidad'],
  ['Agente Demo', 'agente@demo.local', 'agente', 'Mesa de servicio'],
  ['Técnico Demo', 'tecnico@demo.local', 'tecnico', 'Soporte en sitio'],
  ['Admin Demo', 'admin@demo.local', 'admin', 'Sistemas']
];

// Cuentas de prueba locales con contraseña propia.
const CUENTAS_PRUEBA = [
  ['Jess', 'jess@gmail.com', 'usuario', 'Contabilidad', '123456'],
  ['Jess Admin', 'jess1@gmail.com', 'admin', 'Sistemas', '123456']
];

export function sembrarUsuarios(db) {
  if (process.env.NODE_ENV === 'production') return;
  const alta = db.prepare('INSERT OR IGNORE INTO usuarios(nombre, correo, rol, area, clave) VALUES (?, ?, ?, ?, ?)');
  for (const u of USUARIOS_DEMO) alta.run(...u, hashClave(CLAVE_DEMO));
  for (const [nombre, correo, rol, area, clave] of CUENTAS_PRUEBA) alta.run(nombre, correo, rol, area, hashClave(clave));
}
