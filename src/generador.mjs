// Generador de cuadrículas de crucigrama al estilo español.
//
// Rellena la cuadrícula casilla a casilla, de izquierda a derecha y de arriba abajo, llevando
// a la vez la palabra horizontal en curso y la vertical en curso de cada columna sobre un
// trie. Los cortes no están fijados de antemano: se ponen solo donde la búsqueda los necesita,
// así que salen los mínimos. Dos modos:
//   - 'negros': el corte es una casilla negra.
//   - 'barras': no hay casillas negras; el corte es una barra entre dos casillas.
//
// Código sin dependencias de Node: sirve igual en un Web Worker.

export const NEGRO = 27;
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÑ';
const N = 27;
const codigo = (ch) => (ch === 'Ñ' ? 26 : ch.charCodeAt(0) - 65);

// Construye el trie a partir de pares [palabra, peso]. La palabra va ya normalizada (A-Z, Ñ).
export function crearDiccionario(entradas, longitudMax) {
  let cap = 1 << 18;
  let n = 1;
  let hijos = new Int32Array(cap * N);
  let fin = new Uint8Array(cap);
  let propio = new Float32Array(cap);
  let total = 0;
  for (const [p, w] of entradas) {
    if (p.length < 2 || p.length > longitudMax) continue;
    let nodo = 0;
    for (let i = 0; i < p.length; i++) {
      const k = nodo * N + codigo(p[i]);
      let h = hijos[k];
      if (!h) {
        if (n === cap) {
          cap *= 2;
          const h2 = new Int32Array(cap * N); h2.set(hijos); hijos = h2;
          const f2 = new Uint8Array(cap); f2.set(fin); fin = f2;
          const p2 = new Float32Array(cap); p2.set(propio); propio = p2;
        }
        h = n++;
        hijos[k] = h;
      }
      nodo = h;
    }
    if (!fin[nodo]) total++;
    fin[nodo] = 1;
    propio[nodo] = Math.max(propio[nodo], w);
  }
  // Por nodo: peso acumulado de las palabras que cuelgan de él y máscara de longitudes
  // (bit d = hay una palabra que termina d letras más abajo). Los hijos tienen siempre un
  // identificador mayor que el padre, así que basta recorrer hacia atrás.
  const acum = new Float32Array(n);
  const mascara = new Uint16Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let m = fin[i] ? 1 : 0;
    let a = fin[i] ? propio[i] : 0;
    for (let c = 0; c < N; c++) {
      const h = hijos[i * N + c];
      if (h) { m |= mascara[h] << 1; a += acum[h]; }
    }
    mascara[i] = m & 0xffff;
    acum[i] = a;
  }
  return { hijos, fin, acum, mascara, nodos: n, palabras: total };
}

