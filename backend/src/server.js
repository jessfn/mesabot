import { fileURLToPath } from 'node:url';
import { crearApp } from './app.js';

const puerto = Number(process.env.PORT) || 4000;
const host = process.env.HOST || '127.0.0.1';
const rutaDb = process.env.DB || fileURLToPath(new URL('../data/pg', import.meta.url));

const carpeta = process.env.ARCHIVOS || fileURLToPath(new URL('../data/archivos', import.meta.url));

(await crearApp(rutaDb, { carpeta })).http.listen(puerto, host, () => console.log(`API MesaBot en http://${host}:${puerto}`));
