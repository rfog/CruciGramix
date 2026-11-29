// Generador de sumsudokus (killer sudoku): las reglas del sudoku y, además, jaulas de casillas
// cuya suma se da, sin números repetidos dentro de una jaula. Algunos números pueden venir
// puestos: son las jaulas de una sola casilla.
//
// La dificultad se mide por las técnicas que hacen falta para resolverlo razonando:
//   fácil — únicos (como en el sudoku) y las combinaciones posibles de cada jaula
//           (16 en dos casillas solo puede ser 7+9; 6 en tres, 1+2+3).
//   medio — además, la regla del 45 (lo que les falta o les sobra a una fila, columna, caja o
//           franja de 2 o 3 filas o columnas, cuando son una o dos casillas), los números que
//           una jaula metida en una fila, columna o caja tiene que llevar, los candidatos
//           bloqueados y las parejas desnudas.
// Ninguno exige probar a ciegas.
//
// Cómo se compone: se rellena una solución al azar, se empieza con una jaula por casilla y se
// van uniendo jaulas vecinas mientras se siga resolviendo razonando sin pasar del nivel. Como
// el razonamiento solo hace deducciones seguras, si llega al final la solución es única.
//
// Módulo sin dependencias del navegador: lo usa tools/sumas.mjs desde Node para la colección.

import { UNIDADES, UNIDADES_DE } from './sudoku.mjs';

export const NIVELES_SUMAS = { facil: 1, medio: 2 };
// Tamaño máximo de jaula, cuántos números puestos se toleran y a cuántas jaulas se apunta.
// `puestos`: números a la vista en total; los que falten tras componer se destapan en casillas
// de jaulas grandes, en cajas distintas. Solo facilitan: el nivel se mide antes de ponerlos.
const CONF = {
  facil: { nivel: 1, maxTam: 3, maxDadas: 6, jaulas: 36, puestos: 8 },
  medio: { nivel: 2, maxTam: 5, maxDadas: 2, jaulas: 27, puestos: 4 },
};

const FILA = (i) => Math.floor(i / 9), COL = (i) => i % 9;
const TODOS = 0x3fe, bit = (d) => 1 << d;
const cuenta = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
const digitos = (m) => { const r = []; for (let d = 1; d <= 9; d++) if (m & bit(d)) r.push(d); return r; };
const VECINAS = Array.from({ length: 81 }, (_, i) => {
  const s = new Set();
  for (const u of UNIDADES_DE[i]) for (const j of UNIDADES[u]) if (j !== i) s.add(j);
  return [...s];
});
const VECINA = Array.from({ length: 81 }, (_, i) => { const s = new Uint8Array(81); for (const j of VECINAS[i]) s[j] = 1; return s; });
const ADYACENTES = Array.from({ length: 81 }, (_, i) =>
  [i - 9, i + 9, COL(i) ? i - 1 : -1, COL(i) < 8 ? i + 1 : -1].filter((j) => j >= 0 && j < 81));
const EN_UNIDAD = UNIDADES.map((u) => { const s = new Uint8Array(81); for (const i of u) s[i] = 1; return s; });

/** COMBOS[n][s]: máscaras de n números distintos (1-9) que suman s. */
export const COMBOS = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));
for (let m = 2; m < 1024; m += 2) COMBOS[cuenta(m)][digitos(m).reduce((a, b) => a + b, 0)].push(m);

// Regiones para la regla del 45: filas y columnas sueltas o en franjas de 2 y 3, y las cajas.
export const REGIONES = [];
for (let a = 0; a < 9; a++) for (let k = 1; k <= 3 && a + k <= 9; k++) {
  REGIONES.push(UNIDADES.slice(a, a + k).flat());
  REGIONES.push(UNIDADES.slice(9 + a, 9 + a + k).flat());
}
for (let b = 18; b < 27; b++) REGIONES.push(UNIDADES[b]);
const EN_REGION = REGIONES.map((r) => { const s = new Uint8Array(81); for (const i of r) s[i] = 1; return s; });

function azar(semilla) {
  let x = semilla >>> 0 || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}
const barajar = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function rellenar(rnd) {
  const g = new Array(81).fill(0);
  (function paso(i) {
    if (i === 81) return true;
    let m = TODOS;
    for (const j of VECINAS[i]) if (g[j]) m &= ~bit(g[j]);
    for (const d of barajar(digitos(m), rnd)) { g[i] = d; if (paso(i + 1)) return true; g[i] = 0; }
    return false;
  })(0);
  return g;
}

/**
 * Resuelve razonando sin pasar de `maxNivel`. `jaulas`: [{ suma, casillas }]; las de una casilla
 * son números dados. `puestos`: [casilla, número] de números dados dentro de jaulas grandes.
 * Devuelve { nivel, celdas }: nivel 0 si no llega al final.
 */