// Traduce las palabras fijadas ({ palabra, fila, columna, sentido }) a restricciones por
// casilla. Devuelve { error } si no caben o se contradicen entre sí; si no:
//   letra[i]:  -1 libre, 0-26 letra obligada, 27 casilla negra obligada
//   cortaH[i]: -1 libre, 0 prohibido cortar a la izquierda de la casilla, 1 corte obligado
//   cortaV[i]: lo mismo para el corte de encima
// Cada palabra fijada queda delimitada: en modo 'negros' con casilla negra antes y después
// (salvo en los bordes) y en modo 'barras' con una barra.
export function prepararFijas(R, C, modo, fijas) {
  const letra = new Int8Array(R * C).fill(-1);
  const cortaH = new Int8Array(R * C).fill(-1);
  const cortaV = new Int8Array(R * C).fill(-1);
  const casillas = (f) => {
    const paso = f.sentido === 'H' ? 1 : C;
    return Array.from({ length: f.palabra.length }, (_, i) => f.fila * C + f.columna + i * paso);
  };
  for (const f of fijas) {
    const n = f.palabra.length;
    if (f.fila < 0 || f.columna < 0 || (f.sentido === 'H' ? f.columna + n > C || f.fila >= R : f.fila + n > R || f.columna >= C)) {
      return { error: `«${f.palabra}» no cabe en la cuadrícula` };
    }
    let choque = false;
    casillas(f).forEach((idx, i) => {
      const cod = codigo(f.palabra[i]);
      if (letra[idx] >= 0 && letra[idx] !== cod) choque = true;
      else letra[idx] = cod;
    });
    if (choque) return { error: `«${f.palabra}» choca con otra palabra` };
  }
  let error = null;
  const cortar = (arr, idx) => { if (arr[idx] === 0) error = 'dos palabras se pisan'; else arr[idx] = 1; };
  const seguir = (arr, idx) => { if (arr[idx] === 1) error = 'dos palabras se pisan'; else arr[idx] = 0; };
  const negro = (idx) => { if (letra[idx] >= 0 && letra[idx] !== NEGRO) error = 'dos palabras quedan pegadas'; else letra[idx] = NEGRO; };
  for (const f of fijas) {
    const cs = casillas(f);
    const arr = f.sentido === 'H' ? cortaH : cortaV;
    const paso = f.sentido === 'H' ? 1 : C;
    const hayAntes = f.sentido === 'H' ? f.columna > 0 : f.fila > 0;
    const hayDespues = f.sentido === 'H' ? f.columna + cs.length < C : f.fila + cs.length < R;
    for (let i = 1; i < cs.length; i++) seguir(arr, cs[i]);
    if (modo === 'negros') {
      if (hayAntes) negro(cs[0] - paso);
      if (hayDespues) negro(cs[cs.length - 1] + paso);
    } else {
      if (hayAntes) cortar(arr, cs[0]);
      if (hayDespues) cortar(arr, cs[cs.length - 1] + paso);
    }
  }
  return error ? { error: `Las palabras fijadas no encajan: ${error}` } : { letra, cortaH, cortaV };
}

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Un intento de relleno. Devuelve null si agota maxNodos o no hay solución con ese límite
// de cortes; si no, { filas, columnas, modo, celdas, barraIzq, barraSup, cortes, nodos }.
export function generar(dic, opciones) {
  const { filas: R, columnas: C, modo = 'negros', maxCortes, semilla = 1, maxNodos = 400000 } = opciones;
  const negrosContiguos = opciones.negrosContiguos ?? false;
  const variedad = opciones.variedad ?? 0.6; // 0 = siempre la letra más prometedora
  const penalBarra = 0.03;
  const { hijos, fin, acum, mascara } = dic;
  const azar = mulberry32(semilla);

  const celdas = new Int8Array(R * C).fill(-1);
  const barraIzq = new Uint8Array(R * C);
  const barraSup = new Uint8Array(R * C);
  const vNodo = new Int32Array(C);
  const vLen = new Int32Array(C);
  // debe[c] = 1: la casilla de encima es una palabra horizontal de una sola letra, así que
  // su vertical tiene que continuar (ninguna casilla puede quedar sin pertenecer a una palabra).
  const debe = new Uint8Array(C);
  const usadas = new Set(); // nodos terminales de las palabras ya colocadas
  const maxDos = opciones.maxDos ?? Infinity; // cupo de palabras de dos letras
  // Cupo de letras sueltas: tramos de una sola letra entre dos cortes, que no forman palabra
  // en ese sentido.
  const maxSueltas = opciones.maxSueltas ?? Infinity;
  let hNodo = 0, hLen = 0, cortes = 0, nodos = 0, agotado = false, dos = 0, sueltas = 0;

  // Palabras fijadas de antemano: restricciones por casilla y reserva de la palabra, para que
  // no se use en otro sitio. inicioFija: (casilla inicial * 2 + sentido) -> nodo de la palabra.
  const fijas = opciones.fijas ?? [];
  const prep = prepararFijas(R, C, modo, fijas);
  if (prep.error) throw new Error(prep.error);
  const fLetra = prep.letra, fH = prep.cortaH, fV = prep.cortaV;
  const inicioFija = new Map();
  for (const f of fijas) {
    let nodo = 0;
    for (const ch of f.palabra) nodo = nodo < 0 ? -1 : hijos[nodo * N + codigo(ch)] || -1;
    if (nodo <= 0 || !fin[nodo]) throw new Error(`«${f.palabra}» no está en el diccionario`);
    inicioFija.set((f.fila * C + f.columna) * 2 + (f.sentido === 'V' ? 1 : 0), nodo);
    usadas.add(nodo);
  }

  // Cierra la palabra horizontal en curso, que termina en la columna cFin de la fila r.
  // Devuelve 0 si no puede cerrarse y, si no, un código que deshacerH sabe revertir:
  // 1 nada que anotar; 3 palabra registrada; 4 palabra de dos letras; 5 letra suelta;
  // 6 letra suelta cuya vertical debe continuar.
  function cerrarH(r, cFin) {
    if (hLen === 0) return 1;
    if (hLen === 1) { // letra suelta en horizontal
      if (sueltas >= maxSueltas) return 0;
      if (vLen[cFin] >= 2) { sueltas++; return 5; }
      if (r === R - 1) return 0;
      sueltas++;
      debe[cFin] = 1;
      return 6;
    }
    if (!fin[hNodo]) return 0;
    if (inicioFija.get((r * C + cFin - hLen + 1) * 2) === hNodo) return 1; // palabra fijada, ya reservada
    if (usadas.has(hNodo)) return 0;
    if (hLen === 2) {
      if (dos >= maxDos) return 0;
      dos++;
      usadas.add(hNodo);
      return 4;
    }
    usadas.add(hNodo);
    return 3;
  }
  function deshacerH(codigoCierre, cFin, nodo) {
    if (codigoCierre === 5) sueltas--;
    else if (codigoCierre === 6) { sueltas--; debe[cFin] = 0; }
    else if (codigoCierre === 3) usadas.delete(nodo);
    else if (codigoCierre === 4) { usadas.delete(nodo); dos--; }
  }
  // Registra una palabra vertical terminada (o una letra suelta si len es 1); devuelve false
  // si está repetida o si rebasa el cupo de palabras de dos letras o de letras sueltas.
  function cerrarV(nodo, len, idxInicio) {
    if (len === 1) {
      if (sueltas >= maxSueltas) return false;
      sueltas++;
      return true;
    }
    if (inicioFija.get(idxInicio * 2 + 1) === nodo) return true; // palabra fijada, ya reservada
    if (usadas.has(nodo)) return false;
    if (len === 2) {
      if (dos >= maxDos) return false;
      dos++;
    }
    usadas.add(nodo);
    return true;
  }
  function deshacerV(nodo, len, idxInicio) {
    if (len === 1) { sueltas--; return; }
    if (inicioFija.get(idxInicio * 2 + 1) === nodo) return;
    usadas.delete(nodo);
    if (len === 2) dos--;
  }

  function ir(idx) {
    if (idx === R * C) return true;
    if (++nodos > maxNodos) { agotado = true; return false; }
    const r = (idx / C) | 0, c = idx - r * C;
    const restoH = C - 1 - c, restoV = R - 1 - r;
    const libres = maxCortes - cortes;

    const h0 = hNodo, hl0 = hLen, v0 = vNodo[c], vl0 = vLen[c], debe0 = debe[c];
    // ¿Puede terminar aquí la vertical en curso de esta columna?
    const vIni = idx - vl0 * C; // casilla donde empieza la vertical en curso
    const vCierra = vl0 === 0 || (vl0 === 1 ? !debe0 : fin[v0] === 1 && (!usadas.has(v0) || inicioFija.get(vIni * 2 + 1) === v0));
    const fl = fLetra[idx]; // letra o casilla negra obligada por una palabra fijada

    // --- Candidatos: letra × (seguir o cortar en horizontal) × (seguir o cortar en vertical) ---
    const cand = [];
    const enBarras = modo === 'barras';
    for (let hb = 0; hb <= 1 && fl !== NEGRO; hb++) {
      if (hb ? fH[idx] === 0 : fH[idx] === 1) continue;
      if (hb && !(enBarras && c > 0 && hl0 >= 1 && libres >= 1)) continue;
      const baseH = hb ? 0 : h0;
      const hl = hb ? 1 : hl0 + 1;
      for (let vb = 0; vb <= 1; vb++) {
        if (vb ? fV[idx] === 0 : fV[idx] === 1) continue;
        if (vb && !(enBarras && r > 0 && vl0 >= 1 && vCierra && libres >= 1 + hb)) continue;
        if (!vb && vl0 === 0 && r > 0 && celdas[idx - C] !== NEGRO) continue; // no ocurre; defensa
        const baseV = vb ? 0 : v0;
        const vl = vb ? 1 : vl0 + 1;
        const quedan = libres - hb - vb > 0;
        const okH = (1 << restoH) | (quedan ? (1 << restoH) - 1 : 0);
        const okV = (1 << restoV) | (quedan ? (1 << restoV) - 1 : 0);
        const penal = (hb ? penalBarra : 1) * (vb ? penalBarra : 1);
        // Casillas obligadas justo a la derecha y justo debajo: se mira un paso por delante.
        const sigH = restoH > 0 ? fLetra[idx + 1] : -1;
        const sigV = restoV > 0 ? fLetra[idx + C] : -1;
        for (let L = 0; L < N; L++) {
          if (fl >= 0 && L !== fl) continue;
          const hn = hijos[baseH * N + L];
          if (!hn) continue;
          const vn = hijos[baseV * N + L];
          if (!vn) continue;
          // La palabra debe poder acabar justo en el borde o antes de un corte posible.
          // Una letra suelta (longitud 1) se admite si luego puede cortarse o es el borde.
          if (!(mascara[hn] & okH) && !(hl === 1 && (quedan || restoH === 0))) continue;
          if (!(mascara[vn] & okV) && !(vl === 1 && (quedan || restoV === 0))) continue;
          if (sigH === NEGRO ? !(fin[hn] || hl === 1)
            : sigH >= 0 && !hijos[hn * N + sigH] && !(enBarras && fH[idx + 1] !== 0 && (fin[hn] || hl === 1))) continue;
          if (sigV === NEGRO ? !(fin[vn] || vl === 1)
            : sigV >= 0 && !hijos[vn * N + sigV] && !(enBarras && fV[idx + C] !== 0 && (fin[vn] || vl === 1))) continue;
          const w = acum[hn] * acum[vn] * penal * (1 + variedad * (azar() * 2 - 1));
          cand.push({ L, hb, vb, hn, vn, hl, vl, w });
        }
      }
    }
    cand.sort((a, b) => b.w - a.w);

    for (const o of cand) {
      let cierreH = 1, vUsada = false;
      if (o.hb) {
        cierreH = cerrarH(r, c - 1);
        if (!cierreH) continue;
      }
      if (o.vb && vl0 >= 1) {
        if (!cerrarV(v0, vl0, vIni)) { deshacerH(cierreH, c - 1, h0); continue; }
        vUsada = true;
      }
      hNodo = o.hn; hLen = o.hl;
      vNodo[c] = o.vn; vLen[c] = o.vl; debe[c] = 0;
      celdas[idx] = o.L; barraIzq[idx] = o.hb; barraSup[idx] = o.vb;
      cortes += o.hb + o.vb;

      let ok = true, vFinal = false, cierreFila = 1;
      if (r === R - 1) { // última fila: la vertical termina aquí
        if ((o.vl >= 2 && !fin[o.vn]) || !cerrarV(o.vn, o.vl, idx - (o.vl - 1) * C)) ok = false;
        else vFinal = true;
      }
      if (ok && c === C - 1) { // fin de fila: la horizontal termina aquí
        cierreFila = cerrarH(r, c);
        if (!cierreFila) ok = false;
        else { hNodo = 0; hLen = 0; }
      }
      if (ok && ir(idx + 1)) return true;

      // deshacer
      if (c === C - 1 && cierreFila) deshacerH(cierreFila, c, o.hn);
      if (vFinal) deshacerV(o.vn, o.vl, idx - (o.vl - 1) * C);
      cortes -= o.hb + o.vb;
      celdas[idx] = -1; barraIzq[idx] = 0; barraSup[idx] = 0;
      hNodo = h0; hLen = hl0; vNodo[c] = v0; vLen[c] = vl0; debe[c] = debe0;
      if (vUsada) deshacerV(v0, vl0, vIni);
      if (o.hb) deshacerH(cierreH, c - 1, h0);
      if (agotado) return false;
    }

    // --- Casilla negra: último recurso ---
    const negroObligado = fl === NEGRO;
    if (modo === 'negros' && (negroObligado || (fl < 0 && libres >= 1)) && vCierra) {
      const pegada = !negroObligado && !negrosContiguos && ((c > 0 && celdas[idx - 1] === NEGRO) || (r > 0 && celdas[idx - C] === NEGRO));
      if (!pegada) {
        const cierreH = c > 0 ? cerrarH(r, c - 1) : 1;
        if (cierreH) {
          let vUsada = false, ok = true;
          if (vl0 >= 1) {
            if (cerrarV(v0, vl0, vIni)) vUsada = true; else ok = false;
          }
          if (ok) {
            hNodo = 0; hLen = 0; vNodo[c] = 0; vLen[c] = 0; debe[c] = 0;
            celdas[idx] = NEGRO; cortes++;
            if (ir(idx + 1)) return true;
            cortes--; celdas[idx] = -1;
            hNodo = h0; hLen = hl0; vNodo[c] = v0; vLen[c] = vl0; debe[c] = debe0;
          }
          if (vUsada) deshacerV(v0, vl0, vIni);
          deshacerH(cierreH, c - 1, h0);
        }
      }
    }
    return false;
  }

  if (!ir(0)) return null;
  return { filas: R, columnas: C, modo, celdas, barraIzq, barraSup, cortes, nodos, dos, sueltas };
}

