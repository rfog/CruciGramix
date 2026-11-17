// Generador de sudokus con tres niveles de dificultad.
//
// La dificultad no se mide por el número de pistas sino por las técnicas que hacen falta para
// resolverlo razonando, como lo haría una persona:
//   fácil   — solo «únicos»: la casilla que ya solo admite un número, o el número que en una
//             fila, columna o caja solo cabe en una casilla.
//   medio   — además, candidatos bloqueados (un número que en una caja solo va en una fila o
//             columna, o al revés) y parejas desnudas u ocultas.
//   difícil — además, tríos desnudos u ocultos, ala X (X-wing), pez espada y ala Y (XY-wing).
// Ningún nivel exige probar a ciegas: todos se resuelven razonando y tienen solución única.
//
// Cómo se compone: se rellena una cuadrícula completa al azar y se van quitando números por
// parejas simétricas mientras la solución siga siendo única y siga resolviéndose sin pasar del
// nivel pedido. Si al final no exige ese nivel (un «difícil» que sale medio), se repite.
//
// Módulo sin dependencias del navegador: se usa en la app y desde Node (tools/sudoku.mjs).

export const NIVELES = { facil: 1, medio: 2, dificil: 3 };
// Con pocas pistas, hasta un sudoku de «únicos» cuesta de ver: se deja un mínimo por nivel.
const MIN_PISTAS = { facil: 36, medio: 30, dificil: 0 };

// --- Geometría: unidades (9 filas, 9 columnas, 9 cajas) y vecinas de cada casilla ---
const FILA = (i) => Math.floor(i / 9), COL = (i) => i % 9, CAJA = (i) => Math.floor(FILA(i) / 3) * 3 + Math.floor(COL(i) / 3);
export const UNIDADES = [];
for (let r = 0; r < 9; r++) UNIDADES.push(Array.from({ length: 9 }, (_, c) => r * 9 + c));
for (let c = 0; c < 9; c++) UNIDADES.push(Array.from({ length: 9 }, (_, r) => r * 9 + c));
for (let b = 0; b < 9; b++) {
  const r0 = Math.floor(b / 3) * 3, c0 = (b % 3) * 3;
  UNIDADES.push(Array.from({ length: 9 }, (_, k) => (r0 + Math.floor(k / 3)) * 9 + c0 + (k % 3)));
}
/** Unidades de cada casilla: [fila, columna, caja] como índices de UNIDADES. */
export const UNIDADES_DE = Array.from({ length: 81 }, (_, i) => [FILA(i), 9 + COL(i), 18 + CAJA(i)]);
const VECINAS = Array.from({ length: 81 }, (_, i) => {
  const s = new Set();
  for (const u of UNIDADES_DE[i]) for (const j of UNIDADES[u]) if (j !== i) s.add(j);
  return [...s];
});
const ve = (a, b) => a !== b && (FILA(a) === FILA(b) || COL(a) === COL(b) || CAJA(a) === CAJA(b));

const TODOS = 0x3fe; // bits 1..9
const bit = (d) => 1 << d;
const cuenta = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
const digitos = (m) => { const r = []; for (let d = 1; d <= 9; d++) if (m & bit(d)) r.push(d); return r; };

// --- Azar reproducible ---
function azar(semilla) {
  let x = semilla >>> 0 || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}
const barajar = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// --- Fuerza bruta: rellenar y contar soluciones ---
/** Cuenta soluciones hasta `tope` (vuelta atrás eligiendo la casilla con menos candidatos). */
export function contarSoluciones(celdas, tope = 2) {
  const g = Array.from(celdas);
  let n = 0;
  const fila = new Uint16Array(9), col = new Uint16Array(9), caja = new Uint16Array(9);
  for (let i = 0; i < 81; i++) if (g[i]) {
    const b = bit(g[i]);
    if ((fila[FILA(i)] | col[COL(i)] | caja[CAJA(i)]) & b) return 0; // repetido: no hay solución
    fila[FILA(i)] |= b; col[COL(i)] |= b; caja[CAJA(i)] |= b;
  }
  (function paso() {
    let mejor = -1, mejorMask = 0, menos = 10;
    for (let i = 0; i < 81; i++) if (!g[i]) {
      const m = TODOS & ~(fila[FILA(i)] | col[COL(i)] | caja[CAJA(i)]);
      const c = cuenta(m);
      if (c < menos) { menos = c; mejor = i; mejorMask = m; if (c <= 1) break; }
    }
    if (mejor < 0) { n++; return; }
    for (const d of digitos(mejorMask)) {
      const b = bit(d), r = FILA(mejor), c = COL(mejor), x = CAJA(mejor);
      g[mejor] = d; fila[r] |= b; col[c] |= b; caja[x] |= b;
      paso();
      g[mejor] = 0; fila[r] &= ~b; col[c] &= ~b; caja[x] &= ~b;
      if (n >= tope) return;
    }
  })();
  return n;
}

