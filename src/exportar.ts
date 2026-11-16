// Exportación a PDF desde la app: pregunta si incluir la solución, genera el documento y lo
// descarga o, si el sistema lo admite, lo pasa al menú de compartir.
import type { Crucigrama } from './tipos';

export function exportarPdf(c: Crucigrama, donde: HTMLElement) {
  exportarDocumento({
    nombre: c.titulo?.trim() || `crucigrama-${c.filas}x${c.columnas}`,
    crear: async (solucion) => (await import('./pdf')).crearPdf(c, { solucion }).output('blob'), // se carga solo cuando hace falta
  }, donde);
}

/** Diálogo de exportación para cualquier pasatiempo: `crear` devuelve el PDF ya generado. */
export function exportarDocumento(d: { nombre: string; crear: (solucion: boolean) => Promise<Blob> }, donde: HTMLElement) {
  const dlg = document.createElement('dialog');
  dlg.className = 'hoja';
  const titulo = document.createElement('h3');
  titulo.textContent = 'Exportar a PDF';
  const etiqueta = document.createElement('label');
  etiqueta.className = 'casilla-opcion';
  const marca = document.createElement('input');
  marca.type = 'checkbox';
  marca.checked = localStorage.getItem('crucigramix.pdf.solucion') !== '0';
  etiqueta.append(marca, ' Incluir la solución en una página aparte');
  const estado = document.createElement('p');
  estado.className = 'estado';
  estado.setAttribute('role', 'status');
  const descargar = document.createElement('button');
  descargar.className = 'principal';
  descargar.textContent = 'Descargar PDF';
  // Compartir solo se ofrece donde el sistema admite compartir archivos (móviles, sobre todo).
  // Va aparte porque en el escritorio el menú de compartir no permite guardar el archivo.
  const compartir = document.createElement('button');
  compartir.className = 'opcion';
  compartir.textContent = 'Compartir…';
  const prueba = new File([''], 'prueba.pdf', { type: 'application/pdf' });
  compartir.hidden = !navigator.canShare?.({ files: [prueba] });
  const cancelar = document.createElement('button');
  cancelar.className = 'opcion cerrar';
  cancelar.textContent = 'Cancelar';
  cancelar.onclick = () => dlg.close();

  const entregar = async (modo: 'descargar' | 'compartir') => {
    descargar.disabled = compartir.disabled = true;
    estado.textContent = 'Creando el PDF…';
    localStorage.setItem('crucigramix.pdf.solucion', marca.checked ? '1' : '0');
    try {
      const blob = await d.crear(marca.checked);
      const nombre = `${d.nombre.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'pasatiempo'}.pdf`;
      if (modo === 'compartir') {
        try { await navigator.share({ files: [new File([blob], nombre, { type: 'application/pdf' })], title: nombre }); }
        catch (e) {
          if ((e as Error).name !== 'AbortError') {
            estado.textContent = 'No se ha podido compartir. Prueba a descargarlo.';
            descargar.disabled = compartir.disabled = false;
            return;
          }
        }
        dlg.close();
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = nombre;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      dlg.close();
    } catch {
      estado.textContent = 'No se ha podido crear el PDF.';
      descargar.disabled = compartir.disabled = false;
    }
  };
  descargar.onclick = () => entregar('descargar');
  compartir.onclick = () => entregar('compartir');

  dlg.append(titulo, etiqueta, descargar, compartir, estado, cancelar);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => dlg.remove());
  donde.append(dlg);
  dlg.showModal();
}
