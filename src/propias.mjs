// Palabras propias: el usuario da unas palabras y el programa les busca sitio en la
// cuadrícula antes de componer el resto alrededor.
import { prepararFijas, generarMejor } from './generador.mjs';

// Busca al azar una colocación válida para todas las palabras. Devuelve la lista de fijas
// ({ palabra, fila, columna, sentido }) o null si no encuentra ninguna.
// Reglas: las palabras pueden cruzarse si coinciden en la letra, pero no solaparse en el
// mismo sentido ni ir en paralelo a menos de `separacion` líneas (pegadas dejan al generador
// sin margen, y a una línea de distancia la de en medio se llena de casillas negras).
export function colocarPropias(R, C, modo, palabras, azar, separacion = 2) {
  const orden = [...palabras].sort((a, b) => b.length - a.length);
  const fijas = [];
  const enH = new Uint8Array(R * C), enV = new Uint8Array(R * C);
  let sentido = azar() < 0.5 ? 'H' : 'V';
  for (const palabra of orden) {
    let puesta = false;
    for (let intento = 0; intento < 300 && !puesta; intento++) {
      const s = intento % 3 === 2 ? (sentido === 'H' ? 'V' : 'H') : sentido; // casi siempre alternando
      const n = palabra.length;
      const maxF = s === 'H' ? R : R - n + 1, maxC = s === 'H' ? C - n + 1 : C;
      if (maxF <= 0 || maxC <= 0) continue;
      const f = { palabra, fila: Math.floor(azar() * maxF), columna: Math.floor(azar() * maxC), sentido: s };
      const paso = s === 'H' ? 1 : C, lado = s === 'H' ? C : 1;
      const propio = s === 'H' ? enH : enV;
      let libre = true;
      for (let i = 0; i < n && libre; i++) {
        const idx = f.fila * C + f.columna + i * paso;
        const col = idx % C;
        if (propio[idx]) libre = false;
        // casillas en paralelo: encima/debajo para una horizontal, a los lados para una vertical
        for (let d = 1; d <= separacion && libre; d++) {
          if (s === 'H') {
            if ((idx - d * lado >= 0 && enH[idx - d * lado]) || (idx + d * lado < R * C && enH[idx + d * lado])) libre = false;
          } else if ((col - d >= 0 && enV[idx - d]) || (col + d < C && enV[idx + d])) libre = false;
        }
      }
      if (!libre || prepararFijas(R, C, modo, [...fijas, f]).error) continue;
      fijas.push(f);
      for (let i = 0; i < n; i++) propio[f.fila * C + f.columna + i * paso] = 1;
      puesta = true;
    }
    if (!puesta) return null;
    sentido = sentido === 'H' ? 'V' : 'H';
  }
  return fijas;
}

// Compone un crucigrama que contiene todas las palabras dadas. Prueba varias colocaciones,
// repartiendo el tiempo entre ellas, y devuelve la más limpia de las que el generador consigue
// completar (con sus fijas en .fijas), o null si no completa ninguna.
export function generarConPropias(dic, opciones, palabras) {
  const { filas: R, columnas: C, modo = 'negros' } = opciones;
  const tiempoMs = opciones.tiempoMs ?? 15000;
  const fin = Date.now() + tiempoMs;
  const porColocacion = Math.max(2000, tiempoMs / 5);
  const nota = (g) => g.cortes + g.sueltas * 0.5 + g.dos * 0.5;
  let semilla = opciones.semilla ?? 1;
  let x = semilla;
  const azar = () => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return x / 0x80000000; };
  let colocaciones = 0, fallidas = 0, mejor = null;
  while (Date.now() < fin) {
    // Si con la separación amplia no caben, se prueba con las palabras más juntas.
    const fijas = colocarPropias(R, C, modo, palabras, azar, fallidas < 20 ? 2 : 1);
    if (!fijas) { if (++fallidas > 200) break; continue; }
    colocaciones++;
    const g = generarMejor(dic, {
      ...opciones, fijas, semilla,
      tiempoMs: Math.min(porColocacion, Math.max(500, fin - Date.now())),
    });
    semilla += 1000;
    if (g && (!mejor || nota(g) < nota(mejor))) mejor = { ...g, fijas };
  }
  return mejor ? { ...mejor, colocaciones } : null;
}
