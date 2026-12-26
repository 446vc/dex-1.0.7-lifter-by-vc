import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { host: '0.0.0.0', allowedHosts: true },
  preview: { host: '0.0.0.0', allowedHosts: true },
  build: { rollupOptions: { output: { manualChunks: { editor: ['@codemirror/state', '@codemirror/view', '@codemirror/language', '@codemirror/legacy-modes/mode/lua', '@codemirror/commands'], react: ['react', 'react-dom'] } } } },
});