export function resolverSumas(jaulas, maxNivel = 2, puestos = []) {
  const g = new Array(81).fill(0), cand = new Uint16Array(81).fill(TODOS);
  let libres = 81, nivel = 1, roto = false;
  const poner = (i, d) => {
    if (!(cand[i] & bit(d))) { roto = true; return; }
    g[i] = d; cand[i] = 0; libres--;
    for (const j of VECINAS[i]) cand[j] &= ~bit(d);
  };
  const quitar = (i, m) => {
    if (g[i] || !(cand[i] & m)) return false;
    cand[i] &= ~m;
    if (!cand[i]) roto = true;
    return true;
  };
  const enUnaUnidad = jaulas.map((j) => {
    const r = [];
    for (let u = 0; u < 27; u++) if (j.casillas.every((i) => EN_UNIDAD[u][i])) r.push(u);
    return r;
  });
  // Combinaciones de la jaula compatibles con lo puesto y con los candidatos (sin lo ya puesto).
  const combosValidos = (j) => {
    let pm = 0;
    const vac = [];
    for (const i of j.casillas) if (g[i]) pm |= bit(g[i]); else vac.push(i);
    const res = [];
    for (const c of COMBOS[j.casillas.length][j.suma] ?? []) {
      if ((c & pm) !== pm) continue;
      const r = c & ~pm;
      let union = 0, vale = true;
      for (const i of vac) { const x = cand[i] & r; if (!x) { vale = false; break; } union |= x; }
      if (vale && union === r) res.push(r);
    }
    return res;
  };

  const unicos = () => {
    let h = false;
    for (let i = 0; i < 81; i++) if (!g[i] && cuenta(cand[i]) === 1) { poner(i, digitos(cand[i])[0]); h = true; }
    for (let u = 0; u < 27; u++) for (let d = 1; d <= 9; d++) {
      let sitio = -1, n = 0;
      for (const i of UNIDADES[u]) if (cand[i] & bit(d)) { sitio = i; n++; }
      if (n === 1) { poner(sitio, d); h = true; }
    }
    return h;
  };
  const porJaula = () => {
    let h = false;
    for (const j of jaulas) {
      const v = combosValidos(j);
      if (!v.length) { roto = true; return false; }
      const u = v.reduce((a, c) => a | c, 0);
      for (const i of j.casillas) if (quitar(i, TODOS & ~u)) h = true;
    }
    return h;
  };
  const obligados = () => {
    let h = false;
    jaulas.forEach((j, k) => {
      if (!enUnaUnidad[k].length) return;
      const v = combosValidos(j);
      if (!v.length) return;
      const comun = v.reduce((a, c) => a & c, TODOS);
      if (!comun) return;
      for (const u of enUnaUnidad[k]) for (const i of UNIDADES[u]) if (!j.casillas.includes(i) && quitar(i, comun)) h = true;
    });
    return h;
  };
  const regla45 = () => {
    for (let r = 0; r < REGIONES.length; r++) {
      const enR = EN_REGION[r], total = 45 * (REGIONES[r].length / 9);
      let dentro = 0, tocadas = 0;
      const inies = [], outies = [];
      for (const j of jaulas) {
        let n = 0;
        for (const i of j.casillas) n += enR[i];
        if (!n) continue;
        tocadas += j.suma;
        if (n === j.casillas.length) dentro += j.suma;
        else for (const i of j.casillas) (enR[i] ? inies : outies).push(i);
      }
      for (const [grupo, suma] of [[inies, total - dentro], [outies, tocadas - total]]) {
        if (!grupo.length || grupo.length > 6) continue;
        const vac = grupo.filter((i) => !g[i]);
        const resto = suma - grupo.reduce((a, i) => a + g[i], 0);
        if (vac.length === 1) {
          if (resto >= 1 && resto <= 9) { poner(vac[0], resto); return true; }
          roto = true; return false;
        }
        if (vac.length === 2) {
          const [a, b] = vac;
          let ma = 0, mb = 0;
          for (const x of digitos(cand[a])) {
            const y = resto - x;
            if (y >= 1 && y <= 9 && (cand[b] & bit(y)) && !(VECINA[a][b] && x === y)) { ma |= bit(x); mb |= bit(y); }
          }
          let h = quitar(a, TODOS & ~ma);
          if (quitar(b, TODOS & ~mb)) h = true;
          if (h) return true;
        }
      }
    }
    return false;
  };
  const bloqueados = () => {
    let h = false;
    for (let d = 1; d <= 9; d++) for (let u = 0; u < 27; u++) {
      const s = UNIDADES[u].filter((i) => cand[i] & bit(d));
      if (s.length < 2) continue;
      for (let w = 0; w < 27; w++) if (w !== u && s.every((i) => EN_UNIDAD[w][i]))
        for (const j of UNIDADES[w]) if (!s.includes(j) && quitar(j, bit(d))) h = true;
    }
    return h;
  };
  const parejas = () => {
    let h = false;
    for (let u = 0; u < 27; u++) {
      const L = UNIDADES[u].filter((i) => !g[i] && cuenta(cand[i]) === 2);
      for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
        if (cand[L[a]] !== cand[L[b]]) continue;
        const m = cand[L[a]];
        for (const j of UNIDADES[u]) if (j !== L[a] && j !== L[b] && quitar(j, m)) h = true;
      }
    }
    return h;
  };

  const TECNICAS = [[1, unicos], [1, porJaula], [2, obligados], [2, regla45], [2, bloqueados], [2, parejas]];
  for (const j of jaulas) if (j.casillas.length === 1) poner(j.casillas[0], j.suma);
  for (const [i, d] of puestos) if (!g[i]) poner(i, d);
  while (libres && !roto) {
    let avance = false;
    for (const [n, tecnica] of TECNICAS) {
      if (n > maxNivel) break;
      if (tecnica()) { nivel = Math.max(nivel, n); avance = true; break; }
      if (roto) break;
    }
    if (!avance) break;
  }
  return { nivel: libres || roto ? 0 : nivel, celdas: g };
}

