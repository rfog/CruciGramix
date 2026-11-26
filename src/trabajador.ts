// Web Worker: carga el léxico una vez y compone crucigramas sin bloquear la interfaz.
import { crearDiccionario, generarMejor, palabrasDe } from './generador.mjs';
import { generarConPropias } from './propias.mjs';
import { generarSopa } from './sopa.mjs';
import { generarDamero, patronDe } from './damero.mjs';
import type { PeticionDamero, PeticionGenerar, PeticionPistas, PeticionSopa, RespuestaDamero, RespuestaGenerar, RespuestaSopa, Sentido } from './tipos';

type Entrada = [palabra: string, frecuencia: number, tipo: 'D' | 'F' | 'S', pistas: string[], grafia?: string];

let lexico: Entrada[] | null = null;
let pistas = new Map<string, string[]>();
const diccionarios = new Map<number, unknown>(); // por longitud máxima de palabra

async function cargar(url: string) {
  if (lexico) return;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`No se pudo cargar el léxico (HTTP ${r.status})`);
  lexico = (await r.json()).palabras as Entrada[];
  pistas = new Map(lexico.map((e) => [e[0], e[3]]));
}

// Las palabras propias se añaden al diccionario aunque no estén en el léxico; ese diccionario
// es de un solo uso y no se guarda.
function diccionario(longitudMax: number, propias: string[] = []) {
  let d = propias.length ? undefined : diccionarios.get(longitudMax);
  if (!d) {
    // Peso: crece con la frecuencia de uso. Las formas flexivas y las siglas pesan menos, y
    // las palabras de 2 y 3 letras solo entran si tienen pista propia.
    const entradas: [string, number][] = [];
    for (const [p, fr, tipo] of lexico!) {
      if (p.length <= 3 && tipo === 'F') continue;
      if (p.length === 2 && tipo !== 'D') continue;
      const w = Math.log10(fr + 1) ** 2 * (tipo === 'D' ? 1 : tipo === 'S' ? 0.3 : 0.5) * (p.length === 2 ? 0.3 : 1);
      entradas.push([p, w]);
    }
    for (const p of propias) entradas.push([p, 20]);
    d = crearDiccionario(entradas, longitudMax);
    if (!propias.length) diccionarios.set(longitudMax, d);
  }
  return d;
}

const SOPA_MS = 2000;

// Sopa de letras: palabras con definición propia (no formas flexivas), mejor las conocidas.
async function sopa(d: PeticionSopa): Promise<RespuestaSopa> {
  await cargar(d.urlDatos);
  const { filas, columnas, nivel, cuantas, minLetras } = d;
  const maxLetras = Math.min(Math.max(filas, columnas), 12);
  const barajar = <T>(v: T[]) => {
    for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; }
    return v;
  };
  const conocidas: string[] = [], resto: string[] = [];
  const grafia = new Map<string, string>();
  for (const [p, fr, tipo, , w] of lexico!) {
    if (tipo !== 'D' || p.length < minLetras || p.length > maxLetras) continue;
    (fr >= 1500 ? conocidas : resto).push(p);
    if (w) grafia.set(p, w);
  }
  const propias = d.propias ?? [];
  for (const p of propias) grafia.set(p.palabra, p.texto);
  const obligatorias = propias.map((p) => p.palabra);
  // Muchos intentos (hasta SOPA_MS) y se queda con el que mete más palabras. En cada uno, las
  // palabras de hasta cierta longitud van primero: si se piden muchas en poco sitio, las largas
  // lo llenan enseguida. El tope varía alrededor de lo que cabe por palabra.
  const media = (filas * columnas * 0.68) / cuantas;
  const inicio = Date.now();
  type Resultado = NonNullable<ReturnType<typeof generarSopa>>;
  let mejor: Resultado | null = null;
  for (let intento = 0; Date.now() - inicio < SOPA_MS || (!mejor && intento < 200); intento++) {
    const tope = Math.max(minLetras, Math.round(media * (1 + Math.random() * 0.8)));
    const cabe = (p: string) => p.length <= tope;
    const candidatas = [...barajar(conocidas.filter(cabe)), ...barajar(resto.filter(cabe)), ...barajar(conocidas.filter((p) => !cabe(p)))]
      .filter((p) => !obligatorias.includes(p));
    const s = generarSopa({ filas, columnas, nivel, obligatorias, candidatas, cuantas });
    if (s && (!mejor || s.sinSitio.length < mejor.sinSitio.length
      || (s.sinSitio.length === mejor.sinSitio.length && s.palabras.length > mejor.palabras.length))) mejor = s;
    if (mejor && !mejor.sinSitio.length && mejor.palabras.length >= cuantas) break;
  }
  if (mejor) {
    const s = mejor;
    const palabras = (s.palabras as { palabra: string; fila: number; columna: number; df: number; dc: number }[])
      .map((p) => ({ ...p, texto: grafia.get(p.palabra) ?? p.palabra }))
      .sort((a, b) => a.texto.localeCompare(b.texto, 'es'));
    return { ok: true, sopa: { filas, columnas, nivel, letras: s.letras, palabras }, sinSitio: s.sinSitio };
  }
  return { ok: false, error: 'No se ha podido componer la sopa. Prueba con un tamaño mayor o menos palabras.' };
}

