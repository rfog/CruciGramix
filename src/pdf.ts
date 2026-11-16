// Exportación a PDF con el aspecto de un crucigrama de revista: cuadrícula numerada arriba,
// definiciones en dos columnas (horizontales y verticales) y, opcionalmente, la solución en
// una página aparte. Vectorial, generado en el propio dispositivo.
//
// Módulo sin dependencias del navegador: también se puede ejecutar con Node para probarlo.
import { jsPDF } from 'jspdf';
import type { Crucigrama, Sentido } from './tipos';

const NEGRO = 27;
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÑ';

const ANCHO = 210, ALTO = 297, MARGEN = 15;
const UTIL = ANCHO - 2 * MARGEN;

// Las fuentes estándar de PDF solo cubren Windows-1252: lo que quede fuera se sustituye.
const EXTRA_1252 = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
function limpiar(t: string): string {
  let s = '';
  for (const ch of t.replace(/[−‐‑]/g, '-').replace(/′/g, "'")) {
    s += ch.charCodeAt(0) <= 255 || EXTRA_1252.includes(ch) ? ch : '?';
  }
  return s;
}

export interface OpcionesPdf {
  solucion?: boolean;
}

export function crearPdf(c: Crucigrama, opciones: OpcionesPdf = {}): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const R = c.filas, C = c.columnas;
  const titulo = limpiar(c.titulo?.trim() || 'Crucigrama');
  doc.setProperties({ title: titulo, creator: 'CruciGramix' });

  // --- Cabecera ---
  doc.setFont('times', 'bold').setFontSize(20).setTextColor(0);
  doc.text(titulo, ANCHO / 2, MARGEN + 6, { align: 'center' });

  // --- Cuadrícula ---
  const NUM = 5; // franja de los números de fila y columna
  const lado = Math.min(11, (UTIL - NUM) / C, 118 / R);
  const x0 = (ANCHO - (C * lado + NUM)) / 2 + NUM;
  const y0 = MARGEN + 14 + NUM;
  dibujarCuadricula(doc, c, x0, y0, lado, false);
  doc.setFont('helvetica', 'normal').setFontSize(Math.min(8, lado * 1.9)).setTextColor(90);
  for (let i = 0; i < C; i++) doc.text(String(i + 1), x0 + (i + 0.5) * lado, y0 - 1.5, { align: 'center' });
  for (let i = 0; i < R; i++) doc.text(String(i + 1), x0 - 1.8, y0 + (i + 0.5) * lado, { align: 'right', baseline: 'middle' });

  // --- Definiciones en dos columnas ---
  const SEP = 7;
  const anchoCol = (UTIL - SEP) / 2;
  const yDefs = y0 + R * lado + 9;
  const PIE = ALTO - MARGEN - 4;
  const INTERLINEA = 4.1;
  const SANGRIA = 6.5;
  const columnas: [Sentido, string, number][] = [['H', 'HORIZONTALES', MARGEN], ['V', 'VERTICALES', MARGEN + anchoCol + SEP]];
  for (const [sentido, nombre, x] of columnas) {
    let pagina = 1, y = yDefs;
    const saltoSiHaceFalta = (alto: number) => {
      if (y + alto <= PIE) return;
      pagina++;
      if (pagina > doc.getNumberOfPages()) doc.addPage();
      y = MARGEN + 4;
    };
    doc.setPage(pagina);
    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(0);
    doc.text(nombre, x, y);
    y += 5.5;

    const porLinea = new Map<number, string[]>();
    for (const p of c.palabras) {
      if (p.sentido !== sentido) continue;
      const n = (sentido === 'H' ? p.fila : p.columna) + 1;
      porLinea.set(n, [...(porLinea.get(n) ?? []), p.pista.trim().replace(/\.$/, '')]);
    }
    for (const [n, pistas] of [...porLinea.entries()].sort((a, b) => a[0] - b[0])) {
      // Estilo de revista: las definiciones de una misma línea, seguidas y separadas por punto y raya.
      const texto = limpiar(pistas.join('. — ') + '.');
      doc.setFont('times', 'normal').setFontSize(10);
      const lineas = doc.splitTextToSize(texto, anchoCol - SANGRIA) as string[];
      saltoSiHaceFalta(Math.min(lineas.length, 2) * INTERLINEA);
      doc.setPage(pagina);
      doc.setFont('times', 'bold').setFontSize(10).setTextColor(0);
      doc.text(`${n}.`, x + SANGRIA - 1.5, y, { align: 'right' });
      doc.setFont('times', 'normal');
      for (const l of lineas) {
        saltoSiHaceFalta(INTERLINEA);
        doc.setPage(pagina);
        doc.setFont('times', 'normal').setFontSize(10).setTextColor(0);
        doc.text(l, x + SANGRIA, y);
        y += INTERLINEA;
      }
      y += 1.2;
    }
  }

  // --- Solución, en página aparte ---
  if (opciones.solucion) {
    doc.addPage();
    doc.setFont('times', 'bold').setFontSize(14).setTextColor(0);
    doc.text(`Solución: ${titulo}`, ANCHO / 2, MARGEN + 6, { align: 'center' });
    const ls = Math.min(7, UTIL / C);
    dibujarCuadricula(doc, c, (ANCHO - C * ls) / 2, MARGEN + 14, ls, true);
  }

  // --- Atribución en todas las páginas ---
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal').setFontSize(6.5).setTextColor(130);
    doc.text('Compuesto con CruciGramix. Definiciones basadas en el Wikcionario en español (CC BY-SA).', ANCHO / 2, ALTO - 8, { align: 'center' });
  }
  return doc;
}

function dibujarCuadricula(doc: jsPDF, c: Crucigrama, x0: number, y0: number, lado: number, conLetras: boolean) {
  const R = c.filas, C = c.columnas;
  doc.setDrawColor(0, 0, 0).setFillColor(20, 20, 20);
  // Casillas negras
  for (let i = 0; i < R * C; i++) {
    if (c.celdas[i] === NEGRO) doc.rect(x0 + (i % C) * lado, y0 + Math.floor(i / C) * lado, lado, lado, 'F');
  }
  // Líneas finas
  doc.setLineWidth(0.2);
  for (let i = 1; i < C; i++) doc.line(x0 + i * lado, y0, x0 + i * lado, y0 + R * lado);
  for (let i = 1; i < R; i++) doc.line(x0, y0 + i * lado, x0 + C * lado, y0 + i * lado);
  // Barras
  doc.setLineWidth(Math.max(0.7, lado * 0.09)).setLineCap('square');
  for (let i = 0; i < R * C; i++) {
    const x = x0 + (i % C) * lado, y = y0 + Math.floor(i / C) * lado;
    if (c.barraIzq[i]) doc.line(x, y, x, y + lado);
    if (c.barraSup[i]) doc.line(x, y, x + lado, y);
  }
  // Marco
  doc.setLineWidth(0.6).setLineCap('butt');
  doc.rect(x0, y0, C * lado, R * lado, 'S');
  // Letras de la solución
  if (conLetras) {
    doc.setFont('helvetica', 'bold').setFontSize(lado * 1.9).setTextColor(0);
    for (let i = 0; i < R * C; i++) {
      if (c.celdas[i] === NEGRO) continue;
      doc.text(ALFABETO[c.celdas[i]], x0 + ((i % C) + 0.5) * lado, y0 + (Math.floor(i / C) + 0.5) * lado, { align: 'center', baseline: 'middle' });
    }
  }
}
