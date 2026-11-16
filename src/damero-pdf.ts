// PDF de un damero: el casillero del texto arriba (cada casilla con su número y la letra de su
// definición), las definiciones con sus casillas numeradas debajo y, opcionalmente, la solución.
// Módulo sin dependencias del navegador.
import { jsPDF } from 'jspdf';
import type { Damero } from './tipos';

const ANCHO = 210, ALTO = 297, MARGEN = 15;
const UTIL = ANCHO - 2 * MARGEN;
const COLS = 22;

const limpiar = (t: string) => [...t.replace(/[−‐‑–—]/g, '-').replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'")]
  .map((ch) => (ch.charCodeAt(0) <= 255 ? ch : '?')).join('');

function etiqueta(k: number): string {
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return k < 26 ? L[k] : L[Math.floor(k / 26) - 1] + L[k % 26];
}

export function crearPdfDamero(d: Damero, opciones: { solucion?: boolean } = {}): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const letras = d.patron.replace(/#/g, '');
  const titulo = limpiar(d.titulo?.trim() || 'Damero');
  doc.setProperties({ title: titulo, creator: 'CruciGramix' });
  doc.setFont('times', 'bold').setFontSize(20).setTextColor(0);
  doc.text(titulo, ANCHO / 2, MARGEN + 6, { align: 'center' });

  const palabraDe = new Int16Array(letras.length).fill(-1);
  d.palabras.forEach((p, k) => p.casillas.forEach((i) => { palabraDe[i] = k; }));
  const dada = new Set(d.dadas);

  // --- Casillero del texto ---
  const lado = UTIL / COLS;
  const y0 = MARGEN + 13;
  let n = 0, pos = 0;
  doc.setDrawColor(0, 0, 0).setLineWidth(0.2);
  for (const ch of d.patron) {
    const x = MARGEN + (pos % COLS) * lado, y = y0 + Math.floor(pos / COLS) * lado;
    if (ch === '#') {
      doc.setFillColor(20, 20, 20).rect(x, y, lado, lado, 'F');
    } else {
      doc.rect(x, y, lado, lado, 'S');
      doc.setFont('helvetica', 'normal').setFontSize(5).setTextColor(70);
      doc.text(String(n + 1), x + 0.6, y + 2);
      if (palabraDe[n] >= 0) doc.text(etiqueta(palabraDe[n]), x + lado - 0.6, y + 2, { align: 'right' });
      if (dada.has(n)) {
        doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(0);
        doc.text(limpiar(letras[n]), x + lado / 2, y + lado * 0.68, { align: 'center', baseline: 'middle' });
      }
      n++;
    }
    pos++;
  }
  // El resto de la última fila, en negro.
  for (; pos % COLS; pos++) doc.setFillColor(20, 20, 20).rect(MARGEN + (pos % COLS) * lado, y0 + Math.floor(pos / COLS) * lado, lado, lado, 'F');
  const filas = pos / COLS;

  // --- Definiciones en dos columnas ---
  const SEP = 8, anchoCol = (UTIL - SEP) / 2, CAJA = 5.6, PIE = ALTO - MARGEN - 4;
  let columna = 0, y = y0 + filas * lado + 9, yInicio = y;
  d.palabras.forEach((p, k) => {
    doc.setFont('times', 'normal').setFontSize(10);
    const lineas = doc.splitTextToSize(limpiar(p.pista.trim().replace(/\.$/, '') + '.'), anchoCol - 7) as string[];
    const filasCajas = Math.ceil(p.casillas.length / Math.floor(anchoCol / CAJA));
    const alto = lineas.length * 4.1 + filasCajas * (CAJA + 0.8) + 4;
    if (y + alto > PIE) {
      if (columna === 0) { columna = 1; y = yInicio; }
      else { doc.addPage(); columna = 0; y = yInicio = MARGEN + 4; }
    }
    const x = MARGEN + columna * (anchoCol + SEP);
    doc.setFont('times', 'bold').setFontSize(10).setTextColor(0);
    doc.text(`${etiqueta(k)}.`, x, y);
    doc.setFont('times', 'normal');
    for (const l of lineas) { doc.text(l, x + 7, y); y += 4.1; }
    y += 0.6;
    const porFila = Math.floor(anchoCol / CAJA);
    p.casillas.forEach((i, j) => {
      const cx = x + 7 + (j % porFila) * CAJA, cy = y + Math.floor(j / porFila) * (CAJA + 0.8);
      doc.setLineWidth(0.2).rect(cx, cy, CAJA, CAJA, 'S');
      doc.setFont('helvetica', 'normal').setFontSize(4.5).setTextColor(70);
      doc.text(String(i + 1), cx + 0.5, cy + 1.8);
      doc.setTextColor(0);
    });
    y += filasCajas * (CAJA + 0.8) + 3;
  });

  // --- Solución ---
  if (opciones.solucion) {
    doc.addPage();
    doc.setFont('times', 'bold').setFontSize(14).setTextColor(0);
    doc.text(`Solución: ${titulo}`, ANCHO / 2, MARGEN + 6, { align: 'center' });
    doc.setFont('times', 'italic').setFontSize(12);
    const cita = doc.splitTextToSize(limpiar(d.texto), UTIL - 20) as string[];
    let ys = MARGEN + 18;
    for (const l of cita) { doc.text(l, MARGEN + 10, ys); ys += 5.5; }
    const firma = [d.autor, d.obra].filter(Boolean).join(', ');
    if (firma) { doc.setFont('times', 'normal').setFontSize(11); doc.text(limpiar(`- ${firma}`), ANCHO - MARGEN - 10, ys + 2, { align: 'right' }); ys += 8; }
    ys += 6;
    doc.setFont('helvetica', 'normal').setFontSize(9.5);
    const porCol = Math.ceil(d.palabras.length / 3);
    d.palabras.forEach((p, k) => {
      doc.text(`${etiqueta(k)}. ${limpiar(p.palabra)}`, MARGEN + 10 + Math.floor(k / porCol) * 58, ys + (k % porCol) * 4.8);
    });
  }

  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal').setFontSize(6.5).setTextColor(130);
    doc.text('Compuesto con CruciGramix. Definiciones basadas en el Wikcionario en español (CC BY-SA).', ANCHO / 2, ALTO - 8, { align: 'center' });
  }
  return doc;
}
