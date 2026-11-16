import { defineConfig } from 'vite';

// base relativa: la app puede servirse desde cualquier carpeta (NAS, alojamiento estático).
export default defineConfig({
  base: './',
  server: { port: 5183 },
  worker: { format: 'es' },
});
