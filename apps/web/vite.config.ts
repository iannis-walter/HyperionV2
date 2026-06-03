import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Le front parle à l'API et au WS via le même origin en dev.
      // 127.0.0.1 (pas localhost) pour éviter une résolution IPv6 ::1 alors que
      // le serveur écoute en IPv4.
      '/api': 'http://127.0.0.1:3001',
      '/ws': { target: 'ws://127.0.0.1:3001', ws: true },
    },
  },
});
