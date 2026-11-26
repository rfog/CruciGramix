import { defineConfig } from 'vite';
// @ts-ignore: módulo JavaScript sin tipos
import { crearManejador } from './deploy/nas/api/servidor.mjs';

// base relativa: la app puede servirse desde cualquier carpeta (NAS, alojamiento estático).
export default defineConfig({
  base: './',
  server: { port: 5183 },
  worker: { format: 'es' },
  // En desarrollo, el mismo servicio de resueltos compartidos que en el docker (data/ no va a git).
  plugins: [{
    name: 'resueltos-compartidos',
    configureServer(server) { server.middlewares.use(crearManejador('data/resueltos-dev.json')); },
  }],
});