// Búsqueda con tiempo fijo. Primero consigue una cuadrícula con un límite de cortes holgado
// (subiéndolo si hace falta) y después lo va apretando de uno en uno, con semillas nuevas,
// hasta que se acaba el tiempo o deja de encontrar solución. Devuelve la mejor encontrada.
// En modo 'barras' no se aprieta salvo que se pida (opciones.apretar): las revistas usan
// muchas barras y lo que importa ahí es la calidad de las palabras.
export function generarMejor(dic, opciones) {
  const { filas: R, columnas: C, modo = 'negros' } = opciones;
  const casillas = R * C;
  const tiempoMs = opciones.tiempoMs ?? 15000;
  const intentos = opciones.intentos ?? 4;
  let maxNodos = opciones.maxNodos ?? casillas * 5000;
  const apretar = opciones.apretar ?? modo === 'negros';
  const fin = Date.now() + tiempoMs;
  let semilla = opciones.semilla ?? 1;
  let nodos = 0, pruebas = 0;
  // Cupos de palabras de dos letras y de letras sueltas. Sin apretar (barras) se relajan un
  // poco tras cada intento fallido: en tamaños grandes los cupos estrictos no tienen solución.
  let holgura = 1;
  const cupo = (v) => (v === undefined || v === Infinity ? v : Math.round(v * holgura));
  const probar = (maxCortes) => {
    const g = generar(dic, {
      ...opciones, maxNodos, maxCortes, semilla: semilla++,
      maxDos: cupo(opciones.maxDos), maxSueltas: cupo(opciones.maxSueltas),
    });
    nodos += g ? g.nodos : maxNodos;
    pruebas++;
    return g;
  };

  // Fase 1: una primera solución.
  let mejor = null;
  let limite = opciones.cortesDesde ?? Math.round(casillas * (modo === 'negros' ? 0.18 : 0.42));
  const tope = Math.round(casillas * (modo === 'negros' ? 0.3 : 0.8));
  const paso = Math.max(1, Math.round(casillas * 0.03));
  const limiteInicial = limite;
  while (!mejor && Date.now() < fin) {
    for (let i = 0; i < intentos && !mejor && Date.now() < fin; i++) {
      mejor = probar(limite);
      if (!mejor && !apretar) holgura += 0.25;
    }
    if (mejor) break;
    limite += paso;
    if (limite > tope) { limite = limiteInicial; maxNodos *= 2; } // otra vuelta con intentos más largos
  }
  if (!mejor) return null;

  // Fase 2: apretar.
  // Fase 2: apretar hasta agotar el tiempo. Muchos intentos cortos con semillas distintas
  // rinden más que pocos intentos largos.
  while (apretar && mejor.cortes > 0 && Date.now() < fin) {
    const g = probar(mejor.cortes - 1);
    if (g) mejor = g;
  }
  // Sin apretar (barras): se generan variantes con el mismo límite y se conserva la más
  // limpia, es decir, la que tiene menos letras sueltas y menos palabras de dos letras.
  const nota = (g) => g.sueltas * 3 + g.dos * 2 + g.cortes * 0.25;
  const variantes = opciones.variantes ?? 40;
  for (let i = 0; !apretar && i < variantes && Date.now() < fin; i++) {
    const g = probar(limite);
    if (g && nota(g) < nota(mejor)) mejor = g;
  }
  return { ...mejor, nodosTotales: nodos, pruebas };
}

