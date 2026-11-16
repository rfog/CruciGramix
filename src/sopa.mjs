// Generador de sopas de letras. Sin dependencias del navegador: también funciona en Node.
//
// Coloca las palabras al azar (pueden cruzarse si coinciden en la letra), rellena el resto con
// letras en la proporción del español y comprueba que cada palabra aparece una sola vez.

/** Direcciones (df, dc) permitidas en cada nivel. */
export const DIRECCIONES = {
  facil: [[0, 1], [1, 0]],
  medio: [[0, 1], [1, 0], [1, 1], [-1, 1]],
  dificil: [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]],
};
const TODAS = DIRECCIONES.dificil;

// Frecuencia aproximada de cada letra en español (por mil), para el relleno.
const FRECUENCIA = {
  E: 137, A: 125, O: 87, S: 80, R: 69, N: 67, I: 63, D: 59, L: 50, C: 47, T: 46, U: 39, M: 32, P: 25,
  B: 14, G: 10, V: 9, Y: 9, Q: 9, H: 7, F: 7, Z: 5, J: 4, Ñ: 3, X: 2, K: 1, W: 1,
};
const BOMBO = Object.entries(FRECUENCIA).flatMap(([l, n]) => new Array(n).fill(l));

const alReves = (p) => [...p].reverse().join('');

/** Dos palabras chocan si una contiene a la otra, del derecho o del revés: la corta
 * aparecería dos veces en la sopa. */
function chocan(a, b) {
  const [corta, larga] = a.length <= b.length ? [a, b] : [b, a];
  return larga.includes(corta) || larga.includes(alReves(corta));
}

/** Veces que aparece una palabra en la cuadrícula, en cualquiera de las ocho direcciones. */
function apariciones(g, R, C, p) {
  let n = 0;
  for (let f = 0; f < R; f++) {
    for (let c = 0; c < C; c++) {
      if (g[f * C + c] !== p[0]) continue;
      for (const [df, dc] of TODAS) {
        const ff = f + df * (p.length - 1), cc = c + dc * (p.length - 1);
        if (ff < 0 || ff >= R || cc < 0 || cc >= C) continue;
        let i = 1;
        while (i < p.length && g[(f + df * i) * C + c + dc * i] === p[i]) i++;
        if (i === p.length) n++;
      }
    }
  }
  return n;
}

/**
 * Genera una sopa.
 *  - obligatorias: palabras que deben entrar (las propias del usuario).
 *  - candidatas: palabras de relleno, en orden de preferencia.
 *  - cuantas: número total de palabras deseado.
 * Devuelve { letras, palabras: [{ palabra, fila, columna, df, dc }], sinSitio } o null si no
 * consigue una cuadrícula válida. `sinSitio` son las obligatorias que no han cabido.
 * @param {{ filas: number, columnas: number, nivel?: string, obligatorias?: string[], candidatas?: string[], cuantas?: number, azar?: () => number }} opciones
 */
export function generarSopa({ filas: R, columnas: C, nivel = 'medio', obligatorias = [], candidatas = [], cuantas = 12, azar = Math.random }) {
  const dirs = DIRECCIONES[nivel] ?? DIRECCIONES.medio;
  const g = new Array(R * C).fill('');
  const puestas = [];
  const sinSitio = [];

  const colocar = (p) => {
    if (p === alReves(p) || puestas.some((x) => chocan(x.palabra, p))) return false;
    // Todas las colocaciones válidas; las que cruzan otras palabras pesan más.
    const opciones = [];
    let total = 0;
    for (const [df, dc] of dirs) {
      for (let f = 0; f < R; f++) {
        const ff = f + df * (p.length - 1);
        if (ff < 0 || ff >= R) continue;
        for (let c = 0; c < C; c++) {
          const cc = c + dc * (p.length - 1);
          if (cc < 0 || cc >= C) continue;
          let cruces = 0, i = 0;
          for (; i < p.length; i++) {
            const x = g[(f + df * i) * C + c + dc * i];
            if (x === p[i]) cruces++; else if (x) break;
          }
          if (i < p.length || cruces === p.length) continue;
          const peso = 1 + cruces * 4;
          total += peso;
          opciones.push([f, c, df, dc, peso]);
        }
      }
    }
    if (!opciones.length) return false;
    let t = azar() * total, k = 0;
    while (k < opciones.length - 1 && (t -= opciones[k][4]) > 0) k++;
    const [f, c, df, dc] = opciones[k];
    for (let i = 0; i < p.length; i++) g[(f + df * i) * C + c + dc * i] = p[i];
    puestas.push({ palabra: p, fila: f, columna: c, df, dc });
    return true;
  };

  // Primero las obligatorias, de mayor a menor: las largas son las difíciles de encajar.
  for (const p of [...obligatorias].sort((a, b) => b.length - a.length)) if (!colocar(p)) sinSitio.push(p);
  // Las letras de las palabras no deben pasar de unos dos tercios: el resto es donde se esconden.
  const tope = R * C * 0.68;
  let usadas = () => g.reduce((n, x) => n + (x ? 1 : 0), 0);
  for (const p of candidatas) {
    if (puestas.length >= cuantas) break;
    if (usadas() + p.length * 0.7 > tope) continue;
    colocar(p);
  }
  if (!puestas.length) return null;

  // Relleno, repetido hasta que ninguna palabra salga dos veces por casualidad.
  const huecos = [];
  g.forEach((x, i) => { if (!x) huecos.push(i); });
  for (let intento = 0; intento < 40; intento++) {
    for (const i of huecos) g[i] = BOMBO[Math.floor(azar() * BOMBO.length)];
    if (puestas.every((x) => apariciones(g, R, C, x.palabra) === 1)) {
      return { letras: g.join(''), palabras: puestas, sinSitio };
    }
  }
  return null;
}
