// PDF de un sudoku: la cuadrícula con las pistas y, opcionalmente, la solución en una página aparte.
// Módulo sin dependencias del navegador: también se puede ejecutar con Node para probarlo.
import { jsPDF } from 'jspdf';
import type { Sudoku } from './tipos';

const ANCHO = 210, ALTO = 297, MARGEN = 15;
const NIVEL = { facil: 'fácil', medio: 'medio', dificil: 'difícil' };

export function crearPdfSudoku(s: Sudoku, opciones: { solucion?: boolean } = {}): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const titulo = s.titulo?.trim() || `Sudoku ${NIVEL[s.nivel]}`;
  doc.setProperties({ title: titulo, creator: 'CruciGramix' });

  doc.setFont('times', 'bold').setFontSize(20).setTextColor(0);
  doc.text(titulo, ANCHO / 2, MARGEN + 6, { align: 'center' });
  const lado = 17;
  dibujar(doc, s.pistas, s.pistas, (ANCHO - 9 * lado) / 2, MARGEN + 16, lado);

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
