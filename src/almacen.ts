// Guardado local de los crucigramas (uno por clave, más un índice ligero para la lista).
import type { Crucigrama, Damero, Sopa, Sudoku } from './tipos';
import { tiempoResumen } from './reloj';
import type { TiempoResumen } from './reloj';
import { NEGRO } from './tipos';
import { anotarResuelto, resueltos } from './compartido';

const PREFIJO = 'crucigramix.c.';
const INDICE = 'crucigramix.indice';
/** Las partidas de la colección se guardan con este prefijo delante del id de la colección. */
export const PREFIJO_COLECCION = 'col-';

/** Ids (de la colección) de los crucigramas de la colección resueltos, aquí o en otro dispositivo
 * (ver compartido.ts). Se guardan aparte para no perderlos si se borra la partida. */
export const resueltosColeccion = () => resueltos('crucigramas');

export interface Resumen extends TiempoResumen {
  id: string;
  creado: number;
  titulo?: string;
  filas: number;
  columnas: number;
  modo: Crucigrama['modo'];
  progreso: number; // 0..1
  terminado: boolean;
}

function leerIndice(): Resumen[] {
  try { return JSON.parse(localStorage.getItem(INDICE) ?? '[]'); } catch { return []; }
}

export function listar(): Resumen[] {
  return leerIndice().sort((a, b) => b.creado - a.creado);
}

export function cargar(id: string): Crucigrama | null {
  try {
    const t = localStorage.getItem(PREFIJO + id);
    return t ? (JSON.parse(t) as Crucigrama) : null;
  } catch { return null; }
}

export function guardar(c: Crucigrama): void {
  const blancas = c.celdas.filter((x) => x !== NEGRO).length;
  const escritas = c.entradas.filter((x, i) => x && c.celdas[i] !== NEGRO).length;
  const resumen: Resumen = {
    id: c.id, creado: c.creado, titulo: c.titulo?.trim() || undefined, filas: c.filas, columnas: c.columnas, modo: c.modo,
    progreso: blancas ? escritas / blancas : 0, terminado: !!c.terminado, ...tiempoResumen(c),
  };
  try {
    localStorage.setItem(PREFIJO + c.id, JSON.stringify(c));
    localStorage.setItem(INDICE, JSON.stringify([resumen, ...leerIndice().filter((r) => r.id !== c.id)]));
    if (c.terminado && c.id.startsWith(PREFIJO_COLECCION)) anotarResuelto('crucigramas', c.id.slice(PREFIJO_COLECCION.length));
  } catch { /* almacenamiento lleno o bloqueado: la partida sigue en memoria */ }
}

export function borrar(id: string): void {
  try {
    localStorage.removeItem(PREFIJO + id);
    localStorage.setItem(INDICE, JSON.stringify(leerIndice().filter((r) => r.id !== id)));
  } catch { /* nada que hacer */ }
}

// ---------- Sopas de letras ----------
const PREFIJO_SOPA = 'crucigramix.s.';
const INDICE_SOPAS = 'crucigramix.sopas';
/** Los ids de las sopas empiezan así, para distinguirlas de los crucigramas en la dirección. */
export const ID_SOPA = 'sopa-';

export interface ResumenSopa extends TiempoResumen {
  id: string;
  creado: number;
  titulo?: string;
  filas: number;
  columnas: number;
  palabras: number;
  halladas: number;
  terminado: boolean;
}

function leerIndiceSopas(): ResumenSopa[] {
  try { return JSON.parse(localStorage.getItem(INDICE_SOPAS) ?? '[]'); } catch { return []; }
}

export function listarSopas(): ResumenSopa[] {
  return leerIndiceSopas().sort((a, b) => b.creado - a.creado);
}

export function cargarSopa(id: string): Sopa | null {
  try {
    const t = localStorage.getItem(PREFIJO_SOPA + id);
    return t ? (JSON.parse(t) as Sopa) : null;
  } catch { return null; }
}

export function guardarSopa(s: Sopa): void {
  const resumen: ResumenSopa = {
    id: s.id, creado: s.creado, titulo: s.titulo?.trim() || undefined, filas: s.filas, columnas: s.columnas,
    palabras: s.palabras.length, halladas: s.halladas.length, terminado: !!s.terminado, ...tiempoResumen(s),
  };
  try {
    localStorage.setItem(PREFIJO_SOPA + s.id, JSON.stringify(s));
    localStorage.setItem(INDICE_SOPAS, JSON.stringify([resumen, ...leerIndiceSopas().filter((r) => r.id !== s.id)]));
  } catch { /* almacenamiento lleno o bloqueado: la partida sigue en memoria */ }
}

export function borrarSopa(id: string): void {
  try {
    localStorage.removeItem(PREFIJO_SOPA + id);
    localStorage.setItem(INDICE_SOPAS, JSON.stringify(leerIndiceSopas().filter((r) => r.id !== id)));
  } catch { /* nada que hacer */ }
}

// ---------- Dameros ----------
const PREFIJO_DAMERO = 'crucigramix.d.';
const INDICE_DAMEROS = 'crucigramix.dameros';
export const ID_DAMERO = 'damero-';

