# Mesa de Servicio

Mesa de servicio con chatbot que funciona sin internet.

## Carpetas

| Carpeta | Qué es |
|---|---|
| `mesaapp/` | PWA para celular: chat, tickets, modo sin conexión |
| `mesadmin/` | Panel administrativo: tablero, atención, visitas, editor del bot |
| `backend/` | API (Express), tiempo real (Socket.IO) y base de datos (PostgreSQL) |
| `shared/` | Estatus, motor del chatbot, árbol inicial y tema visual |
| `docs/` | Plan del proyecto |

## Arrancar

Requiere Node 22 o superior. En local usa PGlite (PostgreSQL embebido); en el servidor, PostgreSQL.

```powershell
npm install
```

```powershell
npm run dev
```

- App móvil: http://localhost:5173
- Panel: http://localhost:5174/administracion/
- API: http://localhost:4000

Las cuentas de desarrollo (`usuario@`, `agente@`, `tecnico@`, `subdirector@`, `admin@demo.local`) y su contraseña están en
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

## Desplegar en el VPS

Primera vez (en el servidor, como root):

```bash
cd /var/www && git clone https://github.com/jessfn/mesabot.git
cd /var/www/mesabot && bash deploy/instalar.sh
cd /var/www/mesabot && npm run usuario
```

Cada actualización:

```bash
cd /var/www/mesabot && git pull --ff-only && bash deploy/instalar.sh
```

- App: https://mesadeservicio.geodatos.com.mx
- Panel: https://mesadeservicio.geodatos.com.mx/administracion/
- API: https://apimesaservicio.geodatos.com.mx

La contraseña de la base se pide al instalar y queda en `backend/.env` (fuera de git).

## Funciones

- Usuarios de la aplicación en su propia tabla y lista, aparte del equipo.
- Usuarios y permisos (solo administrador): ficha completa, roles por nivel, contraseña temporal que se cambia al primer ingreso, bitácora y reparto de los casos de quien sale.
- Vacunas: de un caso resuelto sale una solución en pasos; Subdirección o el administrador la aprueban y el asistente la ofrece a todos, también sin internet. Se retira sola si deja de funcionar.
- Una sola solicitud a la vez: al pedir ayuda nueva, la actual se cierra (finalizada si ya la atendían, cancelada si no) y queda en el historial.
- Tres niveles de atención: 1 Mesa de ayuda (`agente`), 2 Soporte técnico con visitas (`tecnico`) y 3 Subdirección (`subdirector`). Se escala a mano con motivo y lo intentado; el chat es el mismo, el nivel anterior solo consulta y se puede devolver. Un caso con 30 minutos en cola se marca como "Sin atender".
- Reparto de casos: cada uno se asigna a quien tiene el panel abierto, está disponible y tiene menos casos (máximo 5). La vista **Equipo** muestra quién atiende qué; se puede reasignar a un compañero.
- Acuse de lectura en ambos lados: palomitas de enviado, entregado (dos grises) y leído (dos azules). La app no permite zoom.
- Al pasar a un agente, la app muestra la búsqueda animada con un sonido suave (se puede silenciar), celebra cuando lo encuentra y no permite escribir hasta que alguien de la mesa conteste.
- Notificaciones push con la app cerrada (mensajes, archivos y cambios de estatus). Requiere HTTPS y que el usuario las active; en iPhone, además, instalar la app en la pantalla de inicio.
- Chat en tiempo real con indicador de "escribiendo" en ambos lados, imágenes y archivos (máximo 8 MB).
- Al resolver se documenta el trabajo realizado; el ticket finalizado genera un reporte PDF.
- App: "Mis tickets" (en curso y resueltos) con descarga del PDF.
- Panel: Inicio, Tickets, Visitas, Historial (PDF y CSV), Usuarios, Chatbot y Configuración.
- Los logotipos oficiales del PDF se suben en **Configuración**.
- Los tickets por confirmar se cierran solos a las 48 h.

Los archivos adjuntos se guardan en `backend/data/archivos`.

## Pendiente

- Editor visual del bot (hoy se edita como JSON).
- Conexión con las cuentas de la empresa.
- Respaldos de la base de datos y de `backend/data/archivos`.
