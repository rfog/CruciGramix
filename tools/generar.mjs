// Prototipo de consola del generador de cuadrículas.
//
// Uso: node tools/generar.mjs [--filas 10] [--columnas 10] [--modo negros|barras]
//        [--min-frec 300] [--semilla 1] [--tiempo 15] [--max-dos N] [--max-sueltas N] [--apretar]
//        [--intentos 4] [--max-nodos filas*columnas*5000] [--cortes-desde N]
//        [--propias "PALABRA,OTRA,..."] [--pistas] [--palabras ruta]

import fs from 'node:fs';
import readline from 'node:readline';
import { crearDiccionario, generarMejor, palabrasDe, dibujar, NEGRO } from '../src/generador.mjs';
import { generarConPropias } from '../src/propias.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => {
    const [k, ...v] = a.trim().split(/\s+/);
    return [k, v.join(' ') || true];
  }),
);
const R = Number(args.filas ?? 10);
const C = Number(args.columnas ?? R);
const modo = args.modo ?? 'negros';
const MIN_FREC = Number(args['min-frec'] ?? 300);
const RUTA = args.palabras ?? 'data/palabras.tsv';

// Peso de cada palabra: crece con la frecuencia de uso; las que solo existen como forma
// flexiva (conjugaciones, plurales) valen menos porque su pista es peor.
const t0 = Date.now();
const frec = new Map();
const entradas = [];
for (const l of fs.readFileSync(RUTA, 'utf8').split('\n')) {
  if (!l) continue;
  const [p, f, tipo] = l.split('\t');
  const fr = Number(f);
  if (fr < MIN_FREC) continue;
  // Las palabras de 2 y 3 letras son el relleno que más afea un crucigrama: solo se admiten
  // las que tienen acepción propia, y las de 2 pesan menos para que se usen lo justo.
  // Las siglas y nombres propios (tipo S) se admiten desde 3 letras, con poco peso.
  if (p.length <= 3 && tipo === 'F') continue;
  if (p.length === 2 && tipo !== 'D') continue;
  frec.set(p, fr);
  const w = Math.log10(fr + 1) ** 2 * (tipo === 'D' ? 1 : tipo === 'S' ? 0.3 : 0.5) * (p.length === 2 ? 0.3 : 1);
  entradas.push([p, w]);
}
// Palabras propias: se añaden al diccionario aunque no estén en el léxico.
const propias = args.propias ? String(args.propias).split(',').map((x) => x.trim().toUpperCase()).filter(Boolean) : [];
for (const p of propias) {
  if (!frec.has(p)) { frec.set(p, 0); entradas.push([p, 20]); }
}
const dic = crearDiccionario(entradas, Math.max(R, C));
const tDic = Date.now() - t0;

const t1 = Date.now();
const opcionesGen = {
  filas: R, columnas: C, modo,
  semilla: Number(args.semilla ?? 1),
  intentos: Number(args.intentos ?? 4),
  maxNodos: args['max-nodos'] !== undefined ? Number(args['max-nodos']) : undefined,
  tiempoMs: Number(args.tiempo ?? 15) * 1000,
  // Cupo de palabras de dos letras: en torno al 4 % de las casillas con negros; con barras
  // todas las casillas se cruzan y hacen falta bastantes más.
  maxDos: args['max-dos'] !== undefined ? Number(args['max-dos']) : Math.round(R * C * (modo === 'negros' ? 0.04 : 0.1)),
  // Cupo de letras sueltas (tramos de una letra entre cortes): solo se limita con barras.
  maxSueltas: args['max-sueltas'] !== undefined ? Number(args['max-sueltas']) : modo === 'barras' ? Math.round(R * C * 0.05) : undefined,
  apretar: args.apretar ? true : undefined,
  cortesDesde: args['cortes-desde'] !== undefined ? Number(args['cortes-desde']) : undefined,
};
const g = propias.length ? generarConPropias(dic, opcionesGen, propias) : generarMejor(dic, opcionesGen);
const tGen = Date.now() - t1;

