// Prueba de consola del generador de sudokus: compone unos cuantos de cada nivel, comprueba que
// tienen solución única y que resolviéndolos razonando se llega a esa solución, y mide el tiempo.
//
// Uso: node tools/sudoku.mjs [--cantidad 10] [--nivel facil|medio|dificil] [--ver]
import { generarSudoku, contarSoluciones, resolverRazonando, NIVELES } from '../src/sudoku.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const CANTIDAD = Number(opt('cantidad', 10));
const niveles = opt('nivel') ? [opt('nivel')] : Object.keys(NIVELES);
const VER = args.includes('--ver');

const dibujar = (g) => g.map((x, i) => (x || '.') + (i % 9 === 8 ? '\n' : (i % 3 === 2 ? ' | ' : ' '))).join('')
  .split('\n').map((l, r) => (r && r % 3 === 0 && l ? `------+-------+------\n${l}` : l)).join('\n');

let errores = 0;
for (const nivel of niveles) {
  const tiempos = [], pistas = [];
  for (let k = 0; k < CANTIDAD; k++) {
    const t0 = performance.now();
    const s = generarSudoku(nivel, 1000 + k * 7919 + nivel.length);
    tiempos.push(performance.now() - t0);
    if (!s) { console.log(`${nivel}: no se consiguió`); errores++; continue; }
    pistas.push(s.pistas.filter(Boolean).length);
    const unica = contarSoluciones(s.pistas, 2) === 1;
    const r = resolverRazonando(s.pistas);
    const bien = r.celdas.every((x, i) => x === s.solucion[i]);
    if (!unica || !bien || r.nivel !== NIVELES[nivel]) {
      errores++;
      console.log(`ERROR ${nivel}: única=${unica} razonando=${bien} nivel=${r.nivel}`);
    }
    if (VER && k === 0) console.log(`\n${nivel}:\n${dibujar(s.pistas)}`);
  }
  tiempos.sort((a, b) => a - b);
  const media = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(`${nivel}: ${pistas.length}/${CANTIDAD}, pistas ${Math.min(...pistas)}-${Math.max(...pistas)} (media ${media(pistas).toFixed(1)}), ` +
    `tiempo mediana ${tiempos[tiempos.length >> 1].toFixed(0)} ms, máx ${tiempos[tiempos.length - 1].toFixed(0)} ms`);
}
process.exit(errores ? 1 : 0);
