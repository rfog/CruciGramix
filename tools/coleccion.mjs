// Genera crucigramas para la colección: sin el límite de tiempo del móvil, en paralelo (un
// hilo por núcleo) y con las mismas pistas que la app (las del paquete public/datos/lexico.json,
// así que hay que ejecutar antes `npm run datos`).
//
// Cada ejecución AÑADE crucigramas a la colección: un archivo JSON por crucigrama y un índice
// (indice.json) en la carpeta de salida, que por defecto está dentro de public/ para que la app
// la sirva tal cual y `npm run build` la copie a dist/. Se puede cortar con Ctrl+C: lo que ya
// estaba terminado queda guardado.
//
// Las palabras de 4 letras o más que ya salen en la colección pesan mucho menos, para que no se
// repitan de un crucigrama a otro mientras haya alternativas.
//
// Uso: node tools/coleccion.mjs [--tamano 15x15] [--modo negros|barras] [--cantidad 10]
//        [--tiempo 300] [--hilos N] [--salida public/coleccion] [--datos public/datos/lexico.json]
//
// --tiempo son segundos por crucigrama, con un tope de 1200 (20 min); --hilos, cuántos se
// componen a la vez (por defecto, los núcleos lógicos menos dos).
//
// Medido el 11-11-2026 con 15×15 negras, 14 a la vez en un Ryzen 9 8945HS (8 núcleos, 16 hilos):
// 1 min 16,9 % de negras, 5 min 16,0 %, 20 min 15,1 %, 1 h 15,0 %. Pasados 20 min no mejora,
// de ahí el tope; 5 min dan la mayor parte de la mejora a la cuarta parte del coste.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { crearDiccionario, generarMejor, palabrasDe, NEGRO } from '../src/generador.mjs';

const PESO_REPETIDA = 0.05;
const TIEMPO_DEFECTO = 300; // segundos
const TIEMPO_TOPE = 1200;

// Peso de cada palabra, igual que en la app (src/trabajador.ts).
function entradasBase(lexico) {
  const res = [];
  for (const [p, fr, tipo] of lexico) {
    if (p.length <= 3 && tipo === 'F') continue;
    if (p.length === 2 && tipo !== 'D') continue;
    res.push([p, Math.log10(fr + 1) ** 2 * (tipo === 'D' ? 1 : tipo === 'S' ? 0.3 : 0.5) * (p.length === 2 ? 0.3 : 1)]);
  }
  return res;
}

