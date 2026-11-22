// Pantalla de sudokus: componer uno nuevo y continuar los guardados.
// El generador tarda milisegundos, así que no hace falta el Web Worker.
import { listarSudokus, guardarSudoku, borrarSudoku, ID_SUDOKU } from './almacen';
import { casillaContrarreloj, formatoTiempo, nuevoContrarreloj, SUDOKU_INICIAL, textoTiempo } from './reloj';
import { generarSudoku } from './sudoku.mjs';
import type { Nivel, Sudoku } from './tipos';

export const NIVELES_SUDOKU: [Nivel, string, string][] = [
  ['facil', 'Fácil', 'Se resuelve buscando la única casilla posible para cada número.'],
  ['medio', 'Medio', 'Además hay que descartar con parejas y con números bloqueados en una fila o una caja.'],
  ['dificil', 'Difícil', 'Pide técnicas avanzadas (tríos, ala X, ala Y), pero nunca probar a ciegas.'],
];
export const nombreNivel = (n: Nivel) => NIVELES_SUDOKU.find((x) => x[0] === n)![1];

const CLAVE = 'crucigramix.sudoku.nivel';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

export function mostrarSudokus(app: HTMLElement, nav: { volver: () => void; abrir: (id: string) => void }) {
  let nivel: Nivel = 'facil';
  try { const v = localStorage.getItem(CLAVE); if (v === 'facil' || v === 'medio' || v === 'dificil') nivel = v; } catch { /* por defecto */ }

  app.replaceChildren();
  const vista = el('main', 'inicio');
  const cabecera = el('header', 'cabecera');
  const atras = el('button', 'icono', '‹');
  atras.setAttribute('aria-label', 'Volver');
  atras.onclick = nav.volver;
  cabecera.append(atras, el('h1', '', 'Sudokus'), el('span', 'icono'));
  vista.append(cabecera);

  const nuevo = el('section', 'tarjeta');
  nuevo.append(el('h2', '', 'Nuevo sudoku'));
  const fila = el('div', 'opciones');
  fila.setAttribute('role', 'group');
  fila.setAttribute('aria-label', 'Dificultad');
  fila.append(el('span', 'opciones-etiqueta', 'Dificultad'));
  const ayuda = el('p', 'ayuda');
  const botones = NIVELES_SUDOKU.map(([v, texto]) => {
    const b = el('button', 'chip', texto);
    b.onclick = () => { nivel = v; try { localStorage.setItem(CLAVE, v); } catch { /* nada */ } pintar(); };
    fila.append(b);
    return [v, b] as const;
  });
  const pintar = () => {
    botones.forEach(([v, b]) => b.setAttribute('aria-pressed', String(v === nivel)));
    ayuda.textContent = NIVELES_SUDOKU.find((n) => n[0] === nivel)![2];
  };
  pintar();

  const { facil, medio, dificil } = SUDOKU_INICIAL;
  const contrarreloj = casillaContrarreloj('sudoku',
    `Empiezas con ${formatoTiempo(facil * 1000)}, ${formatoTiempo(medio * 1000)} o ${formatoTiempo(dificil * 1000)} según la dificultad, ` +
    'y cada fila, columna o caja que completes suma 18 s. Si se acaba, puedes seguir y recuperarlo.');

  const componer = el('button', 'principal', 'Componer');
  const estado = el('p', 'estado');
  estado.setAttribute('role', 'status');
  componer.onclick = () => {
    componer.disabled = true;
    estado.textContent = 'Componiendo…';
    // Un respiro para que se vea el mensaje antes de ponerse a calcular.
    window.setTimeout(() => {
      const r = generarSudoku(nivel, (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
      componer.disabled = false;
      if (!r) { estado.textContent = 'No ha salido; prueba otra vez.'; return; }
      const s: Sudoku = {
        id: ID_SUDOKU + Date.now().toString(36), creado: Date.now(), nivel,
        pistas: r.pistas, solucion: r.solucion, entradas: r.pistas.slice(), notas: new Array(81).fill(0),
        ...(contrarreloj.marcada() ? { contrarreloj: nuevoContrarreloj('sudoku', SUDOKU_INICIAL[nivel]) } : {}),
      };
      guardarSudoku(s);
      nav.abrir(s.id);
    }, 30);
  };
  nuevo.append(fila, ayuda, contrarreloj.elemento, componer, estado);
  vista.append(nuevo);

  const guardados = listarSudokus();
  if (guardados.length) {
    const sec = el('section', 'tarjeta');
    sec.append(el('h2', '', 'Mis sudokus'));
    const lista = el('ul', 'lista');
    for (const r of guardados) {
      const li = el('li');
      const b = el('button', 'partida');
      const fecha = new Date(r.creado).toLocaleDateString('es', { day: 'numeric', month: 'short' });
      b.append(
        el('span', 'partida-titulo', r.titulo || `Sudoku ${nombreNivel(r.nivel).toLowerCase()}`),
        el('span', 'partida-detalle', r.terminado ? `Terminado${textoTiempo(r)} · ${fecha}` : `${Math.round(r.progreso * 100)} % · ${fecha}`),
      );
      b.onclick = () => nav.abrir(r.id);
      const x = el('button', 'borrar', '✕');
      x.setAttribute('aria-label', 'Borrar sudoku');
      x.onclick = () => {
        if (confirm('¿Borrar este sudoku? No se puede deshacer.')) { borrarSudoku(r.id); mostrarSudokus(app, nav); }
      };
      li.append(b, x);
      lista.append(li);
    }
    sec.append(lista);
    vista.append(sec);
  }
  app.append(vista);
}
