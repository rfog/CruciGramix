// Pantalla de inicio: componer un crucigrama nuevo y continuar los guardados.
import { listar, guardar, borrar } from './almacen';
import { componer as pedirCrucigrama } from './motor';
import { cargarIndice } from './coleccion';
import { resueltosColeccion } from './almacen';
import { sincronizar } from './compartido';
import { casillaContrarreloj, nuevoContrarreloj, textoTiempo } from './reloj';
import type { Crucigrama, Modo, PalabraPropia } from './tipos';

const TAMANOS = [8, 10, 12, 13];
// Antes solo había cuadrados («crucigramix.tamano»): se usa como valor inicial de ambos lados.
const tamanoAntiguo = Number(localStorage.getItem('crucigramix.tamano')) || 10;
let filas = Number(localStorage.getItem('crucigramix.filas')) || tamanoAntiguo;
let columnas = Number(localStorage.getItem('crucigramix.columnas')) || tamanoAntiguo;
let modo: Modo = (localStorage.getItem('crucigramix.modo') as Modo) || 'negros';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

// Segundos de búsqueda: más tiempo da menos casillas negras. Se mide por el lado del cuadrado
// de la misma superficie, así que un 8×12 tiene el tiempo de un 10×10 aproximadamente.
const tiempoPara = (R: number, C: number, m: Modo) => {
  const n = Math.round(Math.sqrt(R * C));
  return m === 'barras' ? (n <= 10 ? 8 : 14) : n <= 8 ? 4 : n <= 10 ? 10 : 18;
};

const MAX_PROPIAS = 6;

// Lee el campo de palabras propias: una por línea, con definición opcional tras «=» o «:».
// Devuelve las palabras normalizadas (mayúsculas, sin tildes, con Ñ) o un mensaje de error.
function leerPropias(texto: string, R: number, C: number): { propias: PalabraPropia[] } | { error: string } {
  const propias: PalabraPropia[] = [];
  for (const linea of texto.split('\n')) {
    if (!linea.trim()) continue;
    const corte = linea.search(/[=:]/);
    const cruda = (corte < 0 ? linea : linea.slice(0, corte)).trim();
    const pista = corte < 0 ? '' : linea.slice(corte + 1).trim();
    const palabra = cruda.toUpperCase().replace(/Ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0001/g, 'Ñ');
    if (!/^[A-ZÑ]+$/.test(palabra)) return { error: `«${cruda}» no vale: solo letras, sin espacios ni guiones.` };
    if (palabra.length < 3) return { error: `«${cruda}» es demasiado corta (mínimo 3 letras).` };
    if (palabra.length > Math.max(R, C)) return { error: `«${cruda}» no cabe en un ${R}×${C}.` };
    if (propias.some((p) => p.palabra === palabra)) return { error: `«${cruda}» está repetida.` };
    propias.push(pista ? { palabra, pista } : { palabra });
  }
  if (propias.length > MAX_PROPIAS) return { error: `Como máximo ${MAX_PROPIAS} palabras propias.` };
  return { propias };
}

