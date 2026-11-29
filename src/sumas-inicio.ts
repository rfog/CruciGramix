// Pantalla de sumsudokus: la colección compuesta en el PC (tools/coleccion-sumas.mjs) y
// publicada en sumas/indice.json. Al abrir uno se copia como un sudoku más (id «sumas-<id>»);
// los resueltos se comparten entre dispositivos cuando hay servicio (ver compartido.ts).
import { cargarSudoku, guardarSudoku, ID_SUMAS } from './almacen';
import { resueltos, sincronizar } from './compartido';
import { exportarDocumento } from './exportar';
import { casillaContrarreloj, formatoTiempo, nuevoContrarreloj, SUMAS_INICIAL, textoTiempo, tiempoResumen } from './reloj';
import type { Sudoku } from './tipos';

type NivelSumas = 'facil' | 'medio';
export interface EntradaSumas {
  id: string;
  n: number;
  nivel: NivelSumas;
  generado: string;
  /** 81 cifras: el número puesto o 0. */
  pistas: string;
  solucion: string;
  jaulas: number[][];
}

const NIVELES: [NivelSumas, string, string][] = [
  ['facil', 'Fácil', 'Jaulas de hasta 3 casillas y 8 números puestos: basta con las combinaciones de cada jaula y buscar la única casilla posible.'],
  ['medio', 'Medio', 'Jaulas mayores y 4 números puestos: además hay que usar la regla del 45 (lo que les falta a una fila, columna o caja).'],
];
const CLAVE_GRUPO = 'crucigramix.sumas.grupo', CLAVE_OCULTAR = 'crucigramix.sumas.ocultar';

const url = (ruta: string) => new URL(`sumas/${ruta}`, document.baseURI).href;

export async function cargarSumas(): Promise<EntradaSumas[] | null> {
  try {
    const r = await fetch(url('indice.json'), { cache: 'no-cache' });
    if (!r.ok) return null;
    const j = await r.json();
    return Array.isArray(j.sumas) ? (j.sumas as EntradaSumas[]) : null;
  } catch { return null; }
}

const tituloDe = (e: EntradaSumas) => `Sumsudoku nº ${e.n}`;
const cifras = (t: string) => [...t].map(Number);

