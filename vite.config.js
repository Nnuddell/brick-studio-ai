import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { getLanUrls } from './scripts/networkInfo.js';

function networkInfoPlugin() {
  return {
    name: 'brick-studio-network-info',
    configureServer(server) {
      server.middlewares.use('/api/network-info', (_req, res) => {
        const addr = server.httpServer?.address();
        const port = typeof addr === 'object' && addr && addr.port ? addr.port : 3000;
        const info = getLanUrls(port);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(info));
      });
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), networkInfoPlugin()],
  server: {
    host: true,
    port: 3000,
    open: true,
    proxy: {
      '/api/tripo': {
        target: 'https://api.tripo3d.ai',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/tripo/, '')
      },
      '/api/meshy': {
        target: 'https://api.meshy.ai',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/meshy/, '')
      }
    }
  }
});
