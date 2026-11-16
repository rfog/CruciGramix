export type Modo = 'negros' | 'barras';
export type Sentido = 'H' | 'V';

export const NEGRO = 27;
export const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÑ';

export interface PalabraPuesta {
  palabra: string;
  fila: number;
  columna: number;
  sentido: Sentido;
  pista: string;
}

export interface Crucigrama {
  id: string;
  creado: number;
  /** Título puesto en el editor; sale en la lista y en el PDF. */
  titulo?: string;
  filas: number;
  columnas: number;
  modo: Modo;
  /** Por casilla: 0-26 letra de la solución, 27 casilla negra. */
  celdas: number[];
  /** Por casilla: 1 si hay barra a su izquierda / encima (modo barras). */
  barraIzq: number[];
  barraSup: number[];
  palabras: PalabraPuesta[];
  /** Por casilla: letra escrita por el jugador o cadena vacía. */
  entradas: string[];
  terminado?: boolean;
}

export interface PeticionGenerar {
  tipo: 'generar';
  id: number;
  urlDatos: string;
  filas: number;
  columnas: number;
  modo: Modo;
  tiempoMs: number;
  semilla: number;
  /** Palabras que el crucigrama debe contener, ya normalizadas (A-Z y Ñ). */
  propias?: PalabraPropia[];
}

export interface PalabraPropia {
  palabra: string;
  /** Definición dada por el usuario; si falta se usa la del léxico. */
  pista?: string;
}

export interface PeticionPistas {
  tipo: 'pistas';
  id: number;
  urlDatos: string;
  palabras: string[];
}

export type RespuestaGenerar =
  | { ok: true; crucigrama: Omit<Crucigrama, 'id' | 'creado' | 'entradas'> }
  | { ok: false; error: string };

// ---------- Sopas de letras ----------
export type Nivel = 'facil' | 'medio' | 'dificil';

export interface PalabraSopa {
  /** Tal como está en la cuadrícula: mayúsculas, sin tildes. */
  palabra: string;
  /** Tal como se muestra en la lista (con tildes). */
  texto: string;
  fila: number;
  columna: number;
  /** Dirección: avance de fila y de columna por letra (-1, 0 o 1). */
  df: number;
  dc: number;
}

export interface Sopa {
  id: string;
  creado: number;
  titulo?: string;
  filas: number;
  columnas: number;
  nivel: Nivel;
  /** Todas las letras, fila a fila. */
  letras: string;
  palabras: PalabraSopa[];
  /** Índices (en `palabras`) de las encontradas, en el orden en que se hallaron. */
  halladas: number[];
  terminado?: boolean;
}

export interface PeticionSopa {
  tipo: 'sopa';
  id: number;
  urlDatos: string;
  filas: number;
  columnas: number;
  nivel: Nivel;
  cuantas: number;
  minLetras: number;
  /** Palabras del usuario: normalizada y tal como la escribió. */
  propias?: { palabra: string; texto: string }[];
}

export type RespuestaSopa =
  | { ok: true; sopa: Omit<Sopa, 'id' | 'creado' | 'halladas'>; sinSitio: string[] }
  | { ok: false; error: string };

// ---------- Dameros ----------
export interface PalabraDamero {
  palabra: string;
  pista: string;
  /** Para cada letra, su posición en el texto (contando solo las letras). */
  casillas: number[];
}

export interface Damero {
  id: string;
  creado: number;
  titulo?: string;
  /** El texto original, con su puntuación y sus tildes; se muestra al terminar. */
  texto: string;
  autor?: string;
  obra?: string;
  /** Letras del texto (mayúsculas, sin tildes) con «#» entre palabras. */
  patron: string;
  palabras: PalabraDamero[];
  /** Posiciones que ya vienen escritas porque no se pudieron repartir entre las palabras. */
  dadas: number[];
  /** Por letra del texto: lo escrito por el jugador o cadena vacía. */
  entradas: string[];
  terminado?: boolean;
}

export interface PeticionDamero {
  tipo: 'damero';
  id: number;
  urlDatos: string;
  texto: string;
}

export type RespuestaDamero =
  | { ok: true; damero: Pick<Damero, 'patron' | 'palabras' | 'dadas'> }
  | { ok: false; error: string };