export interface ResumenDamero extends TiempoResumen {
  id: string;
  creado: number;
  titulo?: string;
  letras: number;
  progreso: number; // 0..1
  terminado: boolean;
  /** Autor del texto: solo se enseña en la lista cuando el damero está terminado. */
  autor?: string;
}

function leerIndiceDameros(): ResumenDamero[] {
  try { return JSON.parse(localStorage.getItem(INDICE_DAMEROS) ?? '[]'); } catch { return []; }
}

export function listarDameros(): ResumenDamero[] {
  return leerIndiceDameros().sort((a, b) => b.creado - a.creado);
}

export function cargarDamero(id: string): Damero | null {
  try {
    const t = localStorage.getItem(PREFIJO_DAMERO + id);
    return t ? (JSON.parse(t) as Damero) : null;
  } catch { return null; }
}

export function guardarDamero(d: Damero): void {
  const libres = d.entradas.length - d.dadas.length;
  const escritas = d.entradas.filter((x, i) => x && !d.dadas.includes(i)).length;
  const resumen: ResumenDamero = {
    id: d.id, creado: d.creado, titulo: d.titulo?.trim() || undefined, letras: d.entradas.length,
    progreso: libres ? escritas / libres : 1, terminado: !!d.terminado, autor: d.autor, ...tiempoResumen(d),
  };
  try {
    localStorage.setItem(PREFIJO_DAMERO + d.id, JSON.stringify(d));
    localStorage.setItem(INDICE_DAMEROS, JSON.stringify([resumen, ...leerIndiceDameros().filter((r) => r.id !== d.id)]));
  } catch { /* almacenamiento lleno o bloqueado: la partida sigue en memoria */ }
}

export function borrarDamero(id: string): void {
  try {
    localStorage.removeItem(PREFIJO_DAMERO + id);
    localStorage.setItem(INDICE_DAMEROS, JSON.stringify(leerIndiceDameros().filter((r) => r.id !== id)));
  } catch { /* nada que hacer */ }
}

/** Textos ya usados en este dispositivo (por su comienzo), para no repetirlos. */
export function textosUsados(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem('crucigramix.damero.textos') ?? '[]')); } catch { return new Set(); }
}
export function anotarTextosUsados(usados: Set<string>): void {
  try { localStorage.setItem('crucigramix.damero.textos', JSON.stringify([...usados])); } catch { /* nada */ }
}

// ---------- Sudokus ----------
const PREFIJO_SUDOKU = 'crucigramix.k.';
const INDICE_SUDOKUS = 'crucigramix.sudokus';
export const ID_SUDOKU = 'sudoku-';
/** Los sumsudokus de la colección se guardan como sudokus con este prefijo delante de su id. */
export const ID_SUMAS = 'sumas-';

export interface ResumenSudoku extends TiempoResumen {
  id: string;
  creado: number;
  titulo?: string;
  nivel: Sudoku['nivel'];
  progreso: number; // 0..1
  terminado: boolean;
}

function leerIndiceSudokus(): ResumenSudoku[] {
  try { return JSON.parse(localStorage.getItem(INDICE_SUDOKUS) ?? '[]'); } catch { return []; }
}

/** Los sudokus, o con `sumas` los sumsudokus empezados. */
export function listarSudokus(sumas = false): ResumenSudoku[] {
  return leerIndiceSudokus().filter((r) => r.id.startsWith(ID_SUMAS) === sumas).sort((a, b) => b.creado - a.creado);
}

export function cargarSudoku(id: string): Sudoku | null {
  try {
    const t = localStorage.getItem(PREFIJO_SUDOKU + id);
    return t ? (JSON.parse(t) as Sudoku) : null;
  } catch { return null; }
}

export function guardarSudoku(s: Sudoku): void {
  const libres = s.pistas.filter((x) => !x).length;
  const escritas = s.entradas.filter((x, i) => x && !s.pistas[i]).length;
  const resumen: ResumenSudoku = {
    id: s.id, creado: s.creado, titulo: s.titulo?.trim() || undefined, nivel: s.nivel,
    progreso: libres ? escritas / libres : 1, terminado: !!s.terminado, ...tiempoResumen(s),
  };
  try {
    localStorage.setItem(PREFIJO_SUDOKU + s.id, JSON.stringify(s));
    localStorage.setItem(INDICE_SUDOKUS, JSON.stringify([resumen, ...leerIndiceSudokus().filter((r) => r.id !== s.id)]));
    if (s.terminado && s.id.startsWith(ID_SUMAS)) anotarResuelto('sumas', s.id.slice(ID_SUMAS.length));
  } catch { /* almacenamiento lleno o bloqueado: la partida sigue en memoria */ }
}

export function borrarSudoku(id: string): void {
  try {
    localStorage.removeItem(PREFIJO_SUDOKU + id);
    localStorage.setItem(INDICE_SUDOKUS, JSON.stringify(leerIndiceSudokus().filter((r) => r.id !== id)));
  } catch { /* nada que hacer */ }
}
