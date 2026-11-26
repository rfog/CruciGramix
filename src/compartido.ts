// Resueltos de las colecciones (crucigramas y sumsudokus), compartidos entre dispositivos.
//
// Cada dispositivo apunta sus resueltos en su almacén y, si la app se sirve con el servicio de
// deploy/nas/api (docker del NAS), envía todos los suyos (son listas pequeñas) y recibe los de
// los demás: lo resuelto en uno sale resuelto en todos. Sin conexión, o donde no hay servicio
// (alojamiento estático), se queda en el dispositivo y se envía en la siguiente sincronización.

export type ColeccionCompartida = 'crucigramas' | 'sumas';
const CLAVES: Record<ColeccionCompartida, string> = {
  crucigramas: 'crucigramix.coleccion.resueltos',
  sumas: 'crucigramix.sumas.resueltos',
};

const leer = (clave: string, def: unknown) => { try { return JSON.parse(localStorage.getItem(clave) ?? '') ?? def; } catch { return def; } };
const escribir = (clave: string, v: unknown) => { try { localStorage.setItem(clave, JSON.stringify(v)); } catch { /* lleno o bloqueado */ } };

/** Ids resueltos de la colección, en este dispositivo o (tras sincronizar) en cualquiera. */
export function resueltos(c: ColeccionCompartida): Set<string> {
  const v = leer(CLAVES[c], []);
  return new Set(Array.isArray(v) ? v : []);
}

/** Apunta uno como resuelto aquí y lo envía si se puede. */
export function anotarResuelto(c: ColeccionCompartida, id: string): void {
  const r = resueltos(c);
  if (r.has(id)) return;
  r.add(id);
  escribir(CLAVES[c], [...r]);
  // Si ya hay una sincronización en marcha, esta no lo lleva: otra al terminar.
  void (enCurso ? enCurso.then(sincronizar) : sincronizar());
}

let enCurso: Promise<boolean> | null = null;

/**
 * Envía los resueltos de aquí y trae lo resuelto en los demás dispositivos. Devuelve true si ha llegado
 * algún resuelto nuevo (para volver a pintar la lista). Sin servicio o sin red, false.
 */
export function sincronizar(): Promise<boolean> {
  enCurso ??= (async () => {
    try {
      const aqui = { crucigramas: [...resueltos('crucigramas')], sumas: [...resueltos('sumas')] };
      const url = new URL('api/resueltos', document.baseURI).href;
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(aqui), cache: 'no-store' });
      // Sin servicio, el alojamiento puede devolver la página de la app: solo vale JSON.
      if (!r.ok || !(r.headers.get('content-type') ?? '').includes('application/json')) return false;
      const servidor = await r.json();
      let nuevos = false;
      for (const c of Object.keys(CLAVES) as ColeccionCompartida[]) {
        const lista = servidor?.[c];
        if (!Array.isArray(lista)) continue;
        const local = resueltos(c);
        const antes = local.size;
        for (const id of lista) if (typeof id === 'string') local.add(id);
        if (local.size !== antes) { nuevos = true; escribir(CLAVES[c], [...local]); }
      }
      return nuevos;
    } catch { return false; } finally { enCurso = null; }
  })();
  return enCurso;
}
