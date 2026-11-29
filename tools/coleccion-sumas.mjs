// Genera sumsudokus para la colección y los AÑADE a public/sumas/indice.json, que la app sirve
// tal cual y `npm run build` copia a dist/. Todos van en ese único fichero: cada uno ocupa unos
// cientos de bytes.
//
// Cada uno se comprueba antes de guardarlo: que se resuelve razonando en su nivel y que la
// solución es la del generador (lo que, con deducciones seguras, la hace única).
//
// Uso: node tools/coleccion-sumas.mjs [--facil 20] [--medio 20] [--salida public/sumas/indice.json]
//
// Para cambiar los que ya hay por otros nuevos del mismo nivel y con el mismo número (por
// ejemplo, tras cambiar la dificultad), sin tocar los que alguien ya ha resuelto:
//   node tools/coleccion-sumas.mjs --rehacer --conservar s0001,s0002
import fs from 'node:fs';
import path from 'node:path';
import { generarSumas, resolverSumas, NIVELES_SUMAS } from '../src/sumas.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const SALIDA = opt('salida', 'public/sumas/indice.json');
const pedidos = Object.fromEntries(Object.keys(NIVELES_SUMAS).map((n) => [n, Number(opt(n, 0))]));
const REHACER = args.includes('--rehacer');
const conservar = new Set((opt('conservar', '') ?? '').split(',').filter(Boolean));
if (!REHACER && !Object.values(pedidos).some(Boolean)) {
  console.log('Indica cuántos: node tools/coleccion-sumas.mjs --facil 20 --medio 20');
  process.exit(1);
}

const indice = fs.existsSync(SALIDA) ? JSON.parse(fs.readFileSync(SALIDA, 'utf8')) : { v: 1, sumas: [] };
const vistas = new Set(indice.sumas.map((s) => s.solucion));
let n = indice.sumas.reduce((m, s) => Math.max(m, s.n), 0);
const hoy = new Date().toISOString().slice(0, 10);
let semilla = (Date.now() ^ (Math.random() * 1e9)) >>> 0;

/** Un sumsudoku nuevo del nivel, comprobado y distinto de los que hay; devuelve sus datos. */
function componer(nivel) {
  for (;;) {
    const s = generarSumas(nivel, semilla = (semilla * 1103515245 + 12345) >>> 0);
    if (!s) continue;
    const sol = s.solucion.join('');
    if (vistas.has(sol)) continue;
    // Los números puestos fuera de jaula son jaulas de una casilla; los de dentro van aparte.
    const enJaula = new Set(s.jaulas.flatMap((j) => j.casillas));
    const sueltos = [], puestos = [];
    s.pistas.forEach((d, i) => { if (d) (enJaula.has(i) ? puestos.push([i, d]) : sueltos.push({ suma: d, casillas: [i] })); });
    const r = resolverSumas([...s.jaulas, ...sueltos], NIVELES_SUMAS[nivel], puestos);
    if (!r.nivel || r.nivel > NIVELES_SUMAS[nivel] || r.celdas.join('') !== sol) { console.log('Descartado uno que no pasa la comprobación.'); continue; }
    vistas.add(sol);
    return { nivel, generado: hoy, pistas: s.pistas.join(''), solucion: sol, jaulas: s.jaulas.map((j) => [j.suma, ...j.casillas]) };
  }
}

if (REHACER) {
  let hechos = 0;
  indice.sumas = indice.sumas.map((v) => {
    if (conservar.has(v.id)) return v;
    vistas.delete(v.solucion);
    hechos++;
    return { id: v.id, n: v.n, ...componer(v.nivel) };
  });
  console.log(`Rehechos: ${hechos}; conservados: ${indice.sumas.length - hechos}`);
}

for (const [nivel, cantidad] of Object.entries(pedidos)) {
  for (let k = 0; k < cantidad; k++) {
    n++;
    indice.sumas.push({ id: `s${String(n).padStart(4, '0')}`, n, ...componer(nivel) });
  }
  if (cantidad) console.log(`${nivel}: ${cantidad} nuevos`);
}

fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
// Uno por línea: el fichero se lee bien y los cambios en git son de una línea por sumsudoku.
const cuerpo = indice.sumas.map((s) => JSON.stringify(s)).join(',\n');
fs.writeFileSync(SALIDA, `{"v":1,"sumas":[\n${cuerpo}\n]}\n`);
const porNivel = Object.keys(NIVELES_SUMAS).map((nv) => `${indice.sumas.filter((s) => s.nivel === nv).length} ${nv}`).join(', ');
console.log(`Colección: ${indice.sumas.length} (${porNivel}) en ${SALIDA}`);