// Lista las palabras de la cuadrícula: { palabra, fila, columna, sentido: 'H' | 'V' }.
export function palabrasDe(g) {
  const { filas: R, columnas: C, celdas, barraIzq, barraSup } = g;
  const res = [];
  const emitir = (letras, fila, columna, sentido) => {
    if (letras.length >= 2) res.push({ palabra: letras.map((x) => ALFABETO[x]).join(''), fila, columna, sentido });
  };
  for (let r = 0; r < R; r++) {
    let run = [], ini = 0;
    for (let c = 0; c <= C; c++) {
      const x = c < C ? celdas[r * C + c] : NEGRO;
      if (c < C && x !== NEGRO && barraIzq[r * C + c]) { emitir(run, r, ini, 'H'); run = []; }
      if (x === NEGRO) { emitir(run, r, ini, 'H'); run = []; }
      else { if (!run.length) ini = c; run.push(x); }
    }
  }
  for (let c = 0; c < C; c++) {
    let run = [], ini = 0;
    for (let r = 0; r <= R; r++) {
      const x = r < R ? celdas[r * C + c] : NEGRO;
      if (r < R && x !== NEGRO && barraSup[r * C + c]) { emitir(run, ini, c, 'V'); run = []; }
      if (x === NEGRO) { emitir(run, ini, c, 'V'); run = []; }
      else { if (!run.length) ini = r; run.push(x); }
    }
  }
  return res;
}

// Dibujo en texto: ■ casilla negra, | barra a la izquierda, ¯ barra encima.
export function dibujar(g) {
  const { filas: R, columnas: C, celdas, barraIzq, barraSup } = g;
  const lineas = [];
  for (let r = 0; r < R; r++) {
    if (g.modo === 'barras') {
      let sup = '';
      for (let c = 0; c < C; c++) sup += ' ' + (barraSup[r * C + c] ? '¯' : ' ');
      if (sup.trim()) lineas.push(sup);
    }
    let l = '';
    for (let c = 0; c < C; c++) {
      const x = celdas[r * C + c];
      l += (barraIzq[r * C + c] ? '|' : ' ') + (x === NEGRO ? '■' : ALFABETO[x]);
    }
    lineas.push(l);
  }
  return lineas.join('\n');
}
