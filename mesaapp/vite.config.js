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
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Mesa de Servicio', short_name: 'Mesa de Servicio', lang: 'es',
        description: 'Mesa de servicio con asistente que funciona sin internet',
        display: 'standalone', start_url: '/', theme_color: '#611232', background_color: '#690220',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: { importScripts: ['push-sw.js'], globPatterns: ['**/*.{js,css,html,png,svg,woff2}'], navigateFallbackDenylist: [/^\/api/, /^\/socket\.io/, /^\/administracion/] }
    })
  ],
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 4173, strictPort: true, proxy }
});
