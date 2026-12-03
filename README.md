# MesaBot

Mesa de servicio con chatbot que funciona sin internet.

## Carpetas

| Carpeta | Qué es |
|---|---|
| `mesaapp/` | PWA para celular: chat, tickets, modo sin conexión |
| `mesadmin/` | Panel administrativo: tablero, atención, visitas, editor del bot |
| `backend/` | API (Express), tiempo real (Socket.IO) y base de datos (SQLite) |
| `shared/` | Estatus, motor del chatbot, árbol inicial y tema visual |
| `docs/` | Plan del proyecto |

## Arrancar

Requiere Node 24 o superior.

```powershell
npm install
```

```powershell
npm run dev
```

- App móvil: http://localhost:5173
- Panel: http://localhost:5174
- API: http://localhost:4000

Las cuentas de desarrollo (`usuario@`, `agente@`, `tecnico@`, `admin@demo.local`) y su contraseña están en
`backend/src/seed.js`. También están ahí las cuentas de prueba `jess@gmail.com` (app) y `jess1@gmail.com` (admin).
Ninguna se crea con `NODE_ENV=production`.

## Probar el modo sin internet

El service worker solo existe en la versión compilada:

```powershell
npm run build
```

```powershell
npm run preview
```

Abre http://localhost:4173, inicia sesión, y después detén la red desde las herramientas del navegador.

## Pruebas

```powershell
npm test
```

## Pendiente antes de producción

- Publicar con HTTPS (obligatorio para instalar la PWA desde un celular).
- Alta y administración de usuarios reales (o conexión con las cuentas de la empresa).
- Notificaciones push, fotos y adjuntos.
- Editor visual del bot (hoy se edita como JSON).
- Cierre automático a las 48 h y tiempos de atención.
- Respaldos de la base de datos.