export function mostrarInicio(app: HTMLElement, abrir: (id: string) => void, verColeccion: () => void, volver: () => void) {
  app.replaceChildren();
  const vista = el('main', 'inicio');
  const cabecera = el('header', 'cabecera');
  const atras = el('button', 'icono', '‹');
  atras.setAttribute('aria-label', 'Volver');
  atras.onclick = volver;
  cabecera.append(atras, el('h1', '', 'Crucigramas'), el('span', 'icono'));
  vista.append(cabecera);

  // --- Nuevo ---
  const nuevo = el('section', 'tarjeta');
  nuevo.append(el('h2', '', 'Nuevo crucigrama'));

  // Filas y columnas por separado: un crucigrama no tiene por qué ser cuadrado.
  const filaLado = (nombre: string, clave: string, fijar: (n: number) => void) => {
    const fila = el('div', 'opciones');
    fila.setAttribute('role', 'group');
    fila.setAttribute('aria-label', nombre);
    fila.append(el('span', 'opciones-etiqueta', nombre));
    for (const n of TAMANOS) {
      const b = el('button', 'chip', String(n));
      b.onclick = () => { fijar(n); localStorage.setItem(clave, String(n)); pintarOpciones(); };
      b.dataset.tam = String(n);
      fila.append(b);
    }
    return fila;
  };
  const filaFilas = filaLado('Filas', 'crucigramix.filas', (n) => { filas = n; });
  const filaColumnas = filaLado('Columnas', 'crucigramix.columnas', (n) => { columnas = n; });
  const filaModo = el('div', 'opciones');
  for (const [m, nombre] of [['negros', 'Casillas negras'], ['barras', 'Barras']] as [Modo, string][]) {
    const b = el('button', 'chip', nombre);
    b.onclick = () => { modo = m; localStorage.setItem('crucigramix.modo', m); pintarOpciones(); };
    b.dataset.modo = m;
    filaModo.append(b);
  }
  const componer = el('button', 'principal', 'Componer');
  const estado = el('p', 'estado');
  estado.setAttribute('role', 'status');
  function pintarOpciones() {
    filaFilas.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.tam) === filas)));
    filaColumnas.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.tam) === columnas)));
    filaModo.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === modo)));
  }
  pintarOpciones();

  // Palabras propias (opcional), plegadas para no estorbar a quien no las usa.
  const plegable = el('details', 'propias');
  plegable.append(el('summary', '', 'Incluir palabras propias'));
  const area = el('textarea');
  area.rows = 4;
  area.placeholder = 'Una por línea. Definición opcional:\nARCÓN = Arca grande para guardar ropa\nLUCÍA';
  area.value = localStorage.getItem('crucigramix.propias') ?? '';
  area.oninput = () => localStorage.setItem('crucigramix.propias', area.value);
  area.setAttribute('aria-label', 'Palabras propias');
  area.spellcheck = false;
  plegable.append(area, el('p', 'ayuda', `Hasta ${MAX_PROPIAS} palabras. Cuantas más y más largas, más casillas negras harán falta.`));
  plegable.open = !!area.value.trim();

  componer.onclick = () => {
    const leidas = plegable.open ? leerPropias(area.value, filas, columnas) : { propias: [] };
    if ('error' in leidas) { estado.textContent = leidas.error; return; }
    const propias = leidas.propias;
    componer.disabled = true;
    const seg = Math.round(tiempoPara(filas, columnas, modo) * (propias.length ? 1.5 : 1));
    estado.textContent = `Componiendo… (hasta ${seg} s)`;
    pedirCrucigrama({ filas, columnas, modo, tiempoMs: seg * 1000, propias }).then((r) => {
      componer.disabled = false;
      if (!r.ok) { estado.textContent = r.error; return; }
      const c: Crucigrama = {
        ...r.crucigrama,
        id: Date.now().toString(36),
        creado: Date.now(),
        entradas: new Array(r.crucigrama.celdas.length).fill(''),
        ...(contrarreloj.marcada() ? { contrarreloj: nuevoContrarreloj('crucigrama') } : {}),
      };
      guardar(c);
      abrir(c.id);
    }).catch(() => { componer.disabled = false; estado.textContent = 'Error al componer el crucigrama.'; });
  };
  const contrarreloj = casillaContrarreloj('crucigrama');
  nuevo.append(filaFilas, filaColumnas, filaModo, plegable, contrarreloj.elemento, componer, estado);
  vista.append(nuevo);

  // --- Colección (solo si hay una publicada) ---
  const tarjetaColeccion = el('section', 'tarjeta');
  tarjetaColeccion.hidden = true;
  vista.append(tarjetaColeccion);
  // Primero lo resuelto en otros dispositivos (si hay servicio; si no, enseguida sigue).
  Promise.all([cargarIndice(), sincronizar()]).then(([indice]) => {
    if (!indice?.length) return;
    const resueltos = resueltosColeccion();
    const quedan = indice.filter((e) => !resueltos.has(e.id)).length;
    const ir = el('button', 'principal secundario', 'Ver la colección');
    ir.onclick = verColeccion;
    tarjetaColeccion.append(
      el('h2', '', 'Colección'),
      el('p', 'ayuda-coleccion', `${quedan} por resolver de ${indice.length}. Crucigramas compuestos con calma, fuera del móvil.`),
      ir,
    );
    tarjetaColeccion.hidden = false;
  });

  // --- Guardados ---
  const guardados = listar();
  if (guardados.length) {
    const sec = el('section', 'tarjeta');
    sec.append(el('h2', '', 'Mis crucigramas'));
    const lista = el('ul', 'lista');
    for (const r of guardados) {
      const li = el('li');
      const b = el('button', 'partida');
      const fecha = new Date(r.creado).toLocaleDateString('es', { day: 'numeric', month: 'short' });
      b.append(
        el('span', 'partida-titulo', r.titulo || `${r.filas}×${r.columnas} · ${r.modo === 'negros' ? 'negras' : 'barras'}`),
        el('span', 'partida-detalle', (r.titulo ? `${r.filas}×${r.columnas} · ` : '') + (r.terminado ? `Terminado${textoTiempo(r)} · ${fecha}` : `${Math.round(r.progreso * 100)} % · ${fecha}`)),
      );
      b.onclick = () => abrir(r.id);
      const x = el('button', 'borrar', '✕');
      x.setAttribute('aria-label', 'Borrar crucigrama');
      x.onclick = () => {
        if (confirm('¿Borrar este crucigrama? No se puede deshacer.')) { borrar(r.id); mostrarInicio(app, abrir, verColeccion, volver); }
      };
      li.append(b, x);
      lista.append(li);
    }
    sec.append(lista);
    vista.append(sec);
  }

  vista.append(el('p', 'pie', 'Definiciones basadas en el Wikcionario en español (CC BY-SA).'));
  app.append(vista);
}
