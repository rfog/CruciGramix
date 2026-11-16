// Editor: título del crucigrama y definición de cada palabra. Para cada palabra se puede
// escoger otra de las definiciones del léxico o escribir una propia. Muestra las soluciones,
// así que es para quien prepara el crucigrama, no para quien lo resuelve.
import { guardar } from './almacen';
import { exportarPdf } from './exportar';
import { pistasDe } from './motor';
import type { Crucigrama, Sentido } from './tipos';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

export function mostrarEditor(app: HTMLElement, c: Crucigrama, volver: () => void) {
  app.replaceChildren();
  const vista = el('main', 'editor');

  const cabecera = el('header', 'cabecera');
  const atras = el('button', 'icono', '‹');
  atras.setAttribute('aria-label', 'Volver al crucigrama');
  atras.onclick = volver;
  const pdf = el('button', 'enlace', 'PDF');
  pdf.onclick = () => exportarPdf(c, vista);
  cabecera.append(atras, el('span', 'titulo', 'Editar'), pdf);

  const cuerpo = el('div', 'editor-cuerpo');
  const campo = el('label', 'campo');
  campo.append(el('span', 'campo-nombre', 'Título'));
  const titulo = el('input');
  titulo.type = 'text';
  titulo.maxLength = 60;
  titulo.placeholder = `Crucigrama ${c.filas}×${c.columnas}`;
  titulo.value = c.titulo ?? '';
  titulo.oninput = () => { c.titulo = titulo.value; guardar(c); };
  campo.append(titulo);
  cuerpo.append(campo);

  for (const [s, nombre] of [['H', 'Horizontales'], ['V', 'Verticales']] as [Sentido, string][]) {
    cuerpo.append(el('h3', '', nombre));
    c.palabras.forEach((p, k) => {
      if (p.sentido !== s) return;
      const fila = el('button', 'ed-fila');
      const texto = el('span', 'ed-pista', p.pista);
      fila.append(
        el('span', 'ed-num', String((s === 'H' ? p.fila : p.columna) + 1)),
        el('span', 'ed-palabra', p.palabra),
        texto,
      );
      fila.onclick = () => editarPista(k, texto);
      cuerpo.append(fila);
    });
  }
  vista.append(cabecera, cuerpo);
  app.append(vista);

  function editarPista(k: number, destino: HTMLElement) {
    const p = c.palabras[k];
    const dlg = el('dialog', 'hoja');
    dlg.append(el('h3', '', p.palabra));
    const area = el('textarea');
    area.rows = 3;
    area.maxLength = 200;
    area.value = p.pista;
    const alternativas = el('div', 'alternativas');
    alternativas.append(el('p', 'estado', 'Buscando otras definiciones…'));
    pistasDe([p.palabra]).then((r) => {
      const otras = (r[p.palabra] ?? []).filter((x) => x !== p.pista);
      alternativas.replaceChildren();
      if (!otras.length) { alternativas.append(el('p', 'estado', 'No hay más definiciones para esta palabra.')); return; }
      alternativas.append(el('p', 'campo-nombre', 'Otras definiciones'));
      for (const o of otras) {
        const b = el('button', 'def', o);
        b.onclick = () => { area.value = o; };
        alternativas.append(b);
      }
    }).catch(() => alternativas.replaceChildren(el('p', 'estado', 'No se han podido cargar otras definiciones.')));
    const ok = el('button', 'principal', 'Guardar');
    ok.onclick = () => {
      const t = area.value.trim().replace(/\s+/g, ' ');
      if (!t) { area.focus(); return; }
      p.pista = t;
      destino.textContent = t;
      guardar(c);
      dlg.close();
    };
    const cancelar = el('button', 'opcion cerrar', 'Cancelar');
    cancelar.onclick = () => dlg.close();
    dlg.append(area, alternativas, ok, cancelar);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => dlg.remove());
    vista.append(dlg);
    dlg.showModal();
  }
}
