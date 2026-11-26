// Servicio de resueltos compartidos de CruciGramix: guarda qué crucigramas y sumsudokus de las
// colecciones se han resuelto, para que lo resuelto en un dispositivo salga resuelto en todos.
// Sin dependencias: solo Node. En el docker lo pone en marcha compose.yaml y nginx le pasa /api/.
//
//   GET  /api/resueltos            -> { "crucigramas": [ids], "sumas": [ids] }
//   POST /api/resueltos  (JSON con la misma forma) -> los añade y responde con todos
//
// No hay usuarios: es una sola lista para la casa. Se guarda en ESTADO (por defecto
// /datos/resueltos.json, un volumen que la publicación de la app no toca).
//
// También lo usa vite.config.ts en desarrollo, con crearManejador().
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const COLECCIONES = ['crucigramas', 'sumas'];
const ID = /^[\w-]{1,40}$/;
const MAX_POR_COLECCION = 100_000;
const MAX_CUERPO = 256 * 1024;

/** Devuelve (req, res, siguiente) que atiende /api/resueltos y deja pasar lo demás. */
export function crearManejador(fichero) {
  let estado = { crucigramas: [], sumas: [] };
  try {
    const leido = JSON.parse(fs.readFileSync(fichero, 'utf8'));
    for (const c of COLECCIONES) if (Array.isArray(leido[c])) estado[c] = leido[c].filter((x) => typeof x === 'string' && ID.test(x));
  } catch { /* primera vez o fichero dañado: se empieza vacío */ }

  const guardar = () => {
    fs.mkdirSync(path.dirname(fichero), { recursive: true });
    const tmp = `${fichero}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(estado));
    fs.renameSync(tmp, fichero); // de una vez: un corte a medias no deja el fichero roto
  };
  const responder = (res, codigo, cuerpo) => {
    res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(cuerpo));
  };

  return (req, res, siguiente) => {
    const ruta = new URL(req.url ?? '/', 'http://x').pathname;
    if (!ruta.endsWith('/api/resueltos')) return siguiente ? siguiente() : responder(res, 404, { error: 'no existe' });
    if (req.method === 'GET') return responder(res, 200, estado);
    if (req.method !== 'POST') return responder(res, 405, { error: 'método no admitido' });
    let cuerpo = '';
    let demasiado = false;
    req.on('data', (t) => { cuerpo += t; if (cuerpo.length > MAX_CUERPO) { demasiado = true; req.destroy(); } });
    req.on('end', () => {
      if (demasiado) return;
      let pedido;
      try { pedido = JSON.parse(cuerpo); } catch { return responder(res, 400, { error: 'JSON no válido' }); }
      let cambios = false;
      for (const c of COLECCIONES) {
        if (!Array.isArray(pedido?.[c])) continue;
        const ya = new Set(estado[c]);
        for (const id of pedido[c]) {
          if (typeof id !== 'string' || !ID.test(id) || ya.has(id) || ya.size >= MAX_POR_COLECCION) continue;
          ya.add(id);
          estado[c].push(id);
          cambios = true;
        }
      }
      if (cambios) {
        try { guardar(); } catch (e) { console.error('No se ha podido guardar:', e); return responder(res, 500, { error: 'no se ha podido guardar' }); }
      }
      responder(res, 200, estado);
    });
  };
}

// Ejecutado directamente: servidor propio (el del docker).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const PUERTO = Number(process.env.PUERTO ?? 8080);
  const ESTADO = process.env.ESTADO ?? '/datos/resueltos.json';
  const manejar = crearManejador(ESTADO);
  http.createServer((req, res) => manejar(req, res)).listen(PUERTO, () => console.log(`Resueltos compartidos en el puerto ${PUERTO} (${ESTADO})`));
}
