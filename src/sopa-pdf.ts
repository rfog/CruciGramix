// PDF de una sopa de letras: cuadrícula arriba, lista de palabras debajo y, opcionalmente, la
// solución en una página aparte con las palabras rodeadas.
// Módulo sin dependencias del navegador: también se puede ejecutar con Node para probarlo.
import { jsPDF } from 'jspdf';
import type { Sopa } from './tipos';

const ANCHO = 210, ALTO = 297, MARGEN = 15;
const UTIL = ANCHO - 2 * MARGEN;

// Las fuentes estándar de PDF solo cubren Windows-1252: lo que quede fuera se sustituye.
const limpiar = (t: string) => [...t].map((ch) => (ch.charCodeAt(0) <= 255 ? ch : '?')).join('');

export function crearPdfSopa(s: Sopa, opciones: { solucion?: boolean } = {}): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const R = s.filas, C = s.columnas;
  const titulo = limpiar(s.titulo?.trim() || 'Sopa de letras');
  doc.setProperties({ title: titulo, creator: 'CruciGramix' });

  doc.setFont('times', 'bold').setFontSize(20).setTextColor(0);
  doc.text(titulo, ANCHO / 2, MARGEN + 6, { align: 'center' });

  const lado = Math.min(10, UTIL / C, 165 / R);
  const y0 = MARGEN + 14;
  dibujar(doc, s, (ANCHO - C * lado) / 2, y0, lado, false);

  // Lista de palabras en columnas, de arriba abajo.
  const COLS = 4, INTERLINEA = 5.2;
  const porColumna = Math.ceil(s.palabras.length / COLS);
  const yLista = y0 + R * lado + 10;
  doc.setFont('helvetica', 'normal').setFontSize(10.5).setTextColor(0);
  s.palabras.forEach((p, k) => {
    const col = Math.floor(k / porColumna), fila = k % porColumna;
    doc.text(limpiar(p.texto), MARGEN + 4 + col * (UTIL / COLS), yLista + fila * INTERLINEA);
  });

  if (opciones.solucion) {
    doc.addPage();
    doc.setFont('times', 'bold').setFontSize(14).setTextColor(0);
    doc.text(`Solución: ${titulo}`, ANCHO / 2, MARGEN + 6, { align: 'center' });
    const ls = Math.min(8, UTIL / C, 200 / R);
    dibujar(doc, s, (ANCHO - C * ls) / 2, MARGEN + 14, ls, true);
  }

  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal').setFontSize(6.5).setTextColor(130);
    doc.text('Compuesto con CruciGramix. Palabras del Wikcionario en español (CC BY-SA).', ANCHO / 2, ALTO - 8, { align: 'center' });
  }
  return doc;
}

function dibujar(doc: jsPDF, s: Sopa, x0: number, y0: number, lado: number, conSolucion: boolean) {
  const R = s.filas, C = s.columnas;
  // Las palabras, rodeadas: un trazo grueso de puntas redondas bajo las letras.
  if (conSolucion) {
    doc.setDrawColor(205, 205, 205).setLineWidth(lado * 0.74).setLineCap('round');
    for (const p of s.palabras) {
      const n = p.palabra.length - 1;
      doc.line(
        x0 + (p.columna + 0.5) * lado, y0 + (p.fila + 0.5) * lado,
        x0 + (p.columna + p.dc * n + 0.5) * lado, y0 + (p.fila + p.df * n + 0.5) * lado,
      );
    }
  }
  doc.setDrawColor(0, 0, 0).setLineWidth(0.5).setLineCap('butt');
  doc.roundedRect(x0 - 1.5, y0 - 1.5, C * lado + 3, R * lado + 3, 2, 2, 'S');
  doc.setFont('helvetica', 'bold').setFontSize(lado * 1.75).setTextColor(0);
  for (let i = 0; i < R * C; i++) {
    doc.text(limpiar(s.letras[i]), x0 + ((i % C) + 0.5) * lado, y0 + (Math.floor(i / C) + 0.5) * lado, { align: 'center', baseline: 'middle' });
  }
}
