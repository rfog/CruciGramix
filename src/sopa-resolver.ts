// Pantalla de resolver una sopa de letras: se arrastra (dedo, lápiz o ratón) de la primera a la
// última letra de una palabra y, si es de la lista, queda rodeada con un cartucho.
import { guardarSopa } from './almacen';
import { exportarDocumento } from './exportar';
import { crearReloj } from './reloj';
import type { Sopa } from './tipos';

const SVG = 'http://www.w3.org/2000/svg';
const COLORES = ['#2f7fd1', '#d1532f', '#2f9d5b', '#a23fc4', '#c79a12', '#c43f78', '#1f9aa6'];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

interface Tramo { f0: number; c0: number; f1: number; c1: number }

export function mostrarSopa(app: HTMLElement, s: Sopa, nav: { volver: () => void }) {
  const R = s.filas, C = s.columnas;
  const tramoDe = (k: number): Tramo => {
    const p = s.palabras[k], n = p.palabra.length - 1;
    return { f0: p.fila, c0: p.columna, f1: p.fila + p.df * n, c1: p.columna + p.dc * n };
  };

  // --- Estructura ---
  app.replaceChildren();
  const vista = el('main', 'sopa');
  const cabecera = el('header', 'cabecera');
  const atras = el('button', 'icono', '‹');
  atras.setAttribute('aria-label', 'Volver');
  atras.onclick = () => { medir.disconnect(); reloj.detener(); nav.volver(); };
  const titulo = el('span', 'titulo');
  const btnMenu = el('button', 'icono', '⋯');
  btnMenu.setAttribute('aria-label', 'Opciones');
  const reloj = crearReloj(s, 'sopa', {
    guardar: () => guardarSopa(s),
    alAgotarse: () => avisar('Se acabó el tiempo. Puedes seguir: lo que completes sigue sumando.', 5000),
  });
  cabecera.append(atras, titulo, reloj.elemento, btnMenu);

  const cuerpo = el('div', 'sopa-cuerpo');
  const zona = el('div', 'sopa-zona');
  const tablero = el('div', 'sopa-tablero');
  tablero.style.setProperty('--cols', String(C));
  for (const letra of s.letras) tablero.append(el('span', '', letra));
  const capa = document.createElementNS(SVG, 'svg');
  capa.setAttribute('viewBox', `0 0 ${C} ${R}`);
  capa.setAttribute('aria-hidden', 'true');
  const fijos = document.createElementNS(SVG, 'g');
  const trazo = document.createElementNS(SVG, 'rect');
  trazo.setAttribute('class', 'trazo');
  capa.append(fijos, trazo);
  tablero.append(capa);
  zona.append(tablero);

  const lista = el('ul', 'sopa-lista');
  const items = s.palabras.map((p) => {
    const li = el('li', '', p.texto);
    lista.append(li);
    return li;
  });
  cuerpo.append(zona, lista);

  const aviso = el('div', 'aviso');
  aviso.setAttribute('role', 'status');
  vista.append(cabecera, cuerpo, aviso);
  app.append(vista);

  // --- Pintado ---
  // Un cartucho es un rectángulo de puntas redondas que va del centro de la primera casilla al
  // de la última, girado en la dirección de la palabra. La unidad del dibujo es la casilla.
  function cartucho(r: SVGRectElement, t: Tramo) {
    const dx = t.c1 - t.c0, dy = t.f1 - t.f0;
    const GROSOR = 0.78;
    r.setAttribute('x', String(-GROSOR / 2));
    r.setAttribute('y', String(-GROSOR / 2));
    r.setAttribute('width', String(Math.hypot(dx, dy) + GROSOR));
    r.setAttribute('height', String(GROSOR));
    r.setAttribute('rx', String(GROSOR / 2));
    r.setAttribute('transform', `translate(${t.c0 + 0.5} ${t.f0 + 0.5}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`);
  }
  function pintar() {
    fijos.replaceChildren();
    s.halladas.forEach((k, orden) => {
      const r = document.createElementNS(SVG, 'rect');
      r.setAttribute('class', 'cartucho');
      r.style.setProperty('--color', COLORES[orden % COLORES.length]);
      cartucho(r, tramoDe(k));
      fijos.append(r);
    });
    items.forEach((li, k) => li.classList.toggle('hallada', s.halladas.includes(k)));
    titulo.textContent = `${s.titulo?.trim() || 'Sopa de letras'} · ${s.halladas.length}/${s.palabras.length}`;
  }
  function avisar(texto: string, ms = 2500) {
    aviso.textContent = texto;
    aviso.classList.add('visible');
    window.setTimeout(() => aviso.classList.remove('visible'), ms);
  }
  function hallar(k: number, revelada = false) {
    if (s.halladas.includes(k)) return;
    s.halladas.push(k);
    const premio = revelada ? 0 : reloj.premiar(k, s.palabras[k].palabra.length);
    if (s.halladas.length === s.palabras.length) {
      s.terminado = true;
      reloj.sincronizar();
      avisar(`¡Sopa de letras completada en ${reloj.texto()}!`, 5000);
    } else if (premio) avisar(`+${premio} s`, 1200);
    guardarSopa(s);
    pintar();
  }

  // --- Selección arrastrando ---
  let lado = 30;
  let arrastre: Tramo | null = null;
  // Posición del puntero en casillas (con decimales), dentro del tablero.
  const posicion = (e: PointerEvent) => {
    const r = capa.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * C, y: ((e.clientY - r.top) / r.height) * R };
  };
  tablero.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const { x, y } = posicion(e);
    const f = Math.min(R - 1, Math.max(0, Math.floor(y))), c = Math.min(C - 1, Math.max(0, Math.floor(x)));
    arrastre = { f0: f, c0: c, f1: f, c1: c };
    tablero.setPointerCapture(e.pointerId);
    cartucho(trazo, arrastre);
    trazo.classList.add('visible');
    e.preventDefault();
  });
  tablero.addEventListener('pointermove', (e) => {
    if (!arrastre) return;
    const { x, y } = posicion(e);
    const dx = x - (arrastre.c0 + 0.5), dy = y - (arrastre.f0 + 0.5);
    let n = 0, df = 0, dc = 0;
    if (Math.hypot(dx, dy) >= 0.5) {
      // Se ajusta a la más cercana de las ocho direcciones.
      const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
      dc = Math.round(Math.cos((a * Math.PI) / 4));
      df = Math.round(Math.sin((a * Math.PI) / 4));
      n = Math.round(df && dc ? (Math.abs(dx) + Math.abs(dy)) / 2 : Math.max(Math.abs(dx), Math.abs(dy)));
      // Sin salirse de la cuadrícula.
      if (df) n = Math.min(n, df > 0 ? R - 1 - arrastre.f0 : arrastre.f0);
      if (dc) n = Math.min(n, dc > 0 ? C - 1 - arrastre.c0 : arrastre.c0);
    }
    arrastre.f1 = arrastre.f0 + df * n;
    arrastre.c1 = arrastre.c0 + dc * n;
    cartucho(trazo, arrastre);
  });
  const soltar = (aceptar: boolean) => {
    const t = arrastre;
    arrastre = null;
    trazo.classList.remove('visible');
    if (!t || !aceptar) return;
    const k = s.palabras.findIndex((_, i) => {
      const w = tramoDe(i);
      return (w.f0 === t.f0 && w.c0 === t.c0 && w.f1 === t.f1 && w.c1 === t.c1)
        || (w.f0 === t.f1 && w.c0 === t.c1 && w.f1 === t.f0 && w.c1 === t.c0);
    });
    if (k >= 0) hallar(k);
  };
  tablero.addEventListener('pointerup', () => soltar(true));
  tablero.addEventListener('pointercancel', () => soltar(false));

  // --- Menú ---
  btnMenu.onclick = () => {
    const dlg = el('dialog', 'hoja');
    const accion = (texto: string, fn: () => void) => {
      const b = el('button', 'opcion', texto);
      b.onclick = () => { dlg.close(); fn(); };
      dlg.append(b);
    };
    accion('Revelar una palabra', () => {
      const faltan = s.palabras.map((_, k) => k).filter((k) => !s.halladas.includes(k));
      if (faltan.length) hallar(faltan[Math.floor(Math.random() * faltan.length)], true);
    });
    accion('Empezar de nuevo', () => {
      if (!confirm('¿Quitar todas las palabras encontradas?')) return;
      s.halladas = []; s.terminado = false; reloj.reiniciar(); guardarSopa(s); pintar();
    });
    if (!s.contrarreloj) accion(reloj.visible() ? 'Ocultar el tiempo' : 'Mostrar el tiempo', () => reloj.alternar());
    accion('Exportar a PDF', () => exportarDocumento({
      nombre: s.titulo?.trim() || `sopa-${R}x${C}`,
      crear: async (solucion) => (await import('./sopa-pdf')).crearPdfSopa(s, { solucion }).output('blob'),
    }, vista));
    accion('Cancelar', () => {});
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => dlg.remove());
    vista.append(dlg);
    dlg.showModal();
  };

  // El lado de la casilla se ajusta al hueco que deja la lista.
  const medir = new ResizeObserver(() => {
    lado = Math.floor(Math.min((zona.clientWidth - 16) / C, (zona.clientHeight - 16) / R, 52));
    tablero.style.setProperty('--lado', `${Math.max(12, lado)}px`);
  });
  medir.observe(zona);

  pintar();
}