// Damero: reparte las letras del texto entre palabras con definición propia.
async function damero(d: PeticionDamero): Promise<RespuestaDamero> {
  await cargar(d.urlDatos);
  const patron = patronDe(d.texto) as string;
  const letras = patron.replace(/#/g, '').length;
  if (letras < 40) return { ok: false, error: 'El texto es demasiado corto: hacen falta al menos 40 letras.' };
  if (letras > 400) return { ok: false, error: 'El texto es demasiado largo: como máximo 400 letras.' };
  const candidatas = lexico!.filter((e) => e[2] === 'D').map((e) => [e[0], e[1]] as [string, number]);
  const r = generarDamero({ patron, palabras: candidatas, tiempoMs: 2500 });
  if (!r) return { ok: false, error: 'No se ha podido componer un damero con ese texto.' };
  const palabras = (r.palabras as { palabra: string; casillas: number[] }[]).map((p) => {
    const ps = pistas.get(p.palabra) ?? ['Definición pendiente'];
    return { ...p, pista: ps[Math.floor(Math.random() * ps.length)] };
  });
  return { ok: true, damero: { patron, palabras, dadas: r.dadas as number[] } };
}

self.onmessage = async (e: MessageEvent<PeticionGenerar | PeticionPistas | PeticionSopa | PeticionDamero>) => {
  const id = e.data.id;
  const enviar = (r: object) => (self as unknown as Worker).postMessage({ id, ...r });
  if (e.data.tipo === 'pistas') {
    const res: Record<string, string[]> = {};
    try {
      await cargar(e.data.urlDatos);
      for (const p of e.data.palabras) res[p] = pistas.get(p) ?? [];
    } catch { /* sin léxico no hay alternativas */ }
    return enviar({ pistas: res });
  }
  if (e.data.tipo === 'damero') {
    try { return enviar(await damero(e.data)); }
    catch (err) { return enviar({ ok: false, error: err instanceof Error ? err.message : String(err) }); }
  }
  if (e.data.tipo === 'sopa') {
    try { return enviar(await sopa(e.data)); }
    catch (err) { return enviar({ ok: false, error: err instanceof Error ? err.message : String(err) }); }
  }
  const { urlDatos, filas, columnas, modo, tiempoMs, semilla } = e.data;
  const responder = (r: RespuestaGenerar) => enviar(r);
  try {
    await cargar(urlDatos);
    const casillas = filas * columnas;
    const propias = e.data.propias ?? [];
    const nombres = propias.map((p) => p.palabra);
    const opciones = {
      filas, columnas, modo, tiempoMs, semilla,
      maxDos: Math.round(casillas * (modo === 'negros' ? 0.04 : 0.1)),
      maxSueltas: modo === 'barras' ? Math.round(casillas * 0.05) : undefined,
    };
    const dic = diccionario(Math.max(filas, columnas), nombres);
    const g = nombres.length ? generarConPropias(dic, opciones, nombres) : generarMejor(dic, opciones);
    if (!g) {
      return responder({
        ok: false,
        error: nombres.length
          ? 'No se ha podido componer un crucigrama con esas palabras. Prueba con menos palabras, más cortas o un tamaño mayor.'
          : 'No se ha encontrado una cuadrícula en el tiempo disponible. Prueba otra vez o con un tamaño menor.',
      });
    }
    const pistaPropia = new Map(propias.filter((p) => p.pista).map((p) => [p.palabra, p.pista!]));
    const azar = () => Math.random();
    const palabras = (palabrasDe(g) as { palabra: string; fila: number; columna: number; sentido: Sentido }[]).map((p) => {
      const dada = pistaPropia.get(p.palabra);
      if (dada) return { ...p, pista: dada };
      const ps = pistas.get(p.palabra) ?? ['Definición pendiente (escríbela en el editor)'];
      return { ...p, pista: ps[Math.floor(azar() * ps.length)] };
    });
    responder({
      ok: true,
      crucigrama: {
        filas, columnas, modo,
        celdas: Array.from(g.celdas as Int8Array),
        barraIzq: Array.from(g.barraIzq as Uint8Array),
        barraSup: Array.from(g.barraSup as Uint8Array),
        palabras,
      },
    });
  } catch (err) {
    responder({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
