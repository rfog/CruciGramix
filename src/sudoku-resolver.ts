// Pantalla de resolver un sudoku: cuadrícula, barra con el modo notas y teclado del 1 al 9.
//
// - Al tocar una casilla se resaltan su fila, su columna, su caja y los números iguales.
// - En modo notas, los números se apuntan pequeños como candidatos; al escribir un número de
//   verdad, se quita de las notas de sus vecinas.
// - «Candidatos» rellena las notas con los números posibles y las mantiene al día al poner y quitar.
// - Los números repetidos en una fila, columna o caja se marcan en rojo (sin mirar la solución);
//   «Comprobar» sí compara con la solución.
import { guardarSudoku } from './almacen';
import { exportarDocumento } from './exportar';
import { crearReloj } from './reloj';
import { nombreNivel } from './sudoku-inicio';
import { UNIDADES, UNIDADES_DE } from './sudoku.mjs';
import type { Sudoku } from './tipos';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

const FILA = (i: number) => Math.floor(i / 9), COL = (i: number) => i % 9;
const CAJA = (i: number) => Math.floor(FILA(i) / 3) * 3 + Math.floor(COL(i) / 3);
const ve = (a: number, b: number) => FILA(a) === FILA(b) || COL(a) === COL(b) || CAJA(a) === CAJA(b);
const bit = (d: number) => 1 << d;

