// Pantalla de resolver un sudoku: cuadrícula y teclado (1-9, notas, borrar y candidatos o Σ).
//
// - Al tocar una casilla se resaltan su fila, su columna, su caja y los números iguales.
// - En modo notas, los números se apuntan pequeños como candidatos; al escribir un número de
//   verdad, se quita de las notas de sus vecinas.
// - «Candidatos» rellena las notas con los números posibles y las mantiene al día al poner y quitar.
// - Los números repetidos en una fila, columna o caja se marcan en rojo (sin mirar la solución);
//   «Comprobar» sí compara con la solución.
// - Sumsudokus (con `jaulas`): las jaulas se dibujan con una banda de color por dentro y su suma en la
//   esquina; dentro de una jaula tampoco se repiten números, y una jaula llena que no suma lo
//   que debe se marca en rojo. Los candidatos tienen en cuenta las combinaciones de cada jaula.
//   Al deslizar el dedo (por una o varias casillas), el teclado deja paso a las combinaciones de
//   las jaulas tocadas, enteras, o de solo lo tocado; en general, de la suma de un grupo
//   (si se conoce: jaulas enteras, o lo que les falta o sobra a filas, columnas o cajas por la
//   regla del 45). Las que se tachan se guardan y quitan de las notas los números que ya no caben.
import { guardarSudoku } from './almacen';
import { exportarDocumento } from './exportar';
import { crearReloj } from './reloj';
import { nombreNivel } from './sudoku-inicio';
import { UNIDADES, UNIDADES_DE } from './sudoku.mjs';
import { COMBOS, REGIONES } from './sumas.mjs';
import type { Sudoku } from './tipos';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

const FILA = (i: number) => Math.floor(i / 9), COL = (i: number) => i % 9;
const CAJA = (i: number) => Math.floor(FILA(i) / 3) * 3 + Math.floor(COL(i) / 3);
const vePorSudoku = (a: number, b: number) => FILA(a) === FILA(b) || COL(a) === COL(b) || CAJA(a) === CAJA(b);
const bit = (d: number) => 1 << d;