console.log(`Diccionario: ${dic.palabras} palabras de hasta ${Math.max(R, C)} letras (frecuencia >= ${MIN_FREC}), ${tDic} ms`);
if (!g) {
  console.log(`Sin solución para ${R}x${C} en modo ${modo} (${tGen} ms).`);
  process.exit(2);
}
const palabras = palabrasDe(g);
if (propias.length) {
  const faltan = propias.filter((p) => !palabras.some((x) => x.palabra === p));
  console.log(`Palabras propias colocadas: ${g.fijas.map((f) => `${f.palabra} (${f.sentido}${(f.sentido === 'H' ? f.fila : f.columna) + 1})`).join(', ')}; colocaciones probadas: ${g.colocaciones}`);
  if (faltan.length) { console.log(`FALTAN PALABRAS PROPIAS: ${faltan.join(', ')}`); process.exit(3); }
}

// Verificación independiente de la búsqueda: todas las palabras existen, ninguna se repite
// y toda casilla blanca pertenece al menos a una palabra.
{
  const errores = [];
  const vistas = new Set();
  const cubierta = new Uint8Array(R * C);
  for (const p of palabras) {
    if (!frec.has(p.palabra)) errores.push(`no está en el diccionario: ${p.palabra}`);
    if (vistas.has(p.palabra)) errores.push(`repetida: ${p.palabra}`);
    vistas.add(p.palabra);
    for (let i = 0; i < p.palabra.length; i++) cubierta[p.sentido === 'H' ? p.fila * C + p.columna + i : (p.fila + i) * C + p.columna] = 1;
  }
  for (let i = 0; i < R * C; i++) if (g.celdas[i] !== NEGRO && !cubierta[i]) errores.push(`casilla suelta en fila ${((i / C) | 0) + 1}, columna ${(i % C) + 1}`);
  if (errores.length) { console.log(dibujar(g)); console.log('CUADRÍCULA INVÁLIDA:\n  ' + errores.join('\n  ')); process.exit(3); }
}

const negros = g.celdas.reduce((n, x) => n + (x === NEGRO ? 1 : 0), 0);
const cortas = palabras.filter((p) => p.palabra.length === 2).length;
const mediaLetras = palabras.reduce((n, p) => n + p.palabra.length, 0) / palabras.length;
const frs = palabras.map((p) => frec.get(p.palabra) ?? 0).sort((a, b) => a - b);
console.log(dibujar(g));
console.log(
  `${R}x${C} ${modo}: ` +
  (modo === 'negros' ? `${negros} negros (${((100 * negros) / (R * C)).toFixed(1)} %)` : `${g.cortes} barras`) +
  `, ${palabras.length} palabras (${cortas} de 2 letras, ${g.sueltas} letras sueltas), media ${mediaLetras.toFixed(1)} letras, ` +
  `frecuencia mediana ${frs[frs.length >> 1]}, mínima ${frs[0]}; ${tGen} ms, ${g.pruebas} pruebas`,
);

if (args.pistas) {
  // Una pista por palabra: la de la IA si existe; si no, la primera acepción apta; si no, la forma.
  const buscadas = new Set(palabras.map((p) => p.palabra));
  const fichas = new Map();
  const rl = readline.createInterface({ input: fs.createReadStream('data/lexico.jsonl'), crlfDelay: Infinity });
  for await (const l of rl) {
    const fin = l.indexOf('"', 6);
    if (buscadas.has(l.slice(6, fin))) fichas.set(l.slice(6, fin), JSON.parse(l));
  }
  const pista = (p) => {
    const f = fichas.get(p);
    if (!f) return '?';
    const d = f.defs.find((x) => !x.x);
    if (d) return d.t;
    return f.formas[0] ? `[${f.formas[0].de}] ${f.formas[0].t}` : '?';
  };
  for (const [sentido, titulo] of [['H', 'HORIZONTALES'], ['V', 'VERTICALES']]) {
    console.log(`\n${titulo}`);
    const lineas = new Map();
    for (const p of palabras.filter((x) => x.sentido === sentido)) {
      const n = (sentido === 'H' ? p.fila : p.columna) + 1;
      if (!lineas.has(n)) lineas.set(n, []);
      lineas.get(n).push(`${p.palabra}: ${pista(p.palabra).slice(0, 90)}`);
    }
    for (const [n, ps] of [...lineas.entries()].sort((a, b) => a[0] - b[0])) console.log(`${n}. ${ps.join(' — ')}`);
  }
}
