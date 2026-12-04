import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const proxy = {
  '/api': 'http://127.0.0.1:4000',
  '/socket.io': { target: 'http://127.0.0.1:4000', ws: true }
};

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icono.svg'],
      manifest: {
        name: 'MesaBot', short_name: 'MesaBot', lang: 'es',
        description: 'Mesa de servicio con asistente que funciona sin internet',
        display: 'standalone', start_url: '/', theme_color: '#611232', background_color: '#611232',
        icons: [{ src: 'icono.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }]
      },
      workbox: { importScripts: ['push-sw.js'], globPatterns: ['**/*.{js,css,html,svg,woff2}'], navigateFallbackDenylist: [/^\/api/, /^\/socket\.io/, /^\/administracion/] }
    })
  ],
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 4173, strictPort: true, proxy }
});
