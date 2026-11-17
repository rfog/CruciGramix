// Pantalla de dameros: componer uno nuevo (con una cita al azar o con un texto propio) y
// continuar los guardados. Las citas vienen de datos/citas.json (Wikiquote, tools/extraer-citas.mjs);
// si ese archivo no está, se usan los textos clásicos incluidos en la app.
import { listarDameros, guardarDamero, borrarDamero, textosUsados, anotarTextosUsados, ID_DAMERO } from './almacen';
import { componerDamero } from './motor';
import { TEXTOS } from './textos';
import type { Texto } from './textos';
import { casillaContrarreloj, nuevoContrarreloj, textoTiempo } from './reloj';
import type { Damero } from './tipos';

type Largo = 'corto' | 'medio' | 'largo';
const LARGOS: [Largo, string, number, number][] = [
  ['corto', 'Corto', 60, 110],
  ['medio', 'Medio', 110, 170],
  ['largo', 'Largo', 170, 400],
];
let largo: Largo = (localStorage.getItem('crucigramix.damero.largo') as Largo) || 'medio';

const nLetras = (t: string) => (t.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g) ?? []).length;
const claveDe = (t: string) => t.slice(0, 40);

let citas: Promise<Texto[]> | null = null;
/** Las citas de Wikiquote más los textos clásicos de la app. */
function cargarCitas(): Promise<Texto[]> {
  citas ??= fetch(new URL('datos/citas.json', document.baseURI).href)
    .then((r) => (r.ok ? r.json() : { citas: [] }))
    .then((j) => [...TEXTOS, ...(j.citas as [string, string, string?][]).map(([texto, autor, obra]) => ({ texto, autor, obra }))])
    .catch(() => TEXTOS);
  return citas;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

export function mostrarDameros(app: HTMLElement, nav: { volver: () => void; abrir: (id: string) => void }) {
  app.replaceChildren();
  const vista = el('main', 'inicio');
  const cabecera = el('header', 'cabecera');
  const atras = el('button', 'icono', '‹');
  atras.setAttribute('aria-label', 'Volver');
  atras.onclick = nav.volver;
  cabecera.append(atras, el('h1', '', 'Dameros'), el('span', 'icono'));
  vista.append(cabecera);

  const nuevo = el('section', 'tarjeta');
  nuevo.append(el('h2', '', 'Nuevo damero'));
  const usados = textosUsados();
  const explica = el('p', 'ayuda-coleccion', 'Resuelve las definiciones y sus letras irán descubriendo una cita.');
  const filaLargo = el('div', 'opciones');
  filaLargo.setAttribute('role', 'group');
  filaLargo.setAttribute('aria-label', 'Longitud del texto');
  filaLargo.append(el('span', 'opciones-etiqueta', 'Texto'));
  let todas: Texto[] = [];
  const delLargo = () => {
    const [, , min, max] = LARGOS.find((l) => l[0] === largo)!;
    return todas.filter((t) => { const n = nLetras(t.texto); return n >= min && n < max; });
  };
  const pintarLargo = () => {
    filaLargo.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.largo === largo)));
    if (!todas.length) return;
    const quedan = delLargo().filter((t) => !usados.has(claveDe(t.texto))).length;
    explica.textContent = `Resuelve las definiciones y sus letras irán descubriendo una cita. Quedan ${quedan} de esta longitud por salir.`;
  };
  for (const [l, nombre] of LARGOS) {
    const b = el('button', 'chip', nombre);
    b.dataset.largo = l;
    b.onclick = () => { largo = l; localStorage.setItem('crucigramix.damero.largo', l); pintarLargo(); };
    filaLargo.append(b);
  }
  nuevo.append(explica, filaLargo);
  pintarLargo();
  cargarCitas().then((c) => { todas = c; pintarLargo(); });

  const plegable = el('details', 'propias');
  plegable.append(el('summary', '', 'Usar un texto propio'));
  const area = el('textarea');
  area.rows = 5;
  area.placeholder = 'Escribe o pega aquí el texto (entre 40 y 400 letras)';
  area.setAttribute('aria-label', 'Texto propio');
  const autor = el('input');
  autor.type = 'text';
  autor.placeholder = 'Autor (opcional)';
  autor.setAttribute('aria-label', 'Autor');
  autor.style.marginTop = '8px';
  plegable.append(area, autor, el('p', 'ayuda', 'Quien lo resuelva no verá el texto hasta completarlo.'));

  const componer = el('button', 'principal', 'Componer');
  const estado = el('p', 'estado');
  estado.setAttribute('role', 'status');
  const contrarreloj = casillaContrarreloj('damero');
  componer.onclick = async () => {
    const propio = plegable.open && area.value.trim();
    let fuente: { texto: string; autor?: string; obra?: string };
    if (propio) fuente = { texto: area.value.trim().replace(/\s+/g, ' '), autor: autor.value.trim() || undefined };
    else {
      todas = await cargarCitas();
      const candidatas = delLargo();
      if (!candidatas.length) { estado.textContent = 'No hay textos de esa longitud.'; return; }
      // Primero las que no han salido; cuando se acaban, vuelven a entrar todas.
      const libres = candidatas.filter((t) => !usados.has(claveDe(t.texto)));
      if (!libres.length) for (const t of candidatas) usados.delete(claveDe(t.texto));
      const bolsa = libres.length ? libres : candidatas;
      fuente = bolsa[Math.floor(Math.random() * bolsa.length)];
    }
    componer.disabled = true;
    estado.textContent = 'Componiendo…';
    componerDamero(fuente.texto).then((r) => {
      componer.disabled = false;
      if (!r.ok) { estado.textContent = r.error; return; }
      const letras = r.damero.patron.replace(/#/g, '');
      const entradas = new Array(letras.length).fill('');
      for (const i of r.damero.dadas) entradas[i] = letras[i];
      const d: Damero = {
        ...r.damero, ...fuente, id: ID_DAMERO + Date.now().toString(36), creado: Date.now(), entradas,
        ...(contrarreloj.marcada() ? { contrarreloj: nuevoContrarreloj('damero') } : {}),
      };
      guardarDamero(d);
      if (!propio) { usados.add(claveDe(fuente.texto)); anotarTextosUsados(usados); }
      nav.abrir(d.id);
    }).catch(() => { componer.disabled = false; estado.textContent = 'Error al componer el damero.'; });
  };
  nuevo.append(plegable, contrarreloj.elemento, componer, estado);
  vista.append(nuevo);

  const guardados = listarDameros();
  if (guardados.length) {
    const sec = el('section', 'tarjeta');
    sec.append(el('h2', '', 'Mis dameros'));
    const lista = el('ul', 'lista');
    for (const r of guardados) {
      const li = el('li');
      const b = el('button', 'partida');
      const fecha = new Date(r.creado).toLocaleDateString('es', { day: 'numeric', month: 'short' });
      b.append(
        el('span', 'partida-titulo', r.titulo || (r.terminado && r.autor ? r.autor : `Damero de ${r.letras} letras`)),
        el('span', 'partida-detalle', r.terminado ? `Terminado${textoTiempo(r)} · ${fecha}` : `${Math.round(r.progreso * 100)} % · ${fecha}`),
      );
      b.onclick = () => nav.abrir(r.id);
      const x = el('button', 'borrar', '✕');
      x.setAttribute('aria-label', 'Borrar damero');
      x.onclick = () => {
        if (confirm('¿Borrar este damero? No se puede deshacer.')) { borrarDamero(r.id); mostrarDameros(app, nav); }
      };
      li.append(b, x);
      lista.append(li);
    }
    sec.append(lista);
    vista.append(sec);
  }
  vista.append(el('p', 'pie', 'Citas de Wikiquote en español y definiciones basadas en el Wikcionario (CC BY-SA).'));
  app.append(vista);
}
