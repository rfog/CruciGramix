// Generador de dameros. Sin dependencias del navegador: también funciona en Node.
//
// Un damero reparte todas las letras de un texto entre palabras con definición: al resolver
// las definiciones, las letras pasan a su casilla del texto. Aquí se buscan esas palabras.
//
// Método: se van eligiendo palabras que gastan las letras que más sobran y, cuando quedan pocas,
// se busca de forma exhaustiva un grupo de palabras que las use exactamente. Si no sale, se
// vuelve a empezar; hay tiempo para cientos de intentos. Si aun así sobran letras, se devuelven
// en `dadas` para dejarlas ya escritas en el texto.

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÑ';
const cod = (ch) => ALFABETO.indexOf(ch);

/** Mayúsculas, sin tildes, con Ñ. */
export function normalizar(t) {
  return t.toUpperCase().replace(/Ñ/g, '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\u0001/g, 'Ñ');
}

/** Patrón del texto: sus letras normalizadas y un «#» entre palabras. */
export function patronDe(texto) {
  return normalizar(texto).replace(/[^A-ZÑ]+/g, '#').replace(/^#|#$/g, '');
}

function fichaDe(p) {
  const n = new Uint8Array(27);
  for (const ch of p) n[cod(ch)]++;
  const pares = [];
  for (let c = 0; c < 27; c++) if (n[c]) pares.push(c, n[c]);
  return { p, pares, raiz: p.slice(0, 5) };
}
const cabe = (f, resto) => {
  for (let i = 0; i < f.pares.length; i += 2) if (resto[f.pares[i]] < f.pares[i + 1]) return false;
  return true;
};
const gastar = (f, resto, signo) => {
  for (let i = 0; i < f.pares.length; i += 2) resto[f.pares[i]] -= signo * f.pares[i + 1];
};

/**
 * Busca las palabras de un damero.
 * @param {{ patron: string, palabras: [string, number][], tiempoMs?: number, azar?: () => number }} o
 *   `palabras`: [palabra, frecuencia de uso], solo las que tienen definición.
 * @returns {{ palabras: { palabra: string, casillas: number[] }[], dadas: number[], intentos: number } | null}
 *   `casillas`: para cada letra de la palabra, su posición en el texto (contando solo letras).
 */
export function generarDamero({ patron, palabras, tiempoMs = 2000, azar = Math.random }) {
  const letras = patron.replace(/#/g, '');
  const N = letras.length;
  if (N < 20) return null;
  const delTexto = new Set(patron.split('#'));
  const raicesTexto = new Set([...delTexto].filter((p) => p.length >= 5).map((p) => p.slice(0, 5)));

  const total = new Uint16Array(27);
  for (const ch of letras) total[cod(ch)]++;

  // Dos bolsas: las palabras conocidas y de buen tamaño para el grueso, y todas (también las
  // cortas) para el remate exacto.
  const grueso = [], remate = [];
  const frecLetra = new Float64Array(27);
  let sumaLetras = 0;
  for (const [p, fr] of palabras) {
    if (p.length < 3 || p.length > 11 || delTexto.has(p) || raicesTexto.has(p.slice(0, 5))) continue;
    const f = fichaDe(p);
    if (!cabe(f, total)) continue;
    f.buena = p.length >= 4 && fr >= 1500;
    if (p.length <= 9) remate.push(f);
    if (p.length >= 5 && fr >= 1000) {
      grueso.push(f);
      for (const ch of p) { frecLetra[cod(ch)]++; sumaLetras++; }
    }
  }
  if (grueso.length < 50) return null;
  for (let c = 0; c < 27; c++) frecLetra[c] = (frecLetra[c] + 1) / (sumaLetras + 27);
  // Para el remate, de cada letra las palabras que la contienen.
  // Hay dos juegos: solo con palabras conocidas de 4 letras o más, y con todas.
  const conLetraBuenas = Array.from({ length: 27 }, () => []);
  const conLetraTodas = Array.from({ length: 27 }, () => []);
  for (const f of remate) {
    for (let i = 0; i < f.pares.length; i += 2) {
      conLetraTodas[f.pares[i]].push(f);
      if (f.buena) conLetraBuenas[f.pares[i]].push(f);
    }
  }

  const inicio = Date.now(), fin = inicio + tiempoMs;
  let mejor = null, intentos = 0;

  while (Date.now() < fin) {
    intentos++;
    // La primera mitad del tiempo se exige rematar con palabras conocidas; después, con cualquiera.
    const exigente = Date.now() - inicio < tiempoMs / 2;
    const conLetra = exigente ? conLetraBuenas : conLetraTodas;
    const minimo = exigente ? 4 : 3;
    const resto = Uint16Array.from(total);
    let quedan = N;
    const elegidas = [], raices = new Set();
    const tomar = (f) => { gastar(f, resto, 1); quedan -= f.p.length; elegidas.push(f); raices.add(f.raiz); };

    // Grueso: de unas cuantas al azar, la que más gasta las letras que sobran respecto a lo
    // habitual en las palabras. Así el resto se mantiene «normal» y el remate es posible.
    const umbral = 12 + Math.floor(azar() * 8);
    while (quedan > umbral) {
      let elegida = null, nota = -Infinity;
      for (let k = 0; k < 60; k++) {
        const f = grueso[Math.floor(azar() * grueso.length)];
        if (f.p.length > quedan - 3 || raices.has(f.raiz) || !cabe(f, resto)) continue;
        let n = 0;
        for (let i = 0; i < f.pares.length; i += 2) n += f.pares[i + 1] * Math.log((resto[f.pares[i]] + 0.5) / (frecLetra[f.pares[i]] * quedan + 0.5));
        n = n / f.p.length + azar() * 0.6;
        if (n > nota) { nota = n; elegida = f; }
      }
      if (!elegida) break;
      tomar(elegida);
    }

    // Remate exacto: siempre se ataca la letra más rara que quede, con lo que cada grupo de
    // palabras se prueba una sola vez y las ramas sin salida se cortan pronto.
    let nodos = 0;
    const rematar = (prof) => {
      if (quedan === 0) return true;
      if (prof === 0 || quedan < minimo || ++nodos > 20000) return false;
      let rara = -1;
      for (let c = 0; c < 27; c++) if (resto[c] && (rara < 0 || frecLetra[c] < frecLetra[rara])) rara = c;
      const lista = conLetra[rara];
      const desde = Math.floor(azar() * lista.length);
      for (let k = 0; k < lista.length; k++) {
        const f = lista[(desde + k) % lista.length];
        if (f.p.length > quedan || (quedan - f.p.length > 0 && quedan - f.p.length < minimo) || raices.has(f.raiz) || !cabe(f, resto)) continue;
        tomar(f);
        if (rematar(prof - 1)) return true;
        gastar(f, resto, -1); quedan += f.p.length; elegidas.pop(); raices.delete(f.raiz);
      }
      return false;
    };
    const exacto = quedan <= 26 && rematar(4);
    if (!exacto && exigente) continue;
    if (!exacto) {
      // Sin remate exacto: se aprovecha lo que se pueda y el resto serán letras dadas.
      let puesta = true;
      while (puesta && quedan >= 3) {
        puesta = false;
        for (let k = 0; k < 400 && !puesta; k++) {
          const f = remate[Math.floor(azar() * remate.length)];
          if (f.p.length <= quedan && !raices.has(f.raiz) && cabe(f, resto)) { tomar(f); puesta = true; }
        }
      }
    }
    if (!mejor || quedan < mejor.quedan) mejor = { quedan, elegidas: [...elegidas], resto: Uint16Array.from(resto) };
    if (exacto) break;
  }
  if (!mejor) return null;

  // Reparto de casillas: las posiciones de cada letra, barajadas, se van dando a las palabras.
  const posiciones = Array.from({ length: 27 }, () => []);
  for (let i = 0; i < N; i++) posiciones[cod(letras[i])].push(i);
  for (const v of posiciones) {
    for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; }
  }
  const resultado = mejor.elegidas
    .sort((a, b) => b.p.length - a.p.length || (a.p < b.p ? -1 : 1))
    .map((f) => ({ palabra: f.p, casillas: [...f.p].map((ch) => posiciones[cod(ch)].pop()) }));
  const dadas = posiciones.flat().sort((a, b) => a - b);
  return { palabras: resultado, dadas, intentos };
}
