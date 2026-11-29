// Prueba de consola del generador de sumsudokus: compone unos cuantos de cada nivel y comprueba,
// con una vuelta atrás independiente del razonamiento, que tienen solución única y que es la
// que da el generador. Mide también el tiempo, las jaulas y los números puestos.
//
// Uso: node tools/sumas.mjs [--cantidad 10] [--nivel facil|medio] [--ver]
import { generarSumas, resolverSumas, COMBOS, NIVELES_SUMAS } from '../src/sumas.mjs';
import { UNIDADES, UNIDADES_DE } from '../src/sudoku.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const CANTIDAD = Number(opt('cantidad', 10));
const niveles = opt('nivel') ? [opt('nivel')] : Object.keys(NIVELES_SUMAS);
const VER = args.includes('--ver');

const bit = (d) => 1 << d;
const VECINAS = Array.from({ length: 81 }, (_, i) => {
  const s = new Set();
  for (const u of UNIDADES_DE[i]) for (const j of UNIDADES[u]) if (j !== i) s.add(j);
  return [...s];
});

/** Cuenta soluciones (hasta `tope`) con las jaulas y los números puestos. */
function contar(pistas, jaulas, tope = 2) {
  const todas = [...jaulas];
  const de = new Int16Array(81).fill(-1);
  todas.forEach((j, k) => j.casillas.forEach((i) => (de[i] = k)));
  // Los números puestos fuera de jaula son jaulas de una casilla.
  pistas.forEach((d, i) => { if (d && de[i] < 0) { de[i] = todas.length; todas.push({ suma: d, casillas: [i] }); } });
  const g = new Array(81).fill(0), usado = new Uint16Array(todas.length);
  const resto = todas.map((j) => j.suma), libres = todas.map((j) => j.casillas.length);
  // Los de dentro de una jaula se ponen de entrada.
  pistas.forEach((d, i) => {
    const k = de[i];
    if (d && todas[k].casillas.length > 1) { g[i] = d; usado[k] |= bit(d); resto[k] -= d; libres[k]--; }
  });
  let n = 0;
  const posibles = (i) => {
    let m = 0x3fe;
    for (const j of VECINAS[i]) if (g[j]) m &= ~bit(g[j]);
    const k = de[i];
    let r = 0;
    for (const c of COMBOS[libres[k]][resto[k]] ?? []) if (!(c & usado[k])) r |= c;
    return m & r & ~usado[k];
  };
  (function paso() {
    let mejor = -1, mm = 0, menos = 10;
    for (let i = 0; i < 81; i++) if (!g[i]) {
      const m = posibles(i);
      let c = 0; for (let x = m; x; x &= x - 1) c++;
      if (c < menos) { menos = c; mejor = i; mm = m; if (c <= 1) break; }
    }
    if (mejor < 0) { n++; return; }
    const k = de[mejor];
    for (let d = 1; d <= 9; d++) if (mm & bit(d)) {
      g[mejor] = d; usado[k] |= bit(d); resto[k] -= d; libres[k]--;
      paso();
      g[mejor] = 0; usado[k] &= ~bit(d); resto[k] += d; libres[k]++;
      if (n >= tope) return;
    }
  })();
  return n;
}

function dibujar(s) {
  const id = new Array(81).fill(-1);
  s.jaulas.forEach((j, k) => j.casillas.forEach((i) => (id[i] = k)));
  let t = '';
  for (let i = 0; i < 81; i++) {
    const k = id[i];
    t += s.pistas[i] ? `  [${s.pistas[i]}]` : k >= 0 && s.jaulas[k].casillas[0] === i ? String(s.jaulas[k].suma).padStart(5) : '    ·';
    if (i % 9 === 8) t += '\n';
  }
  return t;
}

let errores = 0;
for (const nivel of niveles) {
  const tiempos = [], jaulas = [], dadas = [];
  let fallos = 0;
  for (let k = 0; k < CANTIDAD; k++) {
    const t0 = performance.now();
    const s = generarSumas(nivel, 1000 + k * 7919 + nivel.length);
    tiempos.push(performance.now() - t0);
    if (!s) { fallos++; continue; }
    jaulas.push(s.jaulas.length);
    dadas.push(s.pistas.filter(Boolean).length);
    const unica = contar(s.pistas, s.jaulas) === 1;
    const enJaula = new Set(s.jaulas.flatMap((j) => j.casillas));
    const sueltos = [], puestos = [];
    s.pistas.forEach((d, i) => { if (d) (enJaula.has(i) ? puestos.push([i, d]) : sueltos.push({ suma: d, casillas: [i] })); });
    const r = resolverSumas([...s.jaulas, ...sueltos], 2, puestos);
    const bien = r.celdas.every((x, i) => x === s.solucion[i]);
    const suman = s.jaulas.every((j) => j.casillas.reduce((a, i) => a + s.solucion[i], 0) === j.suma);
    // Con los números destapados puede bastar un nivel menos: lo que cuenta es no pasarse.
    if (!unica || !bien || !suman || !r.nivel || r.nivel > NIVELES_SUMAS[nivel]) {
      errores++;
      console.log(`ERROR ${nivel}: única=${unica} razonando=${bien} sumas=${suman} nivel=${r.nivel}`);
    }
    if (VER && k === 0) console.log(`\n${nivel}:\n${dibujar(s)}`);
  }
  tiempos.sort((a, b) => a - b);
  const media = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
  console.log(`${nivel}: ${jaulas.length}/${CANTIDAD} (sin salir ${fallos}), jaulas ${Math.min(...jaulas)}-${Math.max(...jaulas)} (media ${media(jaulas)}), ` +
    `puestos ${Math.min(...dadas)}-${Math.max(...dadas)} (media ${media(dadas)}), ` +
    `tiempo mediana ${tiempos[tiempos.length >> 1].toFixed(0)} ms, máx ${tiempos[tiempos.length - 1].toFixed(0)} ms`);
}
process.exit(errores ? 1 : 0);
