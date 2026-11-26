// Reloj de los pasatiempos.
//
// Toda partida apunta su tiempo activo (`tiempo`, en milisegundos): se para al terminar, al salir
// de la pantalla y mientras la pestaña o la app no se ven (otra pestaña, móvil bloqueado), y sigue
// donde lo dejó al volver. Sin contrarreloj no se enseña mientras se juega, salvo que se pida en
// el menú; sale al terminar y en la lista de partidas.
//
// Con contrarreloj (se elige al crear la partida) se empieza con un tiempo y cada palabra
// completada por uno mismo (no las reveladas) suma unos segundos según su longitud. Si se acaba,
// se avisa y se puede seguir jugando: el reloj cuenta en rojo el tiempo de más, y lo que se
// complete sigue sumando, así que se puede volver a positivo. Cuenta cómo se termina.

import type { Contrarreloj } from './tipos';

export type TipoReloj = 'crucigrama' | 'sopa' | 'damero' | 'sudoku';

/** Tiempo inicial y premio por letra de cada palabra completada, en segundos. */
export const CONTRARRELOJ: Record<TipoReloj, { inicial: number; porLetra: number }> = {
  crucigrama: { inicial: 120, porLetra: 5 },
  sopa: { inicial: 23, porLetra: 4 },
  damero: { inicial: 90, porLetra: 6 },
  // En el sudoku, la «palabra» es cada fila, columna o caja completa (9 casillas): 18 s.
  // El tiempo inicial depende del nivel (ver SUDOKU_INICIAL).
  sudoku: { inicial: 300, porLetra: 2 },
};

/** Tiempo inicial del sudoku según el nivel, en segundos. */
export const SUDOKU_INICIAL = { facil: 180, medio: 300, dificil: 480 };
/** Ídem en los sumsudokus, que llevan más cuentas. */
export const SUMAS_INICIAL = { facil: 300, medio: 480 };

/** `inicial` (en segundos) sustituye al tiempo inicial del tipo; se guarda para «Empezar de nuevo». */
export function nuevoContrarreloj(tipo: TipoReloj, inicial?: number): Contrarreloj {
  const ms = (inicial ?? CONTRARRELOJ[tipo].inicial) * 1000;
  return { limite: ms, premiadas: [], ...(inicial ? { inicial: ms } : {}) };
}

const GUARDAR_CADA_MS = 15_000;

