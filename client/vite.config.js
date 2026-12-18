import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// "npm run dev:https" serves the app over HTTPS on your Wi-Fi so phones can use the
// live camera for QR codes (browsers only allow the camera on HTTPS or localhost).
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'https' ? [basicSsl()] : [])],
  server: {
    host: true, // reachable from phones on the same Wi-Fi
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:5000' },
    },
  },
}));