/**
 * Compone un sumsudoku del nivel pedido ('facil' | 'medio').
 * Devuelve { nivel, solucion: number[81], pistas: number[81] (0 = vacía), jaulas } o null.
 * `jaulas` son las de dos casillas o más: [{ suma, casillas }], con las casillas en orden.
 */
export function generarSumas(nivelPedido, semilla = Date.now(), intentos = 60) {
  const cf = CONF[nivelPedido];
  const rnd = azar(semilla);
  for (let k = 0; k < intentos; k++) {
    const sol = rellenar(rnd);
    let jaulas = Array.from({ length: 81 }, (_, i) => ({ suma: sol[i], casillas: [i], mascara: bit(sol[i]) }));
    // Unir parejas de jaulas vecinas, primero las que dan jaulas más pequeñas.
    for (;;) {
      if (jaulas.length <= cf.jaulas) break;
      const de = new Int16Array(81);
      jaulas.forEach((j, x) => j.casillas.forEach((i) => (de[i] = x)));
      const parejas = new Map();
      jaulas.forEach((j, a) => {
        for (const i of j.casillas) for (const v of ADYACENTES[i]) {
          const b = de[v];
          if (b <= a || parejas.has(a * 100 + b)) continue;
          const jb = jaulas[b];
          if (j.casillas.length + jb.casillas.length > cf.maxTam || (j.mascara & jb.mascara)) continue;
          // Las de una casilla (números dados) tienen prioridad para que queden pocas.
          const peso = j.casillas.length + jb.casillas.length - (j.casillas.length === 1 || jb.casillas.length === 1 ? 1.5 : 0);
          parejas.set(a * 100 + b, [a, b, peso + rnd() * 1.6]);
        }
      });
      const orden = [...parejas.values()].sort((x, y) => x[2] - y[2]);
      let unida = false;
      for (const [a, b] of orden) {
        const ja = jaulas[a], jb = jaulas[b];
        const nueva = { suma: ja.suma + jb.suma, casillas: [...ja.casillas, ...jb.casillas].sort((x, y) => x - y), mascara: ja.mascara | jb.mascara };
        const prueba = jaulas.filter((_, x) => x !== a && x !== b);
        prueba.push(nueva);
        if (resolverSumas(prueba, cf.nivel).nivel) { jaulas = prueba; unida = true; break; }
      }
      if (!unida) break;
    }
    const dadas = jaulas.filter((j) => j.casillas.length === 1);
    if (dadas.length > cf.maxDadas) continue;
    const r = resolverSumas(jaulas, cf.nivel);
    if (r.nivel !== cf.nivel || r.celdas.some((x, i) => x !== sol[i])) continue;
    const pistas = new Array(81).fill(0);
    for (const j of dadas) pistas[j.casillas[0]] = j.suma;
    const grandes = jaulas.filter((j) => j.casillas.length > 1).map(({ suma, casillas }) => ({ suma, casillas }))
      .sort((x, y) => x.casillas[0] - y.casillas[0]);
    // Destapar números hasta los previstos, cada uno en una caja que aún no tenga ninguno.
    const caja = (i) => Math.floor(FILA(i) / 3) * 3 + Math.floor(COL(i) / 3);
    const conNumero = new Set(dadas.map((j) => caja(j.casillas[0])));
    for (const i of barajar([...Array(81).keys()], rnd)) {
      if (pistas.filter(Boolean).length >= cf.puestos) break;
      if (pistas[i] || conNumero.has(caja(i))) continue;
      pistas[i] = sol[i];
      conNumero.add(caja(i));
    }
    return { nivel: nivelPedido, solucion: sol, pistas, jaulas: grandes };
  }
  return null;
}
