// PDF de un sudoku: la cuadrícula con las pistas y, opcionalmente, la solución en una página aparte.
// Módulo sin dependencias del navegador: también se puede ejecutar con Node para probarlo.
import { jsPDF } from 'jspdf';
import type { Sudoku } from './tipos';

const ANCHO = 210, ALTO = 297, MARGEN = 15;
const NIVEL = { facil: 'fácil', medio: 'medio', dificil: 'difícil' };

export function crearPdfSudoku(s: Sudoku, opciones: { solucion?: boolean } = {}): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const titulo = s.titulo?.trim() || `${s.jaulas?.length ? 'Sumsudoku' : 'Sudoku'} ${NIVEL[s.nivel]}`;
  doc.setProperties({ title: titulo, creator: 'CruciGramix' });

  doc.setFont('times', 'bold').setFontSize(20).setTextColor(0);
  doc.text(titulo, ANCHO / 2, MARGEN + 6, { align: 'center' });
  const lado = 17;
  dibujar(doc, s.pistas, s.pistas, (ANCHO - 9 * lado) / 2, MARGEN + 16, lado);
  if (s.jaulas?.length) {
    jaulas(doc, s.jaulas, (ANCHO - 9 * lado) / 2, MARGEN + 16, lado);
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(70);
    doc.text('Cada jaula suma el número de su esquina y no repite números.', ANCHO / 2, MARGEN + 16 + 9 * lado + 8, { align: 'center' });
  }

  if (opciones.solucion) {
    doc.addPage();
    doc.setFont('times', 'bold').setFontSize(14).setTextColor(0);
    doc.text(`Solución: ${titulo}`, ANCHO / 2, MARGEN + 6, { align: 'center' });
    const ls = 10;
    dibujar(doc, s.solucion, s.pistas, (ANCHO - 9 * ls) / 2, MARGEN + 14, ls);
  }

  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal').setFontSize(6.5).setTextColor(130);
    doc.text('Compuesto con CruciGramix.', ANCHO / 2, ALTO - 8, { align: 'center' });
  }
  return doc;
}

/** Dibuja `numeros` (0 = vacía); los que coinciden con `dadas` van en negrita. */
function dibujar(doc: jsPDF, numeros: number[], dadas: number[], x0: number, y0: number, lado: number) {
  doc.setDrawColor(0);
  for (let k = 0; k <= 9; k++) {
    doc.setLineWidth(k % 3 === 0 ? 0.8 : 0.2);
    doc.line(x0 + k * lado, y0, x0 + k * lado, y0 + 9 * lado);
    doc.line(x0, y0 + k * lado, x0 + 9 * lado, y0 + k * lado);
  }
  for (let i = 0; i < 81; i++) {
    if (!numeros[i]) continue;
    const dada = dadas[i] > 0;
    doc.setFont('helvetica', dada ? 'bold' : 'normal').setFontSize(lado * 1.75).setTextColor(dada ? 0 : 90);
    doc.text(String(numeros[i]), x0 + ((i % 9) + 0.5) * lado, y0 + (Math.floor(i / 9) + 0.5) * lado, { align: 'center', baseline: 'middle' });
  }
}

/** Jaulas del sumsudoku: línea discontinua un poco hacia dentro y la suma en la esquina. */
function jaulas(doc: jsPDF, lista: number[][], x0: number, y0: number, lado: number) {
  const de = new Array(81).fill(-1);
  lista.forEach(([, ...cs], k) => cs.forEach((i) => (de[i] = k)));
  const m = lado * 0.1;
  doc.setDrawColor(60).setLineWidth(0.25).setLineDashPattern([1, 0.8], 0);
  for (let i = 0; i < 81; i++) {
    const k = de[i];
    if (k < 0) continue;
    const f = Math.floor(i / 9), c = i % 9;
    const fuera = (j: number, dentro: boolean) => !dentro || de[j] !== k;
    const t = fuera(i - 9, f > 0), b = fuera(i + 9, f < 8), l = fuera(i - 1, c > 0), r = fuera(i + 1, c < 8);
    const x1 = x0 + c * lado, y1 = y0 + f * lado, x2 = x1 + lado, y2 = y1 + lado;
    const xa = l ? x1 + m : x1, xb = r ? x2 - m : x2, ya = t ? y1 + m : y1, yb = b ? y2 - m : y2;
    if (t) doc.line(xa, y1 + m, xb, y1 + m);
    if (b) doc.line(xa, y2 - m, xb, y2 - m);
    if (l) doc.line(x1 + m, ya, x1 + m, yb);
    if (r) doc.line(x2 - m, ya, x2 - m, yb);
  }
  doc.setLineDashPattern([], 0);
  doc.setFont('helvetica', 'bold').setFontSize(lado * 0.55).setTextColor(0);
  for (const [suma, primera] of lista) {
    doc.text(String(suma), x0 + (primera % 9) * lado + m * 1.3, y0 + Math.floor(primera / 9) * lado + m * 1.3, { baseline: 'top' });
  }
}
