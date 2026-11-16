// Acceso al Web Worker que tiene el léxico: componer crucigramas y consultar las pistas
// disponibles para una palabra. Un solo worker para toda la app, con el léxico cargado una vez.
import type { Modo, Nivel, PalabraPropia, RespuestaDamero, RespuestaGenerar, RespuestaSopa } from './tipos';

let trabajador: Worker | null = null;
let siguiente = 1;
const pendientes = new Map<number, { ok: (r: any) => void; error: (e: Error) => void }>();

function enviar<T>(mensaje: Record<string, unknown>): Promise<T> {
  if (!trabajador) {
    trabajador = new Worker(new URL('./trabajador.ts', import.meta.url), { type: 'module' });
    trabajador.onmessage = (e: MessageEvent<{ id: number }>) => {
      pendientes.get(e.data.id)?.ok(e.data);
      pendientes.delete(e.data.id);
    };
    trabajador.onerror = () => {
      for (const p of pendientes.values()) p.error(new Error('Error en el motor de crucigramas'));
      pendientes.clear();
      trabajador = null;
    };
  }
  const id = siguiente++;
  return new Promise<T>((ok, error) => {
    pendientes.set(id, { ok, error });
    trabajador!.postMessage({ ...mensaje, id, urlDatos: new URL('datos/lexico.json', document.baseURI).href });
  });
}

export function componer(p: { filas: number; columnas: number; modo: Modo; tiempoMs: number; propias?: PalabraPropia[] }): Promise<RespuestaGenerar> {
  return enviar<RespuestaGenerar>({ tipo: 'generar', ...p, semilla: (Date.now() % 1e9) | 0 });
}

/** Pistas del léxico para cada palabra pedida (lista vacía si no tiene). */
export async function pistasDe(palabras: string[]): Promise<Record<string, string[]>> {
  const r = await enviar<{ pistas: Record<string, string[]> }>({ tipo: 'pistas', palabras });
  return r.pistas;
}

export function componerSopa(p: { filas: number; columnas: number; nivel: Nivel; cuantas: number; minLetras: number; propias?: { palabra: string; texto: string }[] }): Promise<RespuestaSopa> {
  return enviar<RespuestaSopa>({ tipo: 'sopa', ...p });
}

export function componerDamero(texto: string): Promise<RespuestaDamero> {
  return enviar<RespuestaDamero>({ tipo: 'damero', texto });
}
