// Crea o actualiza una cuenta en el servidor: npm run usuario
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { abrirDb } from './db.js';
import { ROLES, guardarUsuario } from './usuarios.js';

let oculto = false;
const salida = new Writable({ write(t, _c, fin) { if (!oculto) process.stdout.write(t); fin(); } });
const rl = createInterface({ input: process.stdin, output: salida, terminal: true });
const preguntar = (p) => new Promise((r) => rl.question(p, r));

const correo = (await preguntar('Correo: ')).trim();
const nombre = (await preguntar('Nombre: ')).trim();
const rol = (await preguntar(`Rol (${ROLES.join(', ')}): `)).trim();
const area = (await preguntar('Área: ')).trim();
process.stdout.write('Contraseña (no se muestra): ');
oculto = true;
const clave = await preguntar('');
oculto = false;
rl.close();
process.stdout.write('\n');

if (!correo.includes('@') || !nombre || !ROLES.includes(rol) || clave.length < 6) {
  console.error('Datos no válidos: revisa correo, nombre, rol y una contraseña de 6 caracteres o más.');
  process.exit(1);
}
const db = await abrirDb(process.env.DB || fileURLToPath(new URL('../data/pg', import.meta.url)));
await guardarUsuario(db, { nombre, correo, rol, area, clave }, { actualizar: true });
await db.cerrar();
console.log(`Cuenta lista: ${correo} (${rol})`);
