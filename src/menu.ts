// Menú de entrada: elegir el pasatiempo.
import { listar, listarDameros, listarSopas, listarSudokus } from './almacen';
import { mostrarCreditos } from './creditos';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto) e.textContent = texto;
  return e;
};

export function mostrarMenu(app: HTMLElement, nav: { crucigramas: () => void; sopas: () => void; dameros: () => void; sudokus: () => void; sumas: () => void }) {
  app.replaceChildren();
  const vista = el('main', 'inicio menu');
  vista.append(el('h1', '', 'CruciGramix'));

  const entrada = (nombre: string, detalle: string, aMedias: number, ir: () => void) => {
    const b = el('button', 'tarjeta entrada');
    b.append(el('span', 'entrada-nombre', nombre), el('span', 'entrada-detalle', detalle));
    if (aMedias) b.append(el('span', 'entrada-estado', aMedias === 1 ? '1 a medias' : `${aMedias} a medias`));
    b.onclick = ir;
    return b;
  };
  vista.append(
    entrada('Crucigramas', 'Componer, resolver y la colección', listar().filter((r) => !r.terminado).length, nav.crucigramas),
    entrada('Sopas de letras', 'Componer y resolver rodeando las palabras', listarSopas().filter((r) => !r.terminado).length, nav.sopas),
    entrada('Dameros', 'Un texto escondido que se descubre con definiciones', listarDameros().filter((r) => !r.terminado).length, nav.dameros),
    entrada('Sudokus', 'Tres niveles, siempre resolubles razonando', listarSudokus().filter((r) => !r.terminado).length, nav.sudokus),
    entrada('Sumsudokus', 'Sudokus con jaulas que suman; fácil y medio', listarSudokus(true).filter((r) => !r.terminado).length, nav.sumas),
  );
  const pie = el('p', 'pie', 'Palabras y definiciones basadas en el Wikcionario en español (CC BY-SA 4.0). ');
  const creditos = el('button', 'pie-enlace', 'Créditos y licencias');
  creditos.onclick = () => mostrarCreditos(app);
  pie.append(creditos);
  vista.append(pie);
  app.append(vista);
}
