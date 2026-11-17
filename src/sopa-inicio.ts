// Pantalla de sopas de letras: componer una nueva y continuar las guardadas.
import { listarSopas, guardarSopa, borrarSopa, ID_SOPA } from './almacen';
import { componerSopa } from './motor';
import { casillaContrarreloj, nuevoContrarreloj, textoTiempo } from './reloj';
import type { Nivel, Sopa } from './tipos';

const TAMANOS = [10, 12, 15, 18];
const CUANTAS = [8, 12, 16, 20, 25];
const MINIMOS = [3, 4, 5, 6];
const NIVELES: [Nivel, string, string][] = [
  ['facil', 'Fácil', 'Horizontales y verticales.'],
  ['medio', 'Medio', 'Horizontales, verticales y diagonales.'],
  ['dificil', 'Difícil', 'En las ocho direcciones, también al revés.'],
];
const MAX_PROPIAS = 12;

interface Opciones { filas: number; columnas: number; cuantas: number; minLetras: number; nivel: Nivel }
const CLAVE = 'crucigramix.sopa.opciones';
const opciones: Opciones = { filas: 12, columnas: 12, cuantas: 12, minLetras: 4, nivel: 'medio' };
try { Object.assign(opciones, JSON.parse(localStorage.getItem(CLAVE) ?? '{}')); } catch { /* valores por defecto */ }

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

