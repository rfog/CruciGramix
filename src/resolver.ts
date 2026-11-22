// Pantalla de resolver: cuadrícula a todo el ancho, línea con la definición de la palabra
// activa y teclado propio (el del sistema ocuparía media pantalla y no tiene Ñ a mano).
import { guardar } from './almacen';
import { exportarPdf } from './exportar';
import { crearReloj } from './reloj';
import { ALFABETO, NEGRO } from './tipos';
import type { Crucigrama, Sentido } from './tipos';

const TECLAS = ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNM'];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

export function mostrarResolver(app: HTMLElement, c: Crucigrama, nav: { volver: () => void; editar: () => void }) {
  const R = c.filas, C = c.columnas, N = R * C;

  // Para cada casilla, índice de su palabra horizontal y vertical (-1 si no tiene).
  const deH = new Int16Array(N).fill(-1);
  const deV = new Int16Array(N).fill(-1);
  c.palabras.forEach((p, k) => {
    for (let i = 0; i < p.palabra.length; i++) {
      if (p.sentido === 'H') deH[p.fila * C + p.columna + i] = k;
      else deV[(p.fila + i) * C + p.columna] = k;
    }
  });
  const palabraEn = (i: number, s: Sentido) => (s === 'H' ? deH[i] : deV[i]);
  const casillasDe = (k: number) => {
    const p = c.palabras[k];
    return Array.from({ length: p.palabra.length }, (_, i) => (p.sentido === 'H' ? p.fila * C + p.columna + i : (p.fila + i) * C + p.columna));
  };

  let sentido: Sentido = 'H';
  let activa = c.celdas.findIndex((x, i) => x !== NEGRO && deH[i] >= 0);
  if (activa < 0) { activa = c.celdas.findIndex((x) => x !== NEGRO); sentido = 'V'; }
  const mal = new Set<number>();
  // Historial para deshacer: cada paso guarda lo que había en las casillas tocadas y dónde
  // estaba el cursor. Vive solo mientras la pantalla está abierta.
  const historial: { antes: [number, string][]; activa: number; sentido: Sentido }[] = [];
  const MAX_HISTORIAL = 500;

  // --- Estructura ---
  app.replaceChildren();
  const vista = el('main', 'resolver');

  const cabecera = el('header', 'cabecera');
  const atras = el('button', 'icono', '‹');
  atras.setAttribute('aria-label', 'Volver');
  atras.onclick = () => { limpiar(); nav.volver(); };
  const titulo = el('span', 'titulo', c.titulo?.trim() || `${R}×${C}`);
  const btnMenu = el('button', 'icono', '⋯');
  btnMenu.setAttribute('aria-label', 'Opciones');
  const btnDeshacer = el('button', 'icono', '↶');
  btnDeshacer.setAttribute('aria-label', 'Deshacer');
  btnDeshacer.disabled = true;
  const reloj = crearReloj(c, 'crucigrama', {
    guardar: () => guardar(c),
    alAgotarse: () => avisar('Se acabó el tiempo. Puedes seguir: lo que completes sigue sumando.', 5000),
  });
  cabecera.append(atras, titulo, reloj.elemento, btnDeshacer, btnMenu);

  const zona = el('div', 'zona');
  const marco = el('div', 'marco');
  marco.style.setProperty('--cols', String(C));
  marco.style.setProperty('--filas', String(R));
  const numsSup = el('div', 'nums nums-sup');
  for (let i = 1; i <= C; i++) numsSup.append(el('span', '', String(i)));
  const numsIzq = el('div', 'nums nums-izq');
  for (let i = 1; i <= R; i++) numsIzq.append(el('span', '', String(i)));
  const tablero = el('div', 'tablero');
  const casillas: HTMLElement[] = [];
  for (let i = 0; i < N; i++) {
    const d = el('div', c.celdas[i] === NEGRO ? 'c n' : 'c');
    if (c.barraIzq[i]) d.classList.add('bi');
    if (c.barraSup[i]) d.classList.add('bs');
    d.dataset.i = String(i);
    casillas.push(d);
    tablero.append(d);
  }
  marco.append(el('div'), numsSup, numsIzq, tablero);
  zona.append(marco);

  const pista = el('button', 'pista');
  const pistaRef = el('span', 'pista-ref');
  const pistaTexto = el('span', 'pista-texto');
  pista.append(pistaRef, pistaTexto);

  const teclado = el('div', 'teclado');
  TECLAS.forEach((fila, n) => {
    const f = el('div', 'fila-teclas');
    for (const ch of fila) {
      const t = el('button', 'tecla', ch);
      t.dataset.letra = ch;
      f.append(t);
    }
    if (n === 2) {
      const b = el('button', 'tecla ancha', '⌫');
      b.dataset.borrar = '1';
      b.setAttribute('aria-label', 'Borrar');
      f.append(b);
    }
    teclado.append(f);
  });

  const aviso = el('div', 'aviso');
  aviso.setAttribute('role', 'status');
  vista.append(cabecera, zona, pista, teclado, aviso);
  app.append(vista);

  // --- Pintado ---
  function pintar() {
    const k = palabraEn(activa, sentido);
    const enPalabra = new Set(k >= 0 ? casillasDe(k) : [activa]);
    for (let i = 0; i < N; i++) {
      if (c.celdas[i] === NEGRO) continue;
      const d = casillas[i];
      d.textContent = c.entradas[i];
      d.classList.toggle('activa', i === activa);
      d.classList.toggle('en-palabra', enPalabra.has(i) && i !== activa);
      d.classList.toggle('mal', mal.has(i));
    }
    if (k >= 0) {
      const p = c.palabras[k];
      pistaRef.textContent = `${p.sentido === 'H' ? 'Horizontal' : 'Vertical'} ${(p.sentido === 'H' ? p.fila : p.columna) + 1}`;
      pistaTexto.textContent = `${p.pista} (${p.palabra.length})`;
    } else {
      pistaRef.textContent = '';
      pistaTexto.textContent = 'Esta casilla no forma palabra en este sentido';
    }
  }

  function avisar(texto: string, ms = 2500) {
    aviso.textContent = texto;
    aviso.classList.add('visible');
    window.setTimeout(() => aviso.classList.remove('visible'), ms);
  }

  // --- Movimiento ---
  function seleccionar(i: number) {
    if (c.celdas[i] === NEGRO) return;
    if (i === activa) alternar();
    else {
      activa = i;
      if (palabraEn(i, sentido) < 0) sentido = sentido === 'H' ? 'V' : 'H';
      pintar();
    }
  }
  function alternar() {
    const otro: Sentido = sentido === 'H' ? 'V' : 'H';
    if (palabraEn(activa, otro) >= 0) { sentido = otro; pintar(); }
  }
  function avanzar(paso: 1 | -1) {
    const k = palabraEn(activa, sentido);
    if (k < 0) return;
    const cs = casillasDe(k);
    const pos = cs.indexOf(activa) + paso;
    if (pos >= 0 && pos < cs.length) activa = cs[pos];
  }
  function mover(df: number, dc: number) {
    let f = Math.floor(activa / C) + df, col = (activa % C) + dc;
    while (f >= 0 && f < R && col >= 0 && col < C) {
      if (c.celdas[f * C + col] !== NEGRO) {
        activa = f * C + col;
        const quiere: Sentido = df ? 'V' : 'H';
        sentido = palabraEn(activa, quiere) >= 0 ? quiere : quiere === 'H' ? 'V' : 'H';
        pintar();
        return;
      }
      f += df; col += dc;
    }
  }

  // --- Escritura ---
  function comprobarFin() {
    const completo = c.celdas.every((x, i) => x === NEGRO || c.entradas[i] === ALFABETO[x]);
    if (completo && !c.terminado) {
      c.terminado = true;
      reloj.sincronizar();
      avisar(`¡Crucigrama completado en ${reloj.texto()}!`, 5000);
    }
    if (!completo) c.terminado = false;
  }
  // Anota el estado de unas casillas antes de cambiarlas (y el cursor de antes del cambio).
  function anotar(indices: number[], cursor = activa) {
    historial.push({ antes: indices.map((i) => [i, c.entradas[i]]), activa: cursor, sentido });
    if (historial.length > MAX_HISTORIAL) historial.shift();
    btnDeshacer.disabled = false;
  }
  function deshacer() {
    const paso = historial.pop();
    btnDeshacer.disabled = !historial.length;
    if (!paso) return;
    for (const [i, antes] of paso.antes) { c.entradas[i] = antes; mal.delete(i); }
    activa = paso.activa;
    sentido = paso.sentido;
    comprobarFin();
    guardar(c);
    pintar();
  }
  // Contrarreloj: las palabras que la casilla deja completas y bien escritas dan tiempo.
  function premiarCompletas(i: number) {
    let s = 0;
    for (const k of [deH[i], deV[i]]) {
      if (k >= 0 && casillasDe(k).every((j) => c.entradas[j] === ALFABETO[c.celdas[j]])) s += reloj.premiar(k, c.palabras[k].palabra.length);
    }
    if (s) avisar(`+${s} s`, 1200);
  }
  function escribir(letra: string, revelada = false) {
    anotar([activa]);
    c.entradas[activa] = letra;
    mal.delete(activa);
    if (!revelada) premiarCompletas(activa);
    avanzar(1);
    comprobarFin();
    guardar(c);
    pintar();
  }
  function borrar() {
    const cursor = activa;
    if (!c.entradas[activa]) avanzar(-1);
    if (c.entradas[activa]) anotar([activa], cursor);
    c.entradas[activa] = '';
    mal.delete(activa);
    c.terminado = false;
    guardar(c);
    pintar();
  }

  // --- Menú ---
  function abrirMenu() {
    const dlg = el('dialog', 'hoja');
    const accion = (texto: string, fn: () => void) => {
      const b = el('button', 'opcion', texto);
      b.onclick = () => { dlg.close(); fn(); };
      dlg.append(b);
    };
    accion('Ver todas las definiciones', abrirDefiniciones);
    accion('Comprobar lo escrito', () => {
      mal.clear();
      c.entradas.forEach((x, i) => { if (x && c.celdas[i] !== NEGRO && x !== ALFABETO[c.celdas[i]]) mal.add(i); });
      pintar();
      avisar(mal.size ? `${mal.size} ${mal.size === 1 ? 'letra incorrecta' : 'letras incorrectas'}` : 'Todo lo escrito es correcto');
    });
    accion('Revelar esta letra', () => { escribir(ALFABETO[c.celdas[activa]], true); });
    accion('Revelar esta palabra', () => {
      const k = palabraEn(activa, sentido);
      if (k < 0) return;
      anotar(casillasDe(k));
      for (const i of casillasDe(k)) { c.entradas[i] = ALFABETO[c.celdas[i]]; mal.delete(i); }
      comprobarFin(); guardar(c); pintar();
    });
    accion('Borrar todo lo escrito', () => {
      if (!confirm('¿Borrar todas las letras escritas?')) return;
      anotar(c.entradas.map((_, i) => i).filter((i) => c.entradas[i]));
      c.entradas.fill(''); mal.clear(); c.terminado = false; reloj.reiniciar(); guardar(c); pintar();
    });
    if (!c.contrarreloj) accion(reloj.visible() ? 'Ocultar el tiempo' : 'Mostrar el tiempo', () => reloj.alternar());
    accion('Exportar a PDF', () => exportarPdf(c, vista));
    accion('Editar título y definiciones (muestra las soluciones)', () => { limpiar(); nav.editar(); });
    accion('Cancelar', () => {});
    cerrarAlTocarFuera(dlg);
    vista.append(dlg);
    dlg.showModal();
  }

  function abrirDefiniciones() {
    const dlg = el('dialog', 'hoja definiciones');
    const cerrar = el('button', 'opcion cerrar', 'Cerrar');
    cerrar.onclick = () => dlg.close();
    dlg.append(cerrar);
    for (const [s, nombre] of [['H', 'Horizontales'], ['V', 'Verticales']] as [Sentido, string][]) {
      dlg.append(el('h3', '', nombre));
      const porLinea = new Map<number, number[]>();
      c.palabras.forEach((p, k) => {
        if (p.sentido !== s) return;
        const n = (s === 'H' ? p.fila : p.columna) + 1;
        porLinea.set(n, [...(porLinea.get(n) ?? []), k]);
      });
      for (const [n, ks] of [...porLinea.entries()].sort((a, b) => a[0] - b[0])) {
        const linea = el('div', 'def-linea');
        linea.append(el('span', 'def-num', String(n)));
        const cont = el('div', 'def-palabras');
        for (const k of ks) {
          const b = el('button', 'def', `${c.palabras[k].pista} (${c.palabras[k].palabra.length})`);
          b.onclick = () => { activa = casillasDe(k)[0]; sentido = s; dlg.close(); pintar(); };
          cont.append(b);
        }
        linea.append(cont);
        dlg.append(linea);
      }
    }
    cerrarAlTocarFuera(dlg);
    vista.append(dlg);
    dlg.showModal();
  }

  function cerrarAlTocarFuera(dlg: HTMLDialogElement) {
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => dlg.remove());
  }

  // --- Eventos ---
  tablero.addEventListener('pointerdown', (e) => {
    const d = (e.target as HTMLElement).closest<HTMLElement>('.c');
    if (d) seleccionar(Number(d.dataset.i));
  });
  pista.onclick = alternar;
  btnMenu.onclick = abrirMenu;
  btnDeshacer.onclick = deshacer;
  teclado.addEventListener('pointerdown', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('.tecla');
    if (!t) return;
    e.preventDefault();
    if (t.dataset.borrar) borrar(); else escribir(t.dataset.letra!);
  });
  function alTeclear(e: KeyboardEvent) {
    if (document.querySelector('dialog[open]')) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') { deshacer(); e.preventDefault(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'Backspace' || k === 'Delete') { borrar(); e.preventDefault(); }
    else if (k === 'ArrowLeft') { mover(0, -1); e.preventDefault(); }
    else if (k === 'ArrowRight') { mover(0, 1); e.preventDefault(); }
    else if (k === 'ArrowUp') { mover(-1, 0); e.preventDefault(); }
    else if (k === 'ArrowDown') { mover(1, 0); e.preventDefault(); }
    else if (k === ' ' || k === 'Tab') { alternar(); e.preventDefault(); }
    else if (k.length === 1) {
      const u = k.toUpperCase();
      const letra = u === 'Ñ' ? 'Ñ' : u.normalize('NFD').replace(/[̀-ͯ]/g, '');
      if (letra.length === 1 && ALFABETO.includes(letra)) { escribir(letra); e.preventDefault(); }
    }
  }
  document.addEventListener('keydown', alTeclear);

  // El lado de la casilla se ajusta al hueco disponible entre la cabecera y la definición.
  const NUMS = 16;
  const medir = new ResizeObserver(() => {
    // Se descuentan el relleno lateral de la zona (12), el borde del tablero (4) y las líneas
    // de 1 px entre casillas.
    const ancho = zona.clientWidth - 12 - NUMS - 4 - (C - 1);
    const alto = zona.clientHeight - NUMS - 4 - (R - 1);
    const lado = Math.floor(Math.min(ancho / C, alto / R));
    marco.style.setProperty('--lado', `${Math.max(12, lado)}px`);
  });
  medir.observe(zona);

  function limpiar() {
    document.removeEventListener('keydown', alTeclear);
    medir.disconnect();
    reloj.detener();
  }

  pintar();
}
