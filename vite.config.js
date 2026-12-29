import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import obfuscateHandler from './api/obfuscate.js';
import healthHandler from './api/health.js';
import scriptHandler from './api/s/[id].js';

// Runs the real /api handlers inside `npm run dev` too, so hosted
// loadstrings can be tested locally at /s/:id?k=...
function tungvctungApi() {
  return {
    name: 'tungvctung-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || '';
        try {
          const parsed = new URL(url, 'http://localhost');
          if (parsed.pathname === '/api/obfuscate') {
            req.query = Object.fromEntries(parsed.searchParams);
            await obfuscateHandler(req, res);
            return;
          }
          if (parsed.pathname === '/api/health') {
            await healthHandler(req, res);
            return;
          }
          const match = parsed.pathname.match(/^\/api\/s\/([A-Za-z0-9]+)$/) || parsed.pathname.match(/^\/s\/([A-Za-z0-9]+)$/);
          if (match) {
            req.query = { id: match[1], ...Object.fromEntries(parsed.searchParams) };
            await scriptHandler(req, res);
            return;
          }
        } catch (err) {
          console.error(err);
          if (!res.headersSent) { res.statusCode = 500; res.end('tungvctung api error'); }
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tungvctungApi()],
  server: { host: '0.0.0.0', allowedHosts: true },
  preview: { host: '0.0.0.0', allowedHosts: true },
  build: { rollupOptions: { output: { manualChunks: { editor: ['@codemirror/state', '@codemirror/view', '@codemirror/language', '@codemirror/legacy-modes/mode/lua', '@codemirror/commands'], react: ['react', 'react-dom'] } } } },
});
