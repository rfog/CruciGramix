// Genera un crucigrama y lo exporta a PDF desde la consola, para revisar la maquetación
// sin pasar por la app.
//
// Uso: node tools/pdf-prueba.mjs [--filas 10] [--columnas 10] [--modo negros|barras] [--salida data/prueba.pdf]

import fs from 'node:fs';
import { crearDiccionario, generarMejor, palabrasDe } from '../src/generador.mjs';
import { crearPdf } from '../src/pdf.ts';

const args = Object.fromEntries(
  process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => {
    const [k, ...v] = a.trim().split(/\s+/);
    return [k, v.join(' ') || true];
  }),
);
const R = Number(args.filas ?? 10);
const C = Number(args.columnas ?? R);
const modo = args.modo ?? 'negros';
const salida = args.salida ?? 'data/prueba.pdf';

const { palabras: lexico } = JSON.parse(fs.readFileSync('public/datos/lexico.json', 'utf8'));
const pistas = new Map(lexico.map((e) => [e[0], e[3]]));
const entradas = [];
for (const [p, fr, tipo] of lexico) {
  if (p.length <= 3 && tipo === 'F') continue;
  if (p.length === 2 && tipo !== 'D') continue;
  entradas.push([p, Math.log10(fr + 1) ** 2 * (tipo === 'D' ? 1 : tipo === 'S' ? 0.3 : 0.5) * (p.length === 2 ? 0.3 : 1)]);
}
const g = generarMejor(crearDiccionario(entradas, R), {
  filas: R, columnas: C, modo, tiempoMs: 8000, semilla: Number(args.semilla ?? 7),
  maxDos: Math.round(R * R * (modo === 'negros' ? 0.04 : 0.1)),
  maxSueltas: modo === 'barras' ? Math.round(R * R * 0.05) : undefined,
});
if (!g) { console.error('Sin cuadrícula.'); process.exit(2); }

const crucigrama = {
  id: 'prueba', creado: Date.now(), titulo: args.titulo, filas: R, columnas: C, modo,
  celdas: Array.from(g.celdas), barraIzq: Array.from(g.barraIzq), barraSup: Array.from(g.barraSup),
  palabras: palabrasDe(g).map((p) => ({ ...p, pista: pistas.get(p.palabra)?.[0] ?? '(sin definición)' })),
  entradas: [],
};
const doc = crearPdf(crucigrama, { solucion: true });
fs.writeFileSync(salida, Buffer.from(doc.output('arraybuffer')));
console.log(`Escrito ${salida}: ${doc.getNumberOfPages()} páginas, ${crucigrama.palabras.length} palabras`);