// Una palabra por línea. Devuelve la forma de la cuadrícula (mayúsculas, sin tildes, con Ñ) y
// la escrita por el usuario, que es la que sale en la lista.
function leerPropias(texto: string, R: number, C: number): { propias: { palabra: string; texto: string }[] } | { error: string } {
  const propias: { palabra: string; texto: string }[] = [];
  for (const linea of texto.split('\n')) {
    const cruda = linea.trim();
    if (!cruda) continue;
    const mayus = cruda.toUpperCase();
    const palabra = mayus.replace(/Ñ/g, '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\u0001/g, 'Ñ');
    if (!/^[A-ZÑ]+$/.test(palabra)) return { error: `«${cruda}» no vale: solo letras, sin espacios ni guiones.` };
    if (palabra.length < 3) return { error: `«${cruda}» es demasiado corta (mínimo 3 letras).` };
    if (palabra.length > Math.max(R, C)) return { error: `«${cruda}» no cabe en un ${R}×${C}.` };
    if (propias.some((p) => p.palabra === palabra)) return { error: `«${cruda}» está repetida.` };
    propias.push({ palabra, texto: mayus });
  }
  if (propias.length > MAX_PROPIAS) return { error: `Como máximo ${MAX_PROPIAS} palabras propias.` };
  return { propias };
}

export function mostrarSopas(app: HTMLElement, nav: { volver: () => void; abrir: (id: string) => void }) {
  app.replaceChildren();
  const vista = el('main', 'inicio');
  const cabecera = el('header', 'cabecera');
  const atras = el('button', 'icono', '‹');
  atras.setAttribute('aria-label', 'Volver');
  atras.onclick = nav.volver;
  cabecera.append(atras, el('h1', '', 'Sopas de letras'), el('span', 'icono'));
  vista.append(cabecera);

  const nuevo = el('section', 'tarjeta');
  nuevo.append(el('h2', '', 'Nueva sopa de letras'));
  const pintores: (() => void)[] = [];
  const fila = <T extends string | number>(nombre: string, valores: [T, string][], leer: () => T, fijar: (v: T) => void) => {
    const f = el('div', 'opciones');
    f.setAttribute('role', 'group');
    f.setAttribute('aria-label', nombre);
    f.append(el('span', 'opciones-etiqueta', nombre));
    const botones = valores.map(([v, texto]) => {
      const b = el('button', 'chip', texto);
      b.onclick = () => { fijar(v); localStorage.setItem(CLAVE, JSON.stringify(opciones)); pintores.forEach((p) => p()); };
      f.append(b);
      return [v, b] as const;
    });
    pintores.push(() => botones.forEach(([v, b]) => b.setAttribute('aria-pressed', String(v === leer()))));
    return f;
  };
  const numeros = (ns: number[]) => ns.map((n) => [n, String(n)] as [number, string]);
  const ayudaNivel = el('p', 'ayuda');
  pintores.push(() => { ayudaNivel.textContent = NIVELES.find((n) => n[0] === opciones.nivel)![2]; });

  const plegable = el('details', 'propias');
  plegable.append(el('summary', '', 'Incluir palabras propias'));
  const area = el('textarea');
  area.rows = 4;
  area.placeholder = 'Una por línea:\nARCÓN\nLUCÍA';
  area.value = localStorage.getItem('crucigramix.sopa.propias') ?? '';
  area.oninput = () => localStorage.setItem('crucigramix.sopa.propias', area.value);
  area.setAttribute('aria-label', 'Palabras propias');
  area.spellcheck = false;
  plegable.append(area, el('p', 'ayuda', `Hasta ${MAX_PROPIAS} palabras. El resto se completa con palabras del diccionario.`));
  plegable.open = !!area.value.trim();

  const componer = el('button', 'principal', 'Componer');
  const estado = el('p', 'estado');
  estado.setAttribute('role', 'status');
  const contrarreloj = casillaContrarreloj('sopa');
  componer.onclick = () => {
    const leidas = plegable.open ? leerPropias(area.value, opciones.filas, opciones.columnas) : { propias: [] };
    if ('error' in leidas) { estado.textContent = leidas.error; return; }
    componer.disabled = true;
    estado.textContent = 'Componiendo…';
    componerSopa({ ...opciones, propias: leidas.propias }).then((r) => {
      componer.disabled = false;
      if (!r.ok) { estado.textContent = r.error; return; }
      if (r.sinSitio.length) { estado.textContent = `No caben: ${r.sinSitio.join(', ')}. Prueba con un tamaño mayor.`; return; }
      const s: Sopa = {
        ...r.sopa, id: ID_SOPA + Date.now().toString(36), creado: Date.now(), halladas: [],
        ...(contrarreloj.marcada() ? { contrarreloj: nuevoContrarreloj('sopa') } : {}),
      };
      guardarSopa(s);
      nav.abrir(s.id);
    }).catch(() => { componer.disabled = false; estado.textContent = 'Error al componer la sopa de letras.'; });
  };

  nuevo.append(
    fila('Filas', numeros(TAMANOS), () => opciones.filas, (v) => { opciones.filas = v; }),
    fila('Columnas', numeros(TAMANOS), () => opciones.columnas, (v) => { opciones.columnas = v; }),
    fila('Palabras', numeros(CUANTAS), () => opciones.cuantas, (v) => { opciones.cuantas = v; }),
    fila('Largo mín.', numeros(MINIMOS), () => opciones.minLetras, (v) => { opciones.minLetras = v; }),
    fila('Dificultad', NIVELES.map(([v, t]) => [v, t] as [Nivel, string]), () => opciones.nivel, (v) => { opciones.nivel = v; }),
    ayudaNivel, plegable, contrarreloj.elemento, componer, estado,
  );
  pintores.forEach((p) => p());
  vista.append(nuevo);

  const guardadas = listarSopas();
  if (guardadas.length) {
    const sec = el('section', 'tarjeta');
    sec.append(el('h2', '', 'Mis sopas de letras'));
    const lista = el('ul', 'lista');
    for (const r of guardadas) {
      const li = el('li');
      const b = el('button', 'partida');
      const fecha = new Date(r.creado).toLocaleDateString('es', { day: 'numeric', month: 'short' });
      b.append(
        el('span', 'partida-titulo', r.titulo || `${r.filas}×${r.columnas} · ${r.palabras} palabras`),
        el('span', 'partida-detalle', r.terminado ? `Terminada${textoTiempo(r)} · ${fecha}` : `${r.halladas} de ${r.palabras} · ${fecha}`),
      );
      b.onclick = () => nav.abrir(r.id);
      const x = el('button', 'borrar', '✕');
      x.setAttribute('aria-label', 'Borrar sopa de letras');
      x.onclick = () => {
        if (confirm('¿Borrar esta sopa de letras? No se puede deshacer.')) { borrarSopa(r.id); mostrarSopas(app, nav); }
      };
      li.append(b, x);
      lista.append(li);
    }
    sec.append(lista);
    vista.append(sec);
  }
  app.append(vista);
}