if (!isMainThread) {
  // --- Hilo de trabajo: compone un crucigrama por mensaje. ---
  const lexico = JSON.parse(fs.readFileSync(workerData.datos, 'utf8')).palabras;
  const base = entradasBase(lexico);
  parentPort.on('message', (t) => {
    const usadas = new Set(t.usadas);
    const entradas = base.map(([p, w]) => [p, usadas.has(p) ? w * PESO_REPETIDA : w]);
    const dic = crearDiccionario(entradas, Math.max(t.filas, t.columnas));
    const casillas = t.filas * t.columnas;
    const g = generarMejor(dic, {
      filas: t.filas, columnas: t.columnas, modo: t.modo, tiempoMs: t.tiempoMs, semilla: t.semilla,
      maxDos: Math.round(casillas * (t.modo === 'negros' ? 0.04 : 0.1)),
      maxSueltas: t.modo === 'barras' ? Math.round(casillas * 0.05) : undefined,
    });
    if (!g) return parentPort.postMessage({ ok: false });
    parentPort.postMessage({
      ok: true,
      celdas: Array.from(g.celdas), barraIzq: Array.from(g.barraIzq), barraSup: Array.from(g.barraSup),
      palabras: palabrasDe(g), cortes: g.cortes, dos: g.dos, sueltas: g.sueltas,
    });
  });
} else {
  // --- Hilo principal ---
  const args = Object.fromEntries(
    process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => {
      const [k, ...v] = a.trim().split(/\s+/);
      return [k, v.join(' ') || true];
    }),
  );
  const [R, C] = String(args.tamano ?? '15x15').toLowerCase().split(/[x×]/).map(Number);
  const modo = args.modo ?? 'negros';
  const CANTIDAD = Number(args.cantidad ?? 10);
  const pedido = Number(args.tiempo ?? TIEMPO_DEFECTO);
  if (pedido > TIEMPO_TOPE) console.log(`--tiempo ${pedido} supera el tope; se usan ${TIEMPO_TOPE} s (más tiempo no mejora el resultado).`);
  const TIEMPO_MS = Math.min(pedido, TIEMPO_TOPE) * 1000;
  const HILOS = Math.min(CANTIDAD, Number(args.hilos ?? Math.max(1, os.cpus().length - 2)));
  const SALIDA = args.salida ?? 'public/coleccion';
  const DATOS = args.datos ?? 'public/datos/lexico.json';

  if (!(R >= 4 && C >= 4 && R <= 21 && C <= 21) || !['negros', 'barras'].includes(modo) || !(CANTIDAD > 0) || !(TIEMPO_MS > 0)) {
    console.error('Parámetros no válidos. Ejemplo: --tamano 15x15 --modo negros --cantidad 10 --tiempo 120');
    process.exit(1);
  }
  if (!fs.existsSync(DATOS)) { console.error(`No está ${DATOS}: ejecuta antes «npm run datos».`); process.exit(1); }

  const lexico = JSON.parse(fs.readFileSync(DATOS, 'utf8')).palabras;
  const pistas = new Map(lexico.map((e) => [e[0], e[3]]));

  fs.mkdirSync(SALIDA, { recursive: true });
  const rutaIndice = path.join(SALIDA, 'indice.json');
  const indice = fs.existsSync(rutaIndice) ? JSON.parse(fs.readFileSync(rutaIndice, 'utf8')) : { v: 1, crucigramas: [] };
  const usadas = new Set();
  for (const e of indice.crucigramas) {
    try {
      const c = JSON.parse(fs.readFileSync(path.join(SALIDA, `${e.id}.json`), 'utf8'));
      for (const p of c.palabras) if (p.palabra.length >= 4) usadas.add(p.palabra);
    } catch { /* archivo borrado a mano: no cuenta */ }
  }
  let numero = indice.crucigramas.reduce((m, e) => Math.max(m, e.n), 0);

  console.log(`${CANTIDAD} crucigramas de ${R}×${C} (${modo}), ${TIEMPO_MS / 1000} s cada uno, ${HILOS} a la vez.`);
  console.log(`Colección actual: ${indice.crucigramas.length} crucigramas, ${usadas.size} palabras ya usadas.`);
  const t0 = Date.now();

  // Pista elegida al azar entre las del léxico, con azar reproducible por crucigrama.
  const azarDe = (semilla) => {
    let x = semilla;
    return () => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return x / 0x80000000; };
  };

  const guardar = (r, semilla) => {
    const azar = azarDe(semilla);
    const palabras = [];
    for (const p of r.palabras) {
      const ps = pistas.get(p.palabra);
      if (!ps?.length) return null; // sin pista: se descarta el crucigrama
      palabras.push({ ...p, pista: ps[Math.floor(azar() * ps.length)] });
    }
    const n = ++numero;
    const id = String(n).padStart(4, '0');
    const negras = r.celdas.filter((x) => x === NEGRO).length;
    const crucigrama = { filas: R, columnas: C, modo, celdas: r.celdas, barraIzq: r.barraIzq, barraSup: r.barraSup, palabras };
    fs.writeFileSync(path.join(SALIDA, `${id}.json`), JSON.stringify(crucigrama));
    indice.crucigramas.push({
      id, n, filas: R, columnas: C, modo, palabras: palabras.length,
      ...(modo === 'negros' ? { negras } : { barras: r.cortes }),
      generado: new Date().toISOString().slice(0, 10),
    });
    indice.generado = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(rutaIndice, JSON.stringify(indice, null, 1));
    for (const p of palabras) if (p.palabra.length >= 4) usadas.add(p.palabra);
    const detalle = modo === 'negros' ? `${negras} negras (${((100 * negras) / (R * C)).toFixed(1)} %)` : `${r.cortes} barras, ${r.sueltas} letras sueltas`;
    return `nº ${n}: ${detalle}, ${palabras.length} palabras, ${r.dos} de 2 letras`;
  };

  let encargados = 0, hechos = 0, fallidos = 0;
  const semillaBase = (Date.now() % 1e9) | 0;
  await new Promise((terminar) => {
    let activos = 0;
    const lanzar = (w) => {
      if (hechos + activos >= CANTIDAD || fallidos > CANTIDAD * 2) {
        w.terminate();
        if (!activos) terminar();
        return;
      }
      activos++;
      const semilla = semillaBase + 7919 * ++encargados;
      w.once('message', (r) => {
        activos--;
        const linea = r.ok ? guardar(r, semilla) : null;
        if (linea) { hechos++; console.log(`[${hechos}/${CANTIDAD}] ${linea}`); }
        else { fallidos++; console.log(r.ok ? 'Descartado: alguna palabra no tiene pista.' : 'Sin solución en el tiempo dado; se repite.'); }
        lanzar(w);
      });
      w.postMessage({ filas: R, columnas: C, modo, tiempoMs: TIEMPO_MS, semilla, usadas: [...usadas] });
    };
    for (let i = 0; i < HILOS; i++) {
      const w = new Worker(new URL(import.meta.url), { workerData: { datos: DATOS } });
      w.on('error', (e) => { console.error(e); process.exit(1); });
      lanzar(w);
    }
  });
  console.log(`Hechos: ${hechos} en ${Math.round((Date.now() - t0) / 1000)} s. La colección tiene ${indice.crucigramas.length}.`);
}