export function mostrarSudoku(app: HTMLElement, s: Sudoku, nav: { volver: () => void }) {
  const dada = s.pistas.map((x) => x > 0);
  // Sumsudoku: jaula de cada casilla (-1 si no tiene) y sus casillas.
  const jaulas = (s.jaulas ?? []).map(([suma, ...casillas]) => ({ suma, casillas }));
  const jaulaDe = new Array(81).fill(-1);
  jaulas.forEach((j, k) => j.casillas.forEach((i) => (jaulaDe[i] = k)));
  // Casillas que no pueden repetir número: misma fila, columna, caja o jaula.
  const ve = (a: number, b: number) => vePorSudoku(a, b) || (jaulaDe[a] >= 0 && jaulaDe[a] === jaulaDe[b]);
  const nombre = jaulas.length ? 'Sumsudoku' : 'Sudoku';
  // Bloques de suma conocida: las jaulas y los números dados que no están en ninguna.
  const bloques = jaulas.map((j) => ({ suma: j.suma, casillas: j.casillas }));
  if (jaulas.length) s.pistas.forEach((d, i) => { if (d && jaulaDe[i] < 0) bloques.push({ suma: d, casillas: [i] }); });
  const bloqueDe = new Array(81).fill(-1);
  bloques.forEach((b, k) => b.casillas.forEach((i) => (bloqueDe[i] = k)));
  // Selección de varias casillas (al deslizar el dedo), solo en los sumsudokus.
  // `tocadas` son las casillas por las que pasó el dedo; `seleccion`, el grupo efectivo: las
  // jaulas enteras que tocan (o solo las tocadas, si se pide).
  const tocadas = new Set<number>();
  const seleccion = new Set<number>();
  let soloTocado = false;
  function actualizarSeleccion() {
    seleccion.clear();
    for (const i of tocadas) {
      if (soloTocado || jaulaDe[i] < 0) seleccion.add(i);
      else for (const j of jaulas[jaulaDe[i]].casillas) seleccion.add(j);
    }
  }
  /** Si «solo lo tocado» daría un grupo distinto de las jaulas enteras. */
  const hayParcial = () => [...tocadas].some((i) => jaulaDe[i] >= 0 && jaulas[jaulaDe[i]].casillas.some((j) => !tocadas.has(j)));
  let activa = s.entradas.findIndex((x) => !x);
  if (activa < 0) activa = 0;
  let modoNotas = false;
  const mal = new Set<number>();
  // Deshacer: cada paso guarda número y notas de las casillas tocadas, y dónde estaba el cursor.
  const historial: { antes: [number, number, number][]; activa: number; tachadas?: string }[] = [];
  const MAX_HISTORIAL = 500;

  // --- Estructura ---
  app.replaceChildren();
  const vista = el('main', 'resolver sudoku');
  const cabecera = el('header', 'cabecera');
  const atras = el('button', 'icono', '‹');
  atras.setAttribute('aria-label', 'Volver');
  atras.onclick = () => { limpiar(); nav.volver(); };
  const titulo = el('span', 'titulo', s.titulo?.trim() || `${nombre} ${nombreNivel(s.nivel).toLowerCase()}`);
  const btnDeshacer = el('button', 'icono', '↶');
  btnDeshacer.setAttribute('aria-label', 'Deshacer');
  btnDeshacer.disabled = true;
  const btnMenu = el('button', 'icono', '⋯');
  btnMenu.setAttribute('aria-label', 'Opciones');
  const reloj = crearReloj(s, 'sudoku', {
    guardar: () => guardarSudoku(s),
    alAgotarse: () => avisar('Se acabó el tiempo. Puedes seguir: lo que completes sigue sumando.', 5000),
  });
  cabecera.append(atras, titulo, reloj.elemento, btnDeshacer, btnMenu);

  const zona = el('div', 'zona');
  const tablero = el('div', 'sk-tablero');
  const casillas: HTMLElement[] = [];
  // Dónde va el número o las notas: la propia casilla, o en los sumsudokus un hueco aparte para
  // que no se lleve por delante el dibujo de la jaula.
  const contenidos: HTMLElement[] = [];
  const etiquetas: HTMLElement[] = [];
  if (jaulas.length) tablero.classList.add('sumas');
  for (let i = 0; i < 81; i++) {
    const c = el('div', 'sk-c');
    if (dada[i]) c.classList.add('dada');
    if (COL(i) % 3 === 2 && COL(i) < 8) c.classList.add('borde-d');
    if (FILA(i) % 3 === 2 && FILA(i) < 8) c.classList.add('borde-b');
    c.dataset.i = String(i);
    const k = jaulaDe[i];
    if (k >= 0) {
      // Banda de color en los lados que dan fuera de la jaula.
      const marco = el('span', 'sk-jaula');
      const otra = (j: number, dentro: boolean) => !dentro || jaulaDe[j] !== k;
      if (otra(i - 9, FILA(i) > 0)) marco.classList.add('t');
      if (otra(i + 9, FILA(i) < 8)) marco.classList.add('b');
      if (otra(i - 1, COL(i) > 0)) marco.classList.add('l');
      if (otra(i + 1, COL(i) < 8)) marco.classList.add('r');
      c.append(marco);
      // Esquinas interiores: los dos vecinos de ese lado están en la jaula y el de la diagonal no;
      // sin esta pieza la banda quedaría cortada en el codo.
      const misma = (j: number) => jaulaDe[j] === k;
      const f = FILA(i), co = COL(i);
      for (const [esq, df, dc] of [['tl', -1, -1], ['tr', -1, 1], ['bl', 1, -1], ['br', 1, 1]] as const) {
        const ff = f + df, cc = co + dc;
        if (ff < 0 || ff > 8 || cc < 0 || cc > 8) continue;
        if (misma(ff * 9 + co) && misma(f * 9 + cc) && !misma(ff * 9 + cc)) c.append(el('span', 'sk-esq ' + esq));
      }
      if (jaulas[k].casillas[0] === i) {
        const e = el('span', 'sk-suma', String(jaulas[k].suma));
        etiquetas[k] = e;
        c.append(e);
      }
      const v = el('span', 'sk-v');
      c.append(v);
      contenidos.push(v);
    } else if (jaulas.length) {
      const v = el('span', 'sk-v');
      c.append(v);
      contenidos.push(v);
    } else contenidos.push(c);
    casillas.push(c);
    tablero.append(c);
  }
  zona.append(tablero);

  // Teclado en dos filas de seis: 1-5 y Notas; 6-9, Borrar y, en el sumsudoku, Σ (combinaciones
  // de la jaula de la casilla activa) o, en el sudoku, Candidatos. En el sumsudoku, Candidatos
  // va en la cabecera.
  const especial = (clase: string, mini: string, icono: string, etiqueta: string) => {
    const b = el('button', `sk-tecla sk-especial ${clase}`);
    if (mini) b.append(el('span', 'sk-mini', mini));
    b.append(el('span', 'sk-icono', icono));
    b.setAttribute('aria-label', etiqueta);
    b.title = etiqueta;
    return b;
  };
  const btnNotas = especial('notas', '1 2 3', '✎', 'Notas');
  btnNotas.setAttribute('aria-pressed', 'false');
  btnNotas.onclick = () => { modoNotas = !modoNotas; pintar(); };
  const btnBorrar = especial('', '', '✕', 'Borrar');
  btnBorrar.onclick = () => borrar();
  const textoAuto = 'Candidatos: apunta en cada casilla vacía los números posibles y los mantiene al día';
  const btnAuto = jaulas.length ? el('button', 'icono sk-auto') : especial('', '1 2 3', '✦', textoAuto);
  if (jaulas.length) {
    btnAuto.append(el('span', 'sk-mini', '1 2 3'), el('span', 'sk-icono', '✦'));
    btnAuto.setAttribute('aria-label', textoAuto);
    btnAuto.title = textoAuto;
    cabecera.insertBefore(btnAuto, btnDeshacer);
  }
  btnAuto.onclick = () => alternarAuto();
  const btnSuma = especial('', '', 'Σ', 'Combinaciones de la jaula de esta casilla');
  btnSuma.onclick = () => verJaulaActiva();

  const teclado = el('div', 'sk-teclado');
  const teclas: HTMLButtonElement[] = [];
  for (let d = 1; d <= 9; d++) {
    const t = el('button', 'sk-tecla');
    t.dataset.d = String(d);
    t.append(el('span', 'sk-num', String(d)));
    teclas.push(t);
    teclado.append(t);
    if (d === 5) teclado.append(btnNotas);
  }
  teclado.append(btnBorrar, jaulas.length ? btnSuma : btnAuto);

  const aviso = el('div', 'aviso');
  aviso.setAttribute('role', 'status');
  const panel = el('div', 'sk-combos');
  panel.hidden = true;
  vista.append(cabecera, zona, teclado, panel, aviso);
  app.append(vista);

  // --- Pintado ---
  function repetidas(): Set<number> {
    const r = new Set<number>();
    for (const u of UNIDADES) {
      const vistos = new Map<number, number[]>();
      for (const i of u) if (s.entradas[i]) vistos.set(s.entradas[i], [...(vistos.get(s.entradas[i]) ?? []), i]);
      for (const is of vistos.values()) if (is.length > 1) is.forEach((i) => r.add(i));
    }
    for (const j of jaulas) {
      const vistos = new Map<number, number[]>();
      for (const i of j.casillas) if (s.entradas[i]) vistos.set(s.entradas[i], [...(vistos.get(s.entradas[i]) ?? []), i]);
      for (const is of vistos.values()) if (is.length > 1) is.forEach((i) => r.add(i));
    }
    return r;
  }
  function pintar() {
    const valor = s.entradas[activa];
    const rep = repetidas();
    jaulas.forEach((j, k) => {
      // Llena y sin sumar lo que debe: la suma en rojo.
      const llena = j.casillas.every((i) => s.entradas[i]);
      etiquetas[k].classList.toggle('mal', llena && j.casillas.reduce((a, i) => a + s.entradas[i], 0) !== j.suma);
    });
    for (let i = 0; i < 81; i++) {
      const c = casillas[i], hueco = contenidos[i];
      const v = s.entradas[i];
      const multiple = seleccion.size > 1;
      c.classList.toggle('activa', i === activa && !multiple);
      c.classList.toggle('sel', multiple && seleccion.has(i));
      c.classList.toggle('zona-activa', !multiple && i !== activa && ve(i, activa));
      c.classList.toggle('igual', i !== activa && !!valor && v === valor);
      c.classList.toggle('repetida', rep.has(i));
      c.classList.toggle('mal', mal.has(i));
      if (v) {
        if (c.dataset.v !== String(v)) { hueco.replaceChildren(String(v)); c.dataset.v = String(v); }
      } else {
        const notas = s.notas[i];
        const clave = `n${notas}`;
        if (c.dataset.v !== clave) {
          c.dataset.v = clave;
          hueco.replaceChildren();
          if (notas) {
            const g = el('div', 'sk-notas');
            for (let d = 1; d <= 9; d++) g.append(el('span', '', notas & bit(d) ? String(d) : ''));
            hueco.append(g);
          }
        }
      }
    }
    // Los números ya puestos nueve veces se atenúan.
    const puestos = new Array(10).fill(0);
    s.entradas.forEach((x) => { if (x) puestos[x]++; });
    teclas.forEach((t, k) => t.classList.toggle('completo', puestos[k + 1] >= 9));
    btnNotas.setAttribute('aria-pressed', String(modoNotas));
    btnAuto.setAttribute('aria-pressed', String(!!s.notasAuto));
    teclado.classList.toggle('notas', modoNotas);
    if (!panel.hidden) pintarPanel();
  }

  function avisar(texto: string, ms = 2500) {
    aviso.textContent = texto;
    aviso.classList.add('visible');
    window.setTimeout(() => aviso.classList.remove('visible'), ms);
  }

  // --- Edición ---
  function anotar(indices: number[], conTachadas = false) {
    historial.push({
      antes: indices.map((i) => [i, s.entradas[i], s.notas[i]]), activa,
      ...(conTachadas ? { tachadas: JSON.stringify(s.tachadas ?? {}) } : {}),
    });
    if (historial.length > MAX_HISTORIAL) historial.shift();
    btnDeshacer.disabled = false;
  }
  function deshacer() {
    const paso = historial.pop();
    btnDeshacer.disabled = !historial.length;
    if (!paso) return;
    for (const [i, v, n] of paso.antes) { s.entradas[i] = v; s.notas[i] = n; mal.delete(i); }
    if (paso.tachadas !== undefined) s.tachadas = JSON.parse(paso.tachadas);
    activa = paso.activa;
    comprobarFin();
    guardarSudoku(s);
    pintar();
  }
  function comprobarFin() {
    const completo = s.entradas.every((x, i) => x === s.solucion[i]);
    if (completo && !s.terminado) {
      s.terminado = true;
      reloj.sincronizar();
      avisar(`¡${nombre} completado en ${reloj.texto()}!`, 5000);
    }
    if (!completo) s.terminado = false;
  }
  // Contrarreloj: cada fila, columna o caja que la casilla deja completa y bien da tiempo.
  function premiarUnidades(i: number) {
    let ganado = 0;
    for (const u of UNIDADES_DE[i]) {
      if (UNIDADES[u].every((j: number) => s.entradas[j] === s.solucion[j])) ganado += reloj.premiar(u, 9);
    }
    if (ganado && !s.terminado) avisar(`+${ganado} s`, 1200);
  }
  function poner(d: number, revelada = false) {
    if (dada[activa]) return;
    if (modoNotas && !revelada) {
      if (s.entradas[activa]) return;
      anotar([activa]);
      s.notas[activa] ^= bit(d);
    } else {
      if (s.entradas[activa] === d && !revelada) { borrar(); return; } // tocar el mismo número lo quita
      // Al poner un número se quita de las notas de las vecinas.
      const vecinas = [];
      for (let j = 0; j < 81; j++) if (j !== activa && ve(j, activa) && s.notas[j] & bit(d)) vecinas.push(j);
      anotar([activa, ...vecinas]);
      s.entradas[activa] = d;
      s.notas[activa] = 0;
      for (const j of vecinas) s.notas[j] &= ~bit(d);
      mal.delete(activa);
      if (!revelada) premiarUnidades(activa);
      comprobarFin();
    }
    guardarSudoku(s);
    pintar();
  }
  function borrar() {
    if (dada[activa] || (!s.entradas[activa] && !s.notas[activa])) return;
    const d = s.entradas[activa];
    if (d && s.notasAuto) {
      // Con candidatos automáticos, quitar un número lo devuelve a las notas de las vecinas
      // donde vuelva a ser posible, y la casilla recupera sus candidatos.
      const vecinas = [];
      for (let j = 0; j < 81; j++) if (j !== activa && ve(j, activa) && !s.entradas[j]) vecinas.push(j);
      anotar([activa, ...vecinas]);
      s.entradas[activa] = 0;
      s.notas[activa] = candidatos(activa);
      for (const j of vecinas) if (candidatos(j) & bit(d)) s.notas[j] |= bit(d);
    } else {
      anotar([activa]);
      if (d) s.entradas[activa] = 0; else s.notas[activa] = 0;
    }
    mal.delete(activa);
    s.terminado = false;
    guardarSudoku(s);
    pintar();
  }
  /** Números posibles en la casilla según lo que hay escrito en su fila, columna y caja; en los
   * sumsudokus, también en su jaula y que quepan en alguna combinación de la suma de la jaula. */
  function candidatos(i: number): number {
    let m = 0x3fe;
    for (let j = 0; j < 81; j++) if (j !== i && ve(i, j) && s.entradas[j]) m &= ~bit(s.entradas[j]);
    const k = jaulaDe[i];
    if (k >= 0) {
      const j = jaulas[k];
      let puestos = 0, suma = j.suma, libres = 0;
      for (const x of j.casillas) if (x !== i && s.entradas[x]) { puestos |= bit(s.entradas[x]); suma -= s.entradas[x]; } else libres++;
      let caben = 0;
      if (suma > 0) for (const c of (COMBOS[libres]?.[suma] ?? []) as number[]) if (!(c & puestos)) caben |= c;
      m &= caben;
    }
    // Lo que dejan las combinaciones sin tachar de los grupos donde está la casilla.
    for (const clave of Object.keys(s.tachadas ?? {})) {
      const grupo = clave.split(',').map(Number);
      if (grupo.includes(i)) m &= combinaciones(grupo)?.permitidos ?? 0x3fe;
    }
    return m;
  }

  // --- Combinaciones de un grupo de casillas (sumsudokus) ---
  /** Suma del grupo si se puede saber: bloques enteros, o lo que les falta (o sobra) a una
   * región de filas, columnas o una caja, que suma 45 por cada una. */
  function sumaDe(grupo: number[]): number | null {
    const en = new Set(grupo);
    const enteros = (cs: number[]) => cs.every((i) => bloqueDe[i] >= 0 && bloques[bloqueDe[i]].casillas.every((j) => cs.includes(j)));
    const sumaBloques = (ks: Iterable<number>) => [...new Set(ks)].reduce((a, k) => a + bloques[k].suma, 0);
    if (enteros(grupo)) return sumaBloques(grupo.map((i) => bloqueDe[i]));
    for (const region of REGIONES as number[][]) {
      const total = 45 * (region.length / 9);
      if (grupo.every((i) => region.includes(i))) {
        // Lo que le falta a la región: el resto son bloques enteros.
        const resto = region.filter((i) => !en.has(i));
        if (enteros(resto)) return total - sumaBloques(resto.map((i) => bloqueDe[i]));
      } else if (!grupo.some((i) => region.includes(i)) && region.every((i) => bloqueDe[i] >= 0)) {
        // Lo que le sobra: los bloques que tocan la región, menos ella, son el grupo.
        const tocados = new Set(region.map((i) => bloqueDe[i]));
        const fuera = [...tocados].flatMap((k) => bloques[k].casillas).filter((i) => !region.includes(i));
        if (fuera.length === grupo.length && fuera.every((i) => en.has(i))) return sumaBloques(tocados) - total;
      }
    }
    return null;
  }
  const claveDe = (grupo: number[]) => [...grupo].sort((a, b) => a - b).join(',');
  const digitosDe = (m: number) => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => m & bit(d));
  /**
   * Para un grupo: su suma; si sus casillas no pueden repetir número, las combinaciones que
   * caben con lo ya puesto (de todo el grupo) y los números que dejan las no tachadas para las
   * casillas vacías. null si la suma no se puede saber.
   */
  function combinaciones(grupo: number[]) {
    const suma = sumaDe(grupo);
    if (suma === null) return null;
    const distintas = grupo.length <= 9 && grupo.every((a) => grupo.every((b) => a === b || ve(a, b)));
    if (!distintas) return { suma, distintas, lista: [] as number[], permitidos: 0x3fe };
    let puestos = 0;
    for (const i of grupo) if (s.entradas[i]) puestos |= bit(s.entradas[i]);
    const lista = ((COMBOS[grupo.length]?.[suma] ?? []) as number[]).filter((c) => (c & puestos) === puestos);
    const tachadas = s.tachadas?.[claveDe(grupo)] ?? [];
    let permitidos = 0;
    for (const c of lista) if (!tachadas.includes(c)) permitidos |= c & ~puestos;
    return { suma, distintas, lista, permitidos };
  }
  function pintarPanel() {
    const grupo = [...seleccion];
    const info = combinaciones(grupo);
    panel.replaceChildren();
    const cab = el('div', 'sk-combos-cab');
    const cerrar = el('button', 'sk-modo', 'Teclado');
    cerrar.onclick = () => { tocadas.clear(); actualizarSeleccion(); mostrarPanel(false); pintar(); };
    cab.append(el('span', 'sk-combos-titulo', info ? `Suma ${info.suma} · ${grupo.length} casillas` : `${grupo.length} casillas`));
    if (hayParcial() && tocadas.size > 1) {
      const modo = el('button', 'sk-modo', soloTocado ? 'Jaulas enteras' : 'Solo lo tocado');
      modo.title = soloTocado ? 'Elegir las jaulas enteras que se han tocado' : 'Elegir solo las casillas por las que ha pasado el dedo (regla del 45)';
      modo.onclick = () => { soloTocado = !soloTocado; actualizarSeleccion(); pintar(); };
      cab.append(modo);
    }
    cab.append(cerrar);
    panel.append(cab);
    if (!info) {
      panel.append(el('p', 'sk-combos-ayuda', 'Su suma no se puede saber. Elige jaulas enteras, o lo que les falta o sobra a filas, columnas o cajas.'));
      return;
    }
    if (!info.distintas) {
      panel.append(el('p', 'sk-combos-ayuda', 'Estas casillas pueden repetir números (no comparten todas fila, columna, caja o jaula): no hay lista de combinaciones.'));
      return;
    }
    const tachadas = s.tachadas?.[claveDe(grupo)] ?? [];
    const lista = el('div', 'sk-combos-lista');
    for (const c of info.lista) {
      const b = el('button', 'sk-combo', digitosDe(c).join(' '));
      b.setAttribute('aria-pressed', String(tachadas.includes(c)));
      b.title = 'Tocar para tachar o recuperar';
      b.onclick = () => alternarCombo(grupo, c);
      lista.append(b);
    }
    panel.append(lista);
    panel.append(el('p', 'sk-combos-ayuda', info.lista.length
      ? `Toca una combinación para tacharla. Caben: ${digitosDe(info.permitidos).join(' ') || 'ninguno'}`
      : 'Con lo que hay puesto no cabe ninguna combinación: revisa los números.'));
  }
  function alternarCombo(grupo: number[], c: number) {
    const clave = claveDe(grupo);
    const antes = combinaciones(grupo)!.permitidos;
    const vacias = grupo.filter((i) => !s.entradas[i]);
    anotar(vacias, true);
    const t = new Set(s.tachadas?.[clave] ?? []);
    if (t.has(c)) t.delete(c); else t.add(c);
    const nuevas = { ...(s.tachadas ?? {}) };
    if (t.size) nuevas[clave] = [...t]; else delete nuevas[clave];
    s.tachadas = nuevas;
    const despues = combinaciones(grupo)!.permitidos;
    for (const i of vacias) {
      s.notas[i] &= despues;
      // Con candidatos automáticos, lo que vuelve a caber vuelve a las notas.
      if (s.notasAuto) s.notas[i] |= candidatos(i) & despues & ~antes;
    }
    guardarSudoku(s);
    pintar();
  }
  function mostrarPanel(ver: boolean) {
    // Al menos el alto del teclado; si hay sitio libre alrededor de la cuadrícula, crece hasta
    // ocuparlo (con muchas combinaciones), y si no, se desplaza.
    if (ver && panel.hidden) panel.style.minHeight = `${teclado.offsetHeight}px`;
    panel.hidden = !ver;
    teclado.hidden = ver;
  }
  /** Σ: las combinaciones de la jaula de la casilla activa. */
  function verJaulaActiva() {
    if (jaulaDe[activa] < 0) { avisar('Esta casilla no está en ninguna jaula'); return; }
    tocadas.clear();
    tocadas.add(activa);
    soloTocado = false;
    actualizarSeleccion();
    mostrarPanel(true);
    pintar();
  }
  function rellenarNotas() {
    const vacias = s.entradas.map((_, i) => i).filter((i) => !s.entradas[i]);
    anotar(vacias);
    for (const i of vacias) s.notas[i] = candidatos(i);
  }
  function alternarAuto() {
    s.notasAuto = !s.notasAuto;
    if (s.notasAuto) {
      rellenarNotas();
      avisar('Candidatos automáticos activados');
    } else {
      const con = s.notas.map((_, i) => i).filter((i) => s.notas[i]);
      anotar(con);
      for (const i of con) s.notas[i] = 0;
    }
    guardarSudoku(s);
    pintar();
  }
  function mover(df: number, dc: number) {
    const f = (FILA(activa) + df + 9) % 9, c = (COL(activa) + dc + 9) % 9;
    activa = f * 9 + c;
    pintar();
  }

  // --- Menú ---
  function hoja(clase = 'hoja') {
    const dlg = el('dialog', clase);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => dlg.remove());
    vista.append(dlg);
    return dlg;
  }
  btnMenu.onclick = () => {
    const dlg = hoja();
    const accion = (texto: string, fn: () => void) => {
      const b = el('button', 'opcion', texto);
      b.onclick = () => { dlg.close(); fn(); };
      dlg.append(b);
    };
    accion('Comprobar lo escrito', () => {
      mal.clear();
      s.entradas.forEach((x, i) => { if (x && !dada[i] && x !== s.solucion[i]) mal.add(i); });
      pintar();
      avisar(mal.size ? `${mal.size} ${mal.size === 1 ? 'número incorrecto' : 'números incorrectos'}` : 'Todo lo escrito es correcto');
    });
    accion('Revelar esta casilla', () => { if (!dada[activa]) poner(s.solucion[activa], true); });
    accion('Rellenar todas las notas', () => { rellenarNotas(); guardarSudoku(s); pintar(); });
    accion('Borrar todas las notas', () => {
      const con = s.notas.map((_, i) => i).filter((i) => s.notas[i]);
      anotar(con);
      for (const i of con) s.notas[i] = 0;
      guardarSudoku(s); pintar();
    });
    accion('Empezar de nuevo', () => {
      if (!confirm('¿Borrar todo lo escrito y las notas?')) return;
      s.entradas = s.pistas.slice(); s.notas = new Array(81).fill(0); s.terminado = false; delete s.tachadas;
      if (s.notasAuto) for (let i = 0; i < 81; i++) if (!s.entradas[i]) s.notas[i] = candidatos(i);
      historial.length = 0; btnDeshacer.disabled = true; mal.clear();
      reloj.reiniciar(); guardarSudoku(s); pintar();
    });
    if (!s.contrarreloj) accion(reloj.visible() ? 'Ocultar el tiempo' : 'Mostrar el tiempo', () => reloj.alternar());
    accion('Exportar a PDF', () => exportarDocumento({
      nombre: s.titulo?.trim() || `${nombre.toLowerCase()}-${s.nivel}`,
      crear: async (solucion) => (await import('./sudoku-pdf')).crearPdfSudoku(s, { solucion }).output('blob'),
    }, vista));
    accion('Cancelar', () => {});
    dlg.showModal();
  };

  // --- Entrada ---
  // Tocar una casilla la activa. En los sumsudokus, deslizar el dedo (aunque sea dentro de una
  // sola casilla) elige las jaulas que toca, enteras; «Solo lo tocado» deja solo esas casillas.
  let arrastrando = false, movido = false, x0 = 0, y0 = 0;
  tablero.addEventListener('pointerdown', (e) => {
    const c = (e.target as HTMLElement).closest('.sk-c') as HTMLElement | null;
    if (!c) return;
    activa = Number(c.dataset.i);
    tocadas.clear();
    soloTocado = false;
    actualizarSeleccion();
    if (jaulas.length) {
      arrastrando = true;
      movido = false;
      x0 = e.clientX; y0 = e.clientY;
      tocadas.add(activa);
      // En pantallas táctiles el puntero queda capturado por lo que se tocó primero; da igual,
      // porque la casilla bajo el dedo se busca por coordenadas, pero se suelta por si acaso.
      const t = e.target as Element;
      if (t.hasPointerCapture?.(e.pointerId)) t.releasePointerCapture(e.pointerId);
    }
    pintar();
  });
  tablero.addEventListener('pointermove', (e) => {
    if (!arrastrando) return;
    // Un toque también mueve algo el dedo: cuenta como deslizar a partir de unos píxeles.
    if (!movido && Math.hypot(e.clientX - x0, e.clientY - y0) < 10) return;
    const c = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest('.sk-c') as HTMLElement | null;
    const i = c && tablero.contains(c) ? Number(c.dataset.i) : -1;
    if (movido && (i < 0 || tocadas.has(i))) return;
    movido = true;
    if (i >= 0) tocadas.add(i);
    actualizarSeleccion();
    pintar();
  });
  const soltar = () => {
    if (!arrastrando) return;
    arrastrando = false;
    if (movido && seleccion.size > 1) mostrarPanel(true);
    else { tocadas.clear(); actualizarSeleccion(); mostrarPanel(false); }
    pintar();
  };
  tablero.addEventListener('pointercancel', soltar);
  window.addEventListener('pointerup', soltar);
  teclado.addEventListener('click', (e) => {
    // Solo las de los números: Notas, Borrar, Candidatos y Σ tienen su propio onclick.
    const t = (e.target as HTMLElement).closest('.sk-tecla[data-d]') as HTMLElement | null;
    if (t) poner(Number(t.dataset.d));
  });
  btnDeshacer.onclick = deshacer;
  function alTeclear(e: KeyboardEvent) {
    if (document.querySelector('dialog[open]')) return;
    const k = e.key;
    if (/^[1-9]$/.test(k)) { poner(Number(k)); e.preventDefault(); }
    else if (k === 'Backspace' || k === 'Delete' || k === '0') { borrar(); e.preventDefault(); }
    else if (k === 'ArrowLeft') { mover(0, -1); e.preventDefault(); }
    else if (k === 'ArrowRight') { mover(0, 1); e.preventDefault(); }
    else if (k === 'ArrowUp') { mover(-1, 0); e.preventDefault(); }
    else if (k === 'ArrowDown') { mover(1, 0); e.preventDefault(); }
    else if (k === 'n' || k === 'N') { modoNotas = !modoNotas; pintar(); e.preventDefault(); }
    else if ((e.ctrlKey || e.metaKey) && k === 'z') { deshacer(); e.preventDefault(); }
  }
  document.addEventListener('keydown', alTeclear);

  // El lado de la casilla se ajusta al hueco disponible.
  const medir = new ResizeObserver(() => {
    // 12 px de las separaciones y el borde de la cuadrícula.
    const lado = Math.floor((Math.min(zona.clientWidth - 12, zona.clientHeight - 8, 560) - 12) / 9);
    tablero.style.setProperty('--lado', `${Math.max(24, lado)}px`);
  });
  medir.observe(zona);

  function limpiar() {
    document.removeEventListener('keydown', alTeclear);
    window.removeEventListener('pointerup', soltar);
    medir.disconnect();
    reloj.detener();
  }

  pintar();
}
