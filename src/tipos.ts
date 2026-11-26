export type Modo = 'negros' | 'barras';
export type Sentido = 'H' | 'V';

/** Contrarreloj de una partida (ver reloj.ts). */
export interface Contrarreloj {
  /** Tiempo disponible en total, en ms: el inicial más lo ganado con las palabras. */
  limite: number;
  /** Palabras que ya dieron tiempo, para no premiarlas dos veces si se borran y se reescriben. */
  premiadas: number[];
  /** Ahora mismo está en negativo; al terminar, si acabó fuera de tiempo. */
  agotado?: boolean;
  /** Tiempo inicial en ms, si no es el del tipo de pasatiempo (sudoku: según el nivel). */
  inicial?: number;
}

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
  /** Tiempo activo de juego, en milisegundos (ver reloj.ts). */
  tiempo?: number;
  /** Solo si se eligió contrarreloj al crearla. */
  contrarreloj?: Contrarreloj;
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
  /** Tiempo activo de juego, en milisegundos (ver reloj.ts). */
  tiempo?: number;
  /** Solo si se eligió contrarreloj al crearla. */
  contrarreloj?: Contrarreloj;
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
  /** Tiempo activo de juego, en milisegundos (ver reloj.ts). */
  tiempo?: number;
  /** Solo si se eligió contrarreloj al crearla. */
  contrarreloj?: Contrarreloj;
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

// ---------- Sudokus ----------
export interface Sudoku {
  id: string;
  creado: number;
  titulo?: string;
  nivel: Nivel;
  /** 81 casillas, fila a fila: el número dado o 0 si está vacía. */
  pistas: number[];
  /** Solo en los sumsudokus: cada jaula es [suma, casillas…], con las casillas en orden. */
  jaulas?: number[][];
  /** Sumsudokus: combinaciones tachadas por el jugador para un grupo de casillas. La clave son
   * las casillas del grupo en orden, separadas por comas; el valor, las combinaciones tachadas
   * (bit d si lleva el número d), de todo el grupo, incluidos los números ya puestos. */
  tachadas?: Record<string, number[]>;
  solucion: number[];
  /** Lo escrito por el jugador (0 = nada); en las casillas dadas, el número dado. */
  entradas: number[];
  /** Notas del jugador por casilla: bit d (1-9) si anotó el número d. */
  notas: number[];
  /** Candidatos automáticos: las notas se rellenan y se mantienen al poner y quitar números. */
  notasAuto?: boolean;
  terminado?: boolean;
  /** Tiempo activo de juego, en milisegundos (ver reloj.ts). */
  tiempo?: number;
  /** Solo si se eligió contrarreloj al crearla. */
  contrarreloj?: Contrarreloj;
}