/** 75 s -> «1:15»; 3725 s -> «1:02:05». */
export function formatoTiempo(ms: number): string {
  const s = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Lo que se apunta del reloj en el resumen de la partida (para las listas). */
export interface TiempoResumen {
  tiempo?: number;
  /** Solo con contrarreloj: si se acabó el tiempo. */
  fueraDeTiempo?: boolean;
}

export function tiempoResumen(p: { tiempo?: number; contrarreloj?: Contrarreloj }): TiempoResumen {
  return { tiempo: p.tiempo || undefined, fueraDeTiempo: p.contrarreloj ? !!p.contrarreloj.agotado : undefined };
}

/** Para las listas: « en 12:34», y con contrarreloj, si se hizo a tiempo. Vacío si no hay tiempo. */
export function textoTiempo(r: TiempoResumen): string {
  if (!r.tiempo) return '';
  const t = ` en ${formatoTiempo(r.tiempo)}`;
  return r.fueraDeTiempo === undefined ? t : `${t} ${r.fueraDeTiempo ? '(fuera de tiempo)' : '(a tiempo)'}`;
}

const claveVer = (tipo: TipoReloj) => `crucigramix.reloj.${tipo}`;

/** Casilla «Contrarreloj» para las pantallas de crear partida; recuerda la última elección. */
export function casillaContrarreloj(tipo: TipoReloj, textoAyuda?: string): { elemento: HTMLElement; marcada: () => boolean } {
  const clave = `crucigramix.contrarreloj.${tipo}`;
  const etiqueta = document.createElement('label');
  etiqueta.className = 'casilla-opcion';
  const marca = document.createElement('input');
  marca.type = 'checkbox';
  try { marca.checked = localStorage.getItem(clave) === '1'; } catch { /* sin almacenamiento */ }
  marca.onchange = () => { try { localStorage.setItem(clave, marca.checked ? '1' : '0'); } catch { /* idem */ } };
  const { inicial, porLetra } = CONTRARRELOJ[tipo];
  const texto = document.createElement('span');
  texto.append('Contrarreloj');
  const ayuda = document.createElement('small');
  ayuda.className = 'casilla-ayuda';
  ayuda.textContent = textoAyuda ?? `Empiezas con ${formatoTiempo(inicial * 1000)} y cada palabra que completes suma ${porLetra} s por letra. Si se acaba, puedes seguir y recuperarlo.`;
  texto.append(ayuda);
  etiqueta.append(marca, texto);
  return { elemento: etiqueta, marcada: () => marca.checked };
}

export interface Reloj {
  /** Elemento para la cabecera. */
  elemento: HTMLElement;
  /** Hay que llamarlo cuando cambie `terminado`, antes de guardar: así el tiempo final es exacto. */
  sincronizar(): void;
  /** Tiempo jugado, ya formateado. */
  texto(): string;
  /** Contrarreloj: suma el premio por la palabra `k` si aún no lo tenía. Devuelve los segundos ganados (0 si nada). */
  premiar(k: number, letras: number): number;
  /** Vuelve a empezar: tiempo a cero y, si es contrarreloj, el tiempo inicial. */
  reiniciar(): void;
  /** Sin contrarreloj: muestra u oculta el tiempo y lo recuerda para este tipo de pasatiempo. */
  alternar(): void;
  visible(): boolean;
  /** Al salir de la pantalla: acumula, guarda y suelta los temporizadores. */
  detener(): void;
}

export function crearReloj(
  partida: { tiempo?: number; terminado?: boolean; contrarreloj?: Contrarreloj },
  tipo: TipoReloj,
  op: { guardar: () => void; alAgotarse?: () => void },
): Reloj {
  const elemento = document.createElement('span');
  elemento.className = 'reloj';
  let mostrar = false;
  try { mostrar = localStorage.getItem(claveVer(tipo)) === '1'; } catch { /* sin almacenamiento */ }
  let desde = 0; // momento desde el que se está contando; 0 = parado
  let guardado = Date.now();
  const cr = partida.contrarreloj;

  const total = () => (partida.tiempo ?? 0) + (desde ? Date.now() - desde : 0);
  const acumular = () => {
    if (!desde) return;
    const ahora = Date.now();
    partida.tiempo = (partida.tiempo ?? 0) + (ahora - desde);
    desde = ahora;
  };
  const debeContar = () => !partida.terminado && document.visibilityState === 'visible';
  const pintar = () => {
    const t = total();
    if (cr) {
      const queda = cr.limite - t;
      if (queda <= 0 && !cr.agotado && !partida.terminado) {
        cr.agotado = true;
        acumular();
        op.guardar();
        window.setTimeout(() => op.alAgotarse?.(), 0); // la pantalla puede no estar montada aún
      } else if (queda > 0 && cr.agotado) {
        cr.agotado = false; // lo ganado después del 0 lo ha devuelto a positivo
      }
      elemento.hidden = false;
      elemento.textContent = cr.agotado ? `+${formatoTiempo(t - cr.limite)}` : formatoTiempo(queda + 999); // redondeo hacia arriba
      elemento.classList.toggle('agotado', !!cr.agotado);
      elemento.classList.toggle('apurado', !cr.agotado && queda < 30_000);
      elemento.setAttribute('aria-label', cr.agotado ? 'Tiempo de más' : 'Tiempo que queda');
    } else {
      elemento.hidden = !mostrar;
      elemento.textContent = formatoTiempo(t);
      elemento.setAttribute('aria-label', 'Tiempo jugado');
    }
    elemento.classList.toggle('parado', !!partida.terminado);
  };
  const sincronizar = () => {
    if (desde && !debeContar()) { acumular(); desde = 0; }
    else if (!desde && debeContar()) desde = Date.now();
    pintar();
  };

  const tic = () => {
    if (!elemento.isConnected) { detener(); return; } // se salió de la pantalla sin pasar por detener()
    sincronizar();
    if (desde && Date.now() - guardado > GUARDAR_CADA_MS) { acumular(); op.guardar(); guardado = Date.now(); }
  };
  const alCambiarVisibilidad = () => {
    const contaba = !!desde;
    sincronizar();
    if (contaba && !desde) { op.guardar(); guardado = Date.now(); }
  };
  // Cada medio segundo, para que el segundo mostrado no se quede atrás.
  const intervalo = window.setInterval(tic, 500);
  document.addEventListener('visibilitychange', alCambiarVisibilidad);
  let detenido = false;

  function detener() {
    if (detenido) return;
    detenido = true;
    window.clearInterval(intervalo);
    document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    if (desde) { acumular(); desde = 0; op.guardar(); }
  }

  sincronizar();
  return {
    elemento,
    sincronizar,
    texto: () => formatoTiempo(total()),
    premiar(k, letras) {
      if (!cr || cr.premiadas.includes(k)) return 0; // también en negativo: puede volver a positivo
      cr.premiadas.push(k);
      const s = letras * CONTRARRELOJ[tipo].porLetra;
      cr.limite += s * 1000;
      pintar();
      return s;
    },
    reiniciar() {
      partida.tiempo = 0;
      desde = 0;
      if (cr) Object.assign(cr, nuevoContrarreloj(tipo, cr.inicial ? cr.inicial / 1000 : undefined), { agotado: false });
      sincronizar();
    },
    alternar() {
      mostrar = !mostrar;
      try { localStorage.setItem(claveVer(tipo), mostrar ? '1' : '0'); } catch { /* sin almacenamiento */ }
      pintar();
    },
    visible: () => !!cr || mostrar,
    detener,
  };
}