export function mostrarSudoku(app: HTMLElement, s: Sudoku, nav: { volver: () => void }) {
  const dada = s.pistas.map((x) => x > 0);
  let activa = s.entradas.findIndex((x) => !x);
  if (activa < 0) activa = 0;
  let modoNotas = false;
  const mal = new Set<number>();
  // Deshacer: cada paso guarda número y notas de las casillas tocadas, y dónde estaba el cursor.
  const historial: { antes: [number, number, number][]; activa: number }[] = [];
  const MAX_HISTORIAL = 500;

  // --- Estructura ---
  app.replaceChildren();
  const vista = el('main', 'resolver sudoku');
  const cabecera = el('header', 'cabecera');
  const atras = el('button', 'icono', '‹');
  atras.setAttribute('aria-label', 'Volver');
  atras.onclick = () => { limpiar(); nav.volver(); };
  const titulo = el('span', 'titulo', s.titulo?.trim() || `Sudoku ${nombreNivel(s.nivel).toLowerCase()}`);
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
  for (let i = 0; i < 81; i++) {
    const c = el('div', 'sk-c');
    if (dada[i]) c.classList.add('dada');
    if (COL(i) % 3 === 2 && COL(i) < 8) c.classList.add('borde-d');
    if (FILA(i) % 3 === 2 && FILA(i) < 8) c.classList.add('borde-b');
    c.dataset.i = String(i);
    casillas.push(c);
    tablero.append(c);
  }
  zona.append(tablero);

  const barra = el('div', 'sk-barra');
  const btnNotas = el('button', 'sk-modo', 'Notas');
  btnNotas.setAttribute('aria-pressed', 'false');
  btnNotas.onclick = () => { modoNotas = !modoNotas; pintar(); };
  const btnAuto = el('button', 'sk-modo', 'Candidatos');
  btnAuto.title = 'Apunta en cada casilla vacía los números posibles y los mantiene al día';
  btnAuto.onclick = () => alternarAuto();
  const btnBorrar = el('button', 'sk-modo', 'Borrar');
  btnBorrar.onclick = () => borrar();
  barra.append(btnNotas, btnAuto, btnBorrar);

  const teclado = el('div', 'sk-teclado');
  const teclas: HTMLButtonElement[] = [];
  for (let d = 1; d <= 9; d++) {
    const t = el('button', 'sk-tecla');
    t.dataset.d = String(d);
    t.append(el('span', 'sk-num', String(d)), el('span', 'sk-quedan'));
    teclas.push(t);
    teclado.append(t);
  }

  const aviso = el('div', 'aviso');
  aviso.setAttribute('role', 'status');
  vista.append(cabecera, zona, barra, teclado, aviso);
  app.append(vista);

  // --- Pintado ---
  function repetidas(): Set<number> {
    const r = new Set<number>();
    for (const u of UNIDADES) {
      const vistos = new Map<number, number[]>();
      for (const i of u) if (s.entradas[i]) vistos.set(s.entradas[i], [...(vistos.get(s.entradas[i]) ?? []), i]);
      for (const is of vistos.values()) if (is.length > 1) is.forEach((i) => r.add(i));
    }
    return r;
  }
  function pintar() {
    const valor = s.entradas[activa];
    const rep = repetidas();
    for (let i = 0; i < 81; i++) {
      const c = casillas[i];
      const v = s.entradas[i];
      c.classList.toggle('activa', i === activa);
      c.classList.toggle('zona-activa', i !== activa && ve(i, activa));
      c.classList.toggle('igual', i !== activa && !!valor && v === valor);
      c.classList.toggle('repetida', rep.has(i));
      c.classList.toggle('mal', mal.has(i));
      if (v) {
        if (c.dataset.v !== String(v)) { c.replaceChildren(String(v)); c.dataset.v = String(v); }
      } else {
        const notas = s.notas[i];
        const clave = `n${notas}`;
        if (c.dataset.v !== clave) {
          c.dataset.v = clave;
          c.replaceChildren();
          if (notas) {
            const g = el('div', 'sk-notas');
            for (let d = 1; d <= 9; d++) g.append(el('span', '', notas & bit(d) ? String(d) : ''));
            c.append(g);
          }
        }
      }
    }
    // Cuántos de cada número quedan por poner.
    const puestos = new Array(10).fill(0);
    s.entradas.forEach((x) => { if (x) puestos[x]++; });
    teclas.forEach((t, k) => {
      const quedan = 9 - puestos[k + 1];
      (t.lastChild as HTMLElement).textContent = quedan > 0 ? String(quedan) : '';
      t.classList.toggle('completo', quedan <= 0);
    });
    btnNotas.setAttribute('aria-pressed', String(modoNotas));
    btnNotas.textContent = modoNotas ? 'Notas: sí' : 'Notas: no';
    btnAuto.setAttribute('aria-pressed', String(!!s.notasAuto));
    teclado.classList.toggle('notas', modoNotas);
  }

  function avisar(texto: string, ms = 2500) {
    aviso.textContent = texto;
    aviso.classList.add('visible');
    window.setTimeout(() => aviso.classList.remove('visible'), ms);
  }

  // --- Edición ---
  function anotar(indices: number[]) {
    historial.push({ antes: indices.map((i) => [i, s.entradas[i], s.notas[i]]), activa });
    if (historial.length > MAX_HISTORIAL) historial.shift();
    btnDeshacer.disabled = false;
  }
  function deshacer() {
    const paso = historial.pop();
    btnDeshacer.disabled = !historial.length;
    if (!paso) return;
    for (const [i, v, n] of paso.antes) { s.entradas[i] = v; s.notas[i] = n; mal.delete(i); }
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
      avisar(`¡Sudoku completado en ${reloj.texto()}!`, 5000);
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
  /** Números posibles en la casilla según lo que hay escrito en su fila, columna y caja. */
  function candidatos(i: number): number {
    let m = 0x3fe;
    for (let j = 0; j < 81; j++) if (j !== i && ve(i, j) && s.entradas[j]) m &= ~bit(s.entradas[j]);
    return m;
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
      s.entradas = s.pistas.slice(); s.notas = new Array(81).fill(0); s.terminado = false;
      if (s.notasAuto) for (let i = 0; i < 81; i++) if (!s.entradas[i]) s.notas[i] = candidatos(i);
      historial.length = 0; btnDeshacer.disabled = true; mal.clear();
      reloj.reiniciar(); guardarSudoku(s); pintar();
    });
    if (!s.contrarreloj) accion(reloj.visible() ? 'Ocultar el tiempo' : 'Mostrar el tiempo', () => reloj.alternar());
    accion('Exportar a PDF', () => exportarDocumento({
      nombre: s.titulo?.trim() || `sudoku-${s.nivel}`,
      crear: async (solucion) => (await import('./sudoku-pdf')).crearPdfSudoku(s, { solucion }).output('blob'),
    }, vista));
    accion('Cancelar', () => {});
    dlg.showModal();
  };

  // --- Entrada ---
  tablero.addEventListener('pointerdown', (e) => {
    const c = (e.target as HTMLElement).closest('.sk-c') as HTMLElement | null;
    if (!c) return;
    activa = Number(c.dataset.i);
    pintar();
  });
  teclado.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('.sk-tecla') as HTMLElement | null;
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
    medir.disconnect();
    reloj.detener();
  }

  pintar();
}
