import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const proxy = {
  '/api': 'http://127.0.0.1:4000',
  '/socket.io': { target: 'http://127.0.0.1:4000', ws: true }
};

export default defineConfig({
  base: '/administracion/',
  plugins: [react()],
  server: { port: 5174, strictPort: true, proxy },
  preview: { port: 4174, strictPort: true, proxy }
});