/** La partida guardada si ya se empezó; si no, una nueva a partir de la colección. */
function partida(e: EntradaSumas, contrarreloj: boolean): Sudoku {
  const guardada = cargarSudoku(ID_SUMAS + e.id);
  if (guardada) return guardada;
  const pistas = cifras(e.pistas);
  return {
    id: ID_SUMAS + e.id, creado: Date.now(), titulo: tituloDe(e), nivel: e.nivel,
    pistas, solucion: cifras(e.solucion), jaulas: e.jaulas, entradas: pistas.slice(), notas: new Array(81).fill(0),
    ...(contrarreloj ? { contrarreloj: nuevoContrarreloj('sudoku', SUMAS_INICIAL[e.nivel]) } : {}),
  };
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

export function mostrarSumas(app: HTMLElement, nav: { volver: () => void; abrir: (id: string) => void }) {
  app.replaceChildren();
  const vista = el('main', 'inicio coleccion');
  const cabecera = el('header', 'cabecera');
  const atras = el('button', 'icono', '‹');
  atras.setAttribute('aria-label', 'Volver');
  atras.onclick = nav.volver;
  cabecera.append(atras, el('h1', '', 'Sumsudokus'), el('span', 'icono'));

  const explica = el('section', 'tarjeta');
  explica.append(
    el('h2', '', 'Cómo se juega'),
    el('p', 'ayuda-coleccion', 'Como un sudoku, y además cada jaula (el recuadro de color) suma el número de su esquina, sin repetir números dentro de ella.'),
  );
  const { facil, medio } = SUMAS_INICIAL;
  const contrarreloj = casillaContrarreloj('sudoku',
    `Empiezas con ${formatoTiempo(facil * 1000)} en fácil o ${formatoTiempo(medio * 1000)} en medio, y cada fila, columna o caja que completes suma 18 s. ` +
    'Se aplica a los que empieces a partir de ahora.');
  explica.append(contrarreloj.elemento);

  const tarjeta = el('section', 'tarjeta');
  const estado = el('p', 'estado', 'Cargando la colección…');
  estado.setAttribute('role', 'status');
  tarjeta.append(estado);
  vista.append(cabecera, explica, tarjeta);
  app.append(vista);

  cargarSumas().then((indice) => {
    if (!indice?.length) { estado.textContent = 'No hay ningún sumsudoku publicado.'; return; }
    let hechos = resueltos('sumas');
    let grupo = localStorage.getItem(CLAVE_GRUPO) ?? 'facil';
    if (!NIVELES.some(([v]) => v === grupo)) grupo = 'facil';
    let ocultar = localStorage.getItem(CLAVE_OCULTAR) === '1';

    const filtros = el('div', 'opciones');
    const ayuda = el('p', 'ayuda');
    const verResueltos = el('label', 'casilla-opcion');
    const marca = el('input');
    marca.type = 'checkbox';
    marca.checked = ocultar;
    marca.onchange = () => { ocultar = marca.checked; localStorage.setItem(CLAVE_OCULTAR, ocultar ? '1' : '0'); pintar(); };
    verResueltos.append(marca, ' Ocultar los resueltos');
    const lista = el('ul', 'lista');

    function pintar() {
      filtros.replaceChildren();
      for (const [v, texto] of NIVELES) {
        const total = indice!.filter((e) => e.nivel === v);
        const b = el('button', 'chip', `${texto} (${total.filter((e) => !hechos.has(e.id)).length}/${total.length})`);
        b.setAttribute('aria-pressed', String(v === grupo));
        b.onclick = () => { grupo = v; localStorage.setItem(CLAVE_GRUPO, v); pintar(); };
        filtros.append(b);
      }
      ayuda.textContent = NIVELES.find(([v]) => v === grupo)![2];
      lista.replaceChildren();
      const visibles = indice!.filter((e) => e.nivel === grupo && !(ocultar && hechos.has(e.id)));
      for (const e of visibles) {
        const li = el('li');
        const b = el('button', 'partida');
        const p = cargarSudoku(ID_SUMAS + e.id);
        const libres = [...e.pistas].filter((x) => x === '0').length;
        const progreso = p ? p.entradas.filter((x, i) => x && !p.pistas[i]).length / Math.max(1, libres) : 0;
        const situacion = hechos.has(e.id) ? `Resuelto${p ? textoTiempo(tiempoResumen(p)) : ''} ✓` : p ? `${Math.round(progreso * 100)} %` : 'Nuevo';
        b.append(el('span', 'partida-titulo', tituloDe(e)), el('span', 'partida-detalle', `${e.jaulas.length} jaulas · ${situacion}`));
        b.onclick = () => {
          const s = partida(e, contrarreloj.marcada());
          if (!cargarSudoku(s.id)) guardarSudoku(s);
          nav.abrir(s.id);
        };
        const pdf = el('button', 'accion', 'PDF');
        pdf.setAttribute('aria-label', `Descargar en PDF el nº ${e.n}`);
        pdf.onclick = () => {
          const s = partida(e, false);
          exportarDocumento({
            nombre: `sumsudoku-${e.n}`,
            crear: async (solucion) => (await import('./sudoku-pdf')).crearPdfSudoku(s, { solucion }).output('blob'),
          }, vista);
        };
        li.append(b, pdf);
        lista.append(li);
      }
      estado.textContent = visibles.length ? '' : 'No queda ninguno por resolver en este nivel.';
    }
    tarjeta.replaceChildren(filtros, ayuda, verResueltos, lista, estado);
    pintar();
    // Lo resuelto en otros dispositivos.
    sincronizar().then((nuevos) => { if (nuevos) { hechos = resueltos('sumas'); pintar(); } });
  });
}
