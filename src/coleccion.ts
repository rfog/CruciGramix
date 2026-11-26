// Colección: crucigramas compuestos fuera del móvil (tools/coleccion.mjs) y publicados como
// archivos estáticos en coleccion/. Al abrir uno se copia al almacén local como una partida más
// (id «col-<id>»); los resueltos se apuntan en el dispositivo y, si hay servicio, se comparten
// con los demás (ver compartido.ts).
import { cargar, guardar, resueltosColeccion, PREFIJO_COLECCION } from './almacen';
import { sincronizar } from './compartido';
import { exportarPdf } from './exportar';
import { textoTiempo, tiempoResumen } from './reloj';
import { NEGRO } from './tipos';
import type { Crucigrama, Modo } from './tipos';

export interface EntradaColeccion {
  id: string;
  n: number;
  filas: number;
  columnas: number;
  modo: Modo;
  palabras: number;
  negras?: number;
  barras?: number;
}

const url = (ruta: string) => new URL(`coleccion/${ruta}`, document.baseURI).href;

/** Índice de la colección, o null si no hay colección publicada. */
export async function cargarIndice(): Promise<EntradaColeccion[] | null> {
  try {
    const r = await fetch(url('indice.json'), { cache: 'no-cache' });
    if (!r.ok) return null;
    const j = await r.json();
    return Array.isArray(j.crucigramas) ? (j.crucigramas as EntradaColeccion[]) : null;
  } catch { return null; }
}

const tituloDe = (e: EntradaColeccion) => `Colección nº ${e.n}`;
const grupoDe = (e: { filas: number; columnas: number; modo: Modo }) => `${e.filas}×${e.columnas} · ${e.modo === 'negros' ? 'negras' : 'barras'}`;

// La partida guardada si ya se empezó (con su título y lo escrito); si no, el archivo publicado.
async function obtener(e: EntradaColeccion): Promise<Crucigrama> {
  const id = PREFIJO_COLECCION + e.id;
  const guardado = cargar(id);
  if (guardado) return guardado;
  const r = await fetch(url(`${e.id}.json`));
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const c = (await r.json()) as Omit<Crucigrama, 'id' | 'creado' | 'entradas'>;
  return { ...c, id, creado: Date.now(), titulo: tituloDe(e), entradas: new Array(c.celdas.length).fill('') };
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

export function mostrarColeccion(app: HTMLElement, nav: { volver: () => void; abrir: (id: string) => void }) {
  app.replaceChildren();
  const vista = el('main', 'inicio coleccion');
  const cabecera = el('header', 'cabecera');
  const atras = el('button', 'icono', '‹');
  atras.setAttribute('aria-label', 'Volver');
  atras.onclick = nav.volver;
  cabecera.append(atras, el('h1', '', 'Colección'), el('span', 'icono'));
  const tarjeta = el('section', 'tarjeta');
  const estado = el('p', 'estado', 'Cargando la colección…');
  estado.setAttribute('role', 'status');
  tarjeta.append(estado);
  vista.append(cabecera, tarjeta);
  app.append(vista);

  cargarIndice().then((indice) => {
    if (!indice?.length) { estado.textContent = 'No hay ninguna colección publicada.'; return; }
    let resueltos = resueltosColeccion();
    let grupo = localStorage.getItem('crucigramix.coleccion.grupo') ?? '';
    let ocultar = localStorage.getItem('crucigramix.coleccion.ocultar') === '1';
    const grupos = [...new Set(indice.map(grupoDe))];
    if (!grupos.includes(grupo)) grupo = '';

    const filtros = el('div', 'opciones');
    const pintarFiltros = () => {
      filtros.replaceChildren();
      for (const g of ['', ...grupos]) {
        const total = indice.filter((e) => !g || grupoDe(e) === g);
        const b = el('button', 'chip', `${g || 'Todos'} (${total.filter((e) => !resueltos.has(e.id)).length}/${total.length})`);
        b.setAttribute('aria-pressed', String(g === grupo));
        b.onclick = () => { grupo = g; localStorage.setItem('crucigramix.coleccion.grupo', g); pintar(); };
        filtros.append(b);
      }
    };
    const verResueltos = el('label', 'casilla-opcion');
    const marca = el('input');
    marca.type = 'checkbox';
    marca.checked = ocultar;
    marca.onchange = () => { ocultar = marca.checked; localStorage.setItem('crucigramix.coleccion.ocultar', ocultar ? '1' : '0'); pintar(); };
    verResueltos.append(marca, ' Ocultar los resueltos');
    const lista = el('ul', 'lista');

    function pintar() {
      pintarFiltros();
      lista.replaceChildren();
      const visibles = indice!.filter((e) => (!grupo || grupoDe(e) === grupo) && !(ocultar && resueltos.has(e.id)));
      for (const e of visibles) {
        const li = el('li');
        const b = el('button', 'partida');
        const partida = cargar(PREFIJO_COLECCION + e.id);
        const progreso = partida ? partida.entradas.filter((x, i) => x && partida.celdas[i] !== NEGRO).length / Math.max(1, partida.celdas.filter((x) => x !== NEGRO).length) : 0;
        const situacion = resueltos.has(e.id) ? `Resuelto${partida ? textoTiempo(tiempoResumen(partida)) : ''} ✓` : partida ? `${Math.round(progreso * 100)} %` : 'Nuevo';
        b.append(el('span', 'partida-titulo', partida?.titulo?.trim() || tituloDe(e)), el('span', 'partida-detalle', `${grupoDe(e)} · ${situacion}`));
        b.onclick = async () => {
          try {
            const c = await obtener(e);
            if (!cargar(c.id)) guardar(c);
            nav.abrir(c.id);
          } catch { estado.textContent = 'No se ha podido abrir el crucigrama.'; }
        };
        const pdf = el('button', 'accion', 'PDF');
        pdf.setAttribute('aria-label', `Descargar en PDF el nº ${e.n}`);
        pdf.onclick = async () => {
          try { exportarPdf(await obtener(e), vista); } catch { estado.textContent = 'No se ha podido descargar el crucigrama.'; }
        };
        li.append(b, pdf);
        lista.append(li);
      }
      estado.textContent = visibles.length ? '' : 'No queda ninguno por resolver aquí.';
    }
    tarjeta.replaceChildren(filtros, verResueltos, lista, estado);
    pintar();
    // Lo resuelto en otros dispositivos.
    sincronizar().then((nuevos) => { if (nuevos) { resueltos = resueltosColeccion(); pintar(); } });
  });
}
