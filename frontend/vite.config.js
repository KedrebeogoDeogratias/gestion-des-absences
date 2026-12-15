import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],

  // Le serveur de développement imite le reverse proxy Nginx de production :
  // /api/health est relayé vers http://127.0.0.1:8000/health. Le code frontend
  // utilise donc le même chemin relatif en local et sur le VPS.
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