function rellenar(rnd) {
  const g = new Array(81).fill(0);
  const fila = new Uint16Array(9), col = new Uint16Array(9), caja = new Uint16Array(9);
  (function paso(i) {
    if (i === 81) return true;
    const m = TODOS & ~(fila[FILA(i)] | col[COL(i)] | caja[CAJA(i)]);
    for (const d of barajar(digitos(m), rnd)) {
      const b = bit(d);
      g[i] = d; fila[FILA(i)] |= b; col[COL(i)] |= b; caja[CAJA(i)] |= b;
      if (paso(i + 1)) return true;
      g[i] = 0; fila[FILA(i)] &= ~b; col[COL(i)] &= ~b; caja[CAJA(i)] &= ~b;
    }
    return false;
  })(0);
  return g;
}

// --- Resolución lógica, técnica a técnica ---
class Tablero {
  constructor(celdas) {
    this.g = Array.from(celdas);
    this.cand = new Uint16Array(81);
    for (let i = 0; i < 81; i++) {
      if (this.g[i]) continue;
      let m = TODOS;
      for (const j of VECINAS[i]) if (this.g[j]) m &= ~bit(this.g[j]);
      this.cand[i] = m;
    }
    this.libres = this.g.filter((x) => !x).length;
  }
  poner(i, d) {
    this.g[i] = d; this.cand[i] = 0; this.libres--;
    for (const j of VECINAS[i]) this.cand[j] &= ~bit(d);
  }
  quitar(i, mascara) {
    if (this.g[i] || !(this.cand[i] & mascara)) return false;
    this.cand[i] &= ~mascara;
    return true;
  }
  /** Casillas de la unidad donde aún puede ir d. */
  sitios(u, d) { return UNIDADES[u].filter((i) => this.cand[i] & bit(d)); }
}

// Nivel 1
function unicos(t) {
  let hubo = false;
  for (let i = 0; i < 81; i++) if (!t.g[i] && cuenta(t.cand[i]) === 1) { t.poner(i, digitos(t.cand[i])[0]); hubo = true; }
  for (let u = 0; u < 27; u++) for (let d = 1; d <= 9; d++) {
    const s = t.sitios(u, d);
    if (s.length === 1) { t.poner(s[0], d); hubo = true; }
  }
  return hubo;
}

// Nivel 2
function bloqueados(t) {
  let hubo = false;
  for (let d = 1; d <= 9; d++) {
    // Señalando: en una caja, d solo en una fila o columna -> fuera de la caja no va en esa línea.
    for (let b = 18; b < 27; b++) {
      const s = t.sitios(b, d);
      if (s.length < 2) continue;
      for (const [linea, base] of [[FILA, 0], [COL, 9]]) {
        if (s.every((i) => linea(i) === linea(s[0]))) {
          for (const j of UNIDADES[base + linea(s[0])]) if (CAJA(j) !== b - 18 && t.quitar(j, bit(d))) hubo = true;
        }
      }
    }
    // Reclamando: en una línea, d solo dentro de una caja -> en el resto de la caja no va.
    for (let u = 0; u < 18; u++) {
      const s = t.sitios(u, d);
      if (s.length < 2 || !s.every((i) => CAJA(i) === CAJA(s[0]))) continue;
      for (const j of UNIDADES[18 + CAJA(s[0])]) if (!UNIDADES[u].includes(j) && t.quitar(j, bit(d))) hubo = true;
    }
  }
  return hubo;
}

// Grupos de n casillas de una unidad con n candidatos entre todas (desnudos) o n números que solo
// caben en las mismas n casillas (ocultos).
function combinaciones(a, n, desde = 0, acc = [], res = []) {
  if (acc.length === n) { res.push([...acc]); return res; }
  for (let i = desde; i < a.length; i++) { acc.push(a[i]); combinaciones(a, n, i + 1, acc, res); acc.pop(); }
  return res;
}
function desnudos(t, n) {
  let hubo = false;
  for (let u = 0; u < 27; u++) {
    const libres = UNIDADES[u].filter((i) => !t.g[i] && cuenta(t.cand[i]) <= n);
    for (const grupo of combinaciones(libres, n)) {
      const m = grupo.reduce((a, i) => a | t.cand[i], 0);
      if (cuenta(m) !== n) continue;
      for (const j of UNIDADES[u]) if (!grupo.includes(j) && t.quitar(j, m)) hubo = true;
    }
  }
  return hubo;
}
function ocultos(t, n) {
  let hubo = false;
  for (let u = 0; u < 27; u++) {
    const ds = [];
    for (let d = 1; d <= 9; d++) { const k = t.sitios(u, d).length; if (k >= 2 && k <= n) ds.push(d); }
    for (const grupo of combinaciones(ds, n)) {
      const casillas = new Set(grupo.flatMap((d) => t.sitios(u, d)));
      if (casillas.size !== n) continue;
      const m = grupo.reduce((a, d) => a | bit(d), 0);
      for (const i of casillas) if (t.quitar(i, TODOS & ~m)) hubo = true;
    }
  }
  return hubo;
}

