// Pantalla de resolver un damero. Dos zonas enlazadas, cada una con su desplazamiento: arriba
// el texto escondido y debajo las definiciones con sus casillas. Una letra escrita en una zona
// aparece en la otra, porque las dos muestran las mismas casillas.
import { guardarDamero } from './almacen';
import { exportarDocumento } from './exportar';
import { crearReloj } from './reloj';
import type { Damero } from './tipos';

const TECLAS = ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNM'];
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÑ';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

/** Letra de cada definición: A, B… Z, AA, AB… */
export function etiqueta(k: number): string {
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return k < 26 ? L[k] : L[Math.floor(k / 26) - 1] + L[k % 26];
}

export function mostrarDamero(app: HTMLElement, d: Damero, nav: { volver: () => void }) {
  const letras = d.patron.replace(/#/g, '');
  const N = letras.length;
  const dada = new Uint8Array(N);
  for (const i of d.dadas) dada[i] = 1;
  // Para cada casilla del texto, su definición y su puesto dentro de ella.
  const palabraDe = new Int16Array(N).fill(-1);
  const puestoDe = new Int16Array(N);
  d.palabras.forEach((p, k) => p.casillas.forEach((i, n) => { palabraDe[i] = k; puestoDe[i] = n; }));

  // modo «pista»: se escribe a lo largo de una definición; modo «texto»: a lo largo del texto.
  let modo: 'pista' | 'texto' = 'pista';
  let activa = d.palabras[0]?.casillas[0] ?? 0;
  const mal = new Set<number>();
  const historial: { antes: [number, string][]; activa: number; modo: 'pista' | 'texto' }[] = [];

  // --- Estructura ---
  app.replaceChildren();
  const vista = el('main', 'damero');
  const cabecera = el('header', 'cabecera');
  const atras = el('button', 'icono', '‹');
  atras.setAttribute('aria-label', 'Volver');
  atras.onclick = () => { document.removeEventListener('keydown', alTeclear); reloj.detener(); nav.volver(); };
  const titulo = el('span', 'titulo');
  const btnDeshacer = el('button', 'icono', '↶');
  btnDeshacer.setAttribute('aria-label', 'Deshacer');
  btnDeshacer.disabled = true;
  const btnMenu = el('button', 'icono', '⋯');
  btnMenu.setAttribute('aria-label', 'Opciones');
  const reloj = crearReloj(d, 'damero', {
    guardar: () => guardarDamero(d),
    alAgotarse: () => avisar('Se acabó el tiempo. Puedes seguir: lo que completes sigue sumando.', 5000),
  });
  cabecera.append(atras, titulo, reloj.elemento, btnDeshacer, btnMenu);

  // Texto: una casilla por letra y una negra entre palabras.
  const zonaTexto = el('div', 'dam-texto');
  const rejilla = el('div', 'dam-rejilla');
  const enTexto: HTMLElement[] = [];
  let n = 0;
  for (const ch of d.patron) {
    if (ch === '#') { rejilla.append(el('i', 'dn')); continue; }
    const c = el('button', 'dc');
    c.dataset.i = String(n);
    c.append(el('small', '', palabraDe[n] >= 0 ? etiqueta(palabraDe[n]) : ''), el('span'));
    if (dada[n]) c.classList.add('dada');
    enTexto.push(c);
    rejilla.append(c);
    n++;
  }
  zonaTexto.append(rejilla);

  // Definiciones: cada una con sus casillas, numeradas con su posición en el texto.
  const lista = el('div', 'dam-lista');
  const enPista: HTMLElement[] = new Array(N);
  const fichas = d.palabras.map((p, k) => {
    const ficha = el('div', 'dp');
    const cab = el('button', 'dp-pista');
    cab.dataset.k = String(k);
    cab.append(el('b', '', etiqueta(k)), el('span', '', `${p.pista} (${p.palabra.length})`));
    const fila = el('div', 'dp-casillas');
    for (const i of p.casillas) {
      const c = el('button', 'dc');
      c.dataset.i = String(i);
      c.append(el('small', '', String(i + 1)), el('span'));
      enPista[i] = c;
      fila.append(c);
    }
    ficha.append(cab, fila);
    lista.append(ficha);
    return ficha;
  });

  const teclado = el('div', 'teclado');
  TECLAS.forEach((fila, f) => {
    const linea = el('div', 'fila-teclas');
    for (const ch of fila) {
      const t = el('button', 'tecla', ch);
      t.dataset.letra = ch;
      linea.append(t);
    }
    if (f === 2) {
      const b = el('button', 'tecla ancha', '⌫');
      b.dataset.borrar = '1';
      b.setAttribute('aria-label', 'Borrar');
      linea.append(b);
    }
    teclado.append(linea);
  });

  const cuerpo = el('div', 'dam-cuerpo');
  cuerpo.append(zonaTexto, lista);
  const aviso = el('div', 'aviso');
  aviso.setAttribute('role', 'status');
  vista.append(cabecera, cuerpo, teclado, aviso);
  app.append(vista);

  // --- Pintado ---
  function pintar(mostrar = true) {
    const k = palabraDe[activa];
    let escritas = 0;
    for (let i = 0; i < N; i++) {
      if (d.entradas[i] && !dada[i]) escritas++;
      for (const c of [enTexto[i], enPista[i]]) {
        if (!c) continue;
        (c.lastElementChild as HTMLElement).textContent = d.entradas[i];
        c.classList.toggle('activa', i === activa);
        c.classList.toggle('en-palabra', i !== activa && k >= 0 && palabraDe[i] === k);
        c.classList.toggle('mal', mal.has(i));
      }
    }
    fichas.forEach((f, j) => f.classList.toggle('activa', j === k));
    const libres = N - d.dadas.length;
    titulo.textContent = `${d.titulo?.trim() || 'Damero'} · ${libres ? Math.round((escritas / libres) * 100) : 100} %`;
    // Las dos zonas se desplazan solas hasta la casilla activa.
    if (mostrar) {
      enTexto[activa].scrollIntoView({ block: 'nearest' });
      if (k >= 0) fichas[k].scrollIntoView({ block: 'nearest' });
    }
  }
  function avisar(texto: string, ms = 2500) {
    aviso.textContent = texto;
    aviso.classList.add('visible');
    window.setTimeout(() => aviso.classList.remove('visible'), ms);
  }

  // --- Movimiento ---
  function avanzar(paso: 1 | -1) {
    if (modo === 'pista' && palabraDe[activa] >= 0) {
      const cs = d.palabras[palabraDe[activa]].casillas;
      const pos = puestoDe[activa] + paso;
      if (pos >= 0 && pos < cs.length) activa = cs[pos];
      return;
    }
    let i = activa + paso;
    while (i >= 0 && i < N && dada[i]) i += paso;
    if (i >= 0 && i < N) activa = i;
  }
  // Va a la definición k: a su primera casilla vacía, o a la primera si está completa.
  function irADefinicion(k: number) {
    const cs = d.palabras[k].casillas;
    activa = cs.find((i) => !d.entradas[i]) ?? cs[0];
    modo = 'pista';
    pintar();
  }
  function cambiarDefinicion(paso: 1 | -1) {
    const k = palabraDe[activa];
    irADefinicion(((k < 0 ? 0 : k + paso) + d.palabras.length) % d.palabras.length);
  }

  // --- Escritura ---
  function anotar(indices: number[], cursor = activa) {
    historial.push({ antes: indices.map((i) => [i, d.entradas[i]]), activa: cursor, modo });
    if (historial.length > 500) historial.shift();
    btnDeshacer.disabled = false;
  }
  function deshacer() {
    const paso = historial.pop();
    btnDeshacer.disabled = !historial.length;
    if (!paso) return;
    for (const [i, antes] of paso.antes) { d.entradas[i] = antes; mal.delete(i); }
    activa = paso.activa;
    modo = paso.modo;
    comprobarFin();
    guardarDamero(d);
    pintar();
  }
  function comprobarFin() {
    const completo = d.entradas.every((x, i) => x === letras[i]);
    if (completo && !d.terminado) { d.terminado = true; reloj.sincronizar(); guardarDamero(d); window.setTimeout(verTexto, 400); }
    if (!completo) d.terminado = false;
  }
  // Contrarreloj: la definición que la casilla deja completa y bien escrita da tiempo.
  function premiarCompleta(i: number) {
    const k = palabraDe[i];
    if (k < 0 || !d.palabras[k].casillas.every((j) => d.entradas[j] === letras[j])) return;
    const s = reloj.premiar(k, d.palabras[k].casillas.length);
    if (s) avisar(`+${s} s`, 1200);
  }
  function escribir(letra: string, revelada = false) {
    if (dada[activa]) return;
    anotar([activa]);
    d.entradas[activa] = letra;
    mal.delete(activa);
    if (!revelada) premiarCompleta(activa);
    avanzar(1);
    comprobarFin();
    guardarDamero(d);
    pintar();
  }
  function borrar() {
    const cursor = activa;
    if (!d.entradas[activa]) avanzar(-1);
    if (dada[activa]) { pintar(); return; }
    if (d.entradas[activa]) anotar([activa], cursor);
    d.entradas[activa] = '';
    mal.delete(activa);
    d.terminado = false;
    guardarDamero(d);
    pintar();
  }

  // --- Diálogos ---
  function hoja(clase = 'hoja') {
    const dlg = el('dialog', clase);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => dlg.remove());
    vista.append(dlg);
    return dlg;
  }
  function verTexto() {
    const dlg = hoja('hoja dam-fin');
    dlg.append(el('h3', '', '¡Damero completado!'), el('blockquote', '', d.texto));
    const firma = [d.autor, d.obra].filter(Boolean).join(', ');
    if (firma) dlg.append(el('p', 'dam-firma', `— ${firma}`));
    if (d.tiempo) dlg.append(el('p', 'dam-tiempo', `Resuelto en ${reloj.texto()}${d.contrarreloj ? (d.contrarreloj.agotado ? ', fuera de tiempo' : ', a tiempo') : ''}.`));
    const cerrar = el('button', 'opcion cerrar', 'Cerrar');
    cerrar.onclick = () => dlg.close();
    dlg.append(cerrar);
    dlg.showModal();
  }
  btnMenu.onclick = () => {
    const dlg = hoja();
    const accion = (texto: string, fn: () => void) => {
      const b = el('button', 'opcion', texto);
      b.onclick = () => { dlg.close(); fn(); };
      dlg.append(b);
    };
    if (d.terminado) accion('Ver el texto', verTexto);
    accion('Comprobar lo escrito', () => {
      mal.clear();
      d.entradas.forEach((x, i) => { if (x && x !== letras[i]) mal.add(i); });
      pintar(false);
      avisar(mal.size ? `${mal.size} ${mal.size === 1 ? 'letra incorrecta' : 'letras incorrectas'}` : 'Todo lo escrito es correcto');
    });
    accion('Revelar esta letra', () => escribir(letras[activa], true));
    accion('Revelar esta definición', () => {
      const k = palabraDe[activa];
      if (k < 0) return;
      const cs = d.palabras[k].casillas;
      anotar(cs);
      for (const i of cs) { d.entradas[i] = letras[i]; mal.delete(i); }
      comprobarFin(); guardarDamero(d); pintar();
    });
    accion('Borrar todo lo escrito', () => {
      if (!confirm('¿Borrar todas las letras escritas?')) return;
      const escritas = d.entradas.map((_, i) => i).filter((i) => d.entradas[i] && !dada[i]);
      anotar(escritas);
      for (const i of escritas) d.entradas[i] = '';
      mal.clear(); d.terminado = false; reloj.reiniciar(); guardarDamero(d); pintar();
    });
    if (!d.contrarreloj) accion(reloj.visible() ? 'Ocultar el tiempo' : 'Mostrar el tiempo', () => reloj.alternar());
    accion('Exportar a PDF', () => exportarDocumento({
      nombre: d.titulo?.trim() || `damero-${N}-letras`,
      crear: async (solucion) => (await import('./damero-pdf')).crearPdfDamero(d, { solucion }).output('blob'),
    }, vista));
    accion('Cancelar', () => {});
    dlg.showModal();
  };

  // --- Eventos ---
  rejilla.addEventListener('pointerdown', (e) => {
    const c = (e.target as HTMLElement).closest<HTMLElement>('.dc');
    if (!c || c.classList.contains('dada')) return;
    activa = Number(c.dataset.i);
    modo = 'texto';
    pintar();
  });
  lista.addEventListener('click', (e) => {
    const c = (e.target as HTMLElement).closest<HTMLElement>('.dc');
    if (c) { activa = Number(c.dataset.i); modo = 'pista'; pintar(); return; }
    const cab = (e.target as HTMLElement).closest<HTMLElement>('.dp-pista');
    if (cab) irADefinicion(Number(cab.dataset.k));
  });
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
    else if (k === 'ArrowLeft') { avanzar(-1); pintar(); e.preventDefault(); }
    else if (k === 'ArrowRight') { avanzar(1); pintar(); e.preventDefault(); }
    else if (k === 'ArrowUp') { cambiarDefinicion(-1); e.preventDefault(); }
    else if (k === 'ArrowDown' || k === 'Tab' || k === 'Enter') { cambiarDefinicion(1); e.preventDefault(); }
    else if (k.length === 1) {
      const u = k.toUpperCase();
      const letra = u === 'Ñ' ? 'Ñ' : u.normalize('NFD').replace(/[̀-ͯ]/g, '');
      if (letra.length === 1 && ALFABETO.includes(letra)) { escribir(letra); e.preventDefault(); }
    }
  }
  document.addEventListener('keydown', alTeclear);

  pintar();
}