// Nivel 3: peces (ala X con 2 líneas, pez espada con 3) y ala Y.
function peces(t, n) {
  let hubo = false;
  for (let d = 1; d <= 9; d++) {
    for (const [base, otra, pos] of [[0, 9, COL], [9, 0, FILA]]) {
      const lineas = [];
      for (let k = 0; k < 9; k++) {
        const s = t.sitios(base + k, d);
        if (s.length >= 2 && s.length <= n) lineas.push([k, s.map(pos)]);
      }
      for (const grupo of combinaciones(lineas, n)) {
        const cruzadas = new Set(grupo.flatMap(([, ps]) => ps));
        if (cruzadas.size !== n) continue;
        const usadas = new Set(grupo.map(([k]) => k));
        for (const c of cruzadas) for (const j of UNIDADES[otra + c]) {
          const k = base === 0 ? FILA(j) : COL(j);
          if (!usadas.has(k) && t.quitar(j, bit(d))) hubo = true;
        }
      }
    }
  }
  return hubo;
}
function alaY(t) {
  let hubo = false;
  const dobles = [];
  for (let i = 0; i < 81; i++) if (!t.g[i] && cuenta(t.cand[i]) === 2) dobles.push(i);
  for (const p of dobles) {
    const [a, b] = digitos(t.cand[p]);
    const pinzas = dobles.filter((q) => ve(p, q));
    for (const x of pinzas) for (const y of pinzas) {
      if (x >= y) continue;
      const mx = t.cand[x], my = t.cand[y];
      // x = {a,c}, y = {b,c} (o al revés), con c distinto de a y b.
      const c1 = mx & ~bit(a), c2 = my & ~bit(b);
      const c3 = mx & ~bit(b), c4 = my & ~bit(a);
      let c = 0;
      if ((mx & bit(a)) && (my & bit(b)) && c1 === c2 && cuenta(c1) === 1 && !(c1 & (bit(a) | bit(b)))) c = c1;
      else if ((mx & bit(b)) && (my & bit(a)) && c3 === c4 && cuenta(c3) === 1 && !(c3 & (bit(a) | bit(b)))) c = c3;
      if (!c) continue;
      for (const j of VECINAS[x]) if (j !== y && j !== p && ve(j, y) && t.quitar(j, c)) hubo = true;
    }
  }
  return hubo;
}

const TECNICAS = [
  [1, unicos],
  [2, bloqueados], [2, (t) => desnudos(t, 2)], [2, (t) => ocultos(t, 2)],
  [3, (t) => desnudos(t, 3)], [3, (t) => ocultos(t, 3)], [3, (t) => peces(t, 2)], [3, (t) => peces(t, 3)], [3, alaY],
];

/**
 * Resuelve razonando sin pasar de `maxNivel`. Devuelve el nivel más alto que hizo falta, o 0 si
 * con esas técnicas no se llega al final.
 */
export function calificar(celdas, maxNivel = 3) {
  return resolverRazonando(celdas, maxNivel).nivel;
}

/** Como calificar, pero devuelve también cómo queda la cuadrícula. */
export function resolverRazonando(celdas, maxNivel = 3) {
  const t = new Tablero(celdas);
  let nivel = 1;
  while (t.libres) {
    let avance = false;
    for (const [n, tecnica] of TECNICAS) {
      if (n > maxNivel) break;
      if (tecnica(t)) { nivel = Math.max(nivel, n); avance = true; break; } // tras cada avance, otra vez desde lo más sencillo
    }
    if (!avance) return { nivel: 0, celdas: t.g };
  }
  return { nivel, celdas: t.g };
}

/**
 * Compone un sudoku del nivel pedido ('facil' | 'medio' | 'dificil').
 * Devuelve { pistas: number[81] (0 = vacía), solucion: number[81], nivel } o null si no lo
 * consigue en `intentos`.
 */
export function generarSudoku(nivelPedido, semilla = Date.now(), intentos = 400) {
  const objetivo = NIVELES[nivelPedido];
  const rnd = azar(semilla);
  for (let k = 0; k < intentos; k++) {
    const solucion = rellenar(rnd);
    const pistas = solucion.slice();
    // Parejas simétricas respecto al centro, en orden aleatorio.
    const parejas = barajar(Array.from({ length: 41 }, (_, i) => i), rnd);
    let quedan = 81;
    for (const i of parejas) {
      const j = 80 - i;
      if (quedan - (i === j ? 1 : 2) < MIN_PISTAS[nivelPedido]) break;
      const a = pistas[i], b = pistas[j];
      pistas[i] = 0; pistas[j] = 0;
      if (contarSoluciones(pistas, 2) !== 1 || !calificar(pistas, objetivo)) { pistas[i] = a; pistas[j] = b; }
      else quedan -= i === j ? 1 : 2;
    }
    if (calificar(pistas, objetivo) === objetivo) return { pistas, solucion, nivel: nivelPedido };
  }
  return null;
}
