import './estilos.css';
import { mostrarMenu } from './menu';
import { mostrarInicio } from './inicio';
import { mostrarResolver } from './resolver';
import { mostrarEditor } from './editor';
import { cargar, cargarDamero, cargarSopa, cargarSudoku, ID_DAMERO, ID_SOPA, ID_SUDOKU, ID_SUMAS, PREFIJO_COLECCION } from './almacen';
import { mostrarSumas } from './sumas-inicio';
import { mostrarSudokus } from './sudoku-inicio';
import { mostrarSudoku } from './sudoku-resolver';
import { mostrarColeccion } from './coleccion';
import { mostrarSopas } from './sopa-inicio';
import { mostrarSopa } from './sopa-resolver';
import { mostrarDameros } from './damero-inicio';
import { mostrarDamero } from './damero-resolver';

const app = document.getElementById('app')!;

function irMenu() {
  history.replaceState(null, '', '#');
  mostrarMenu(app, { crucigramas: irInicio, sopas: irSopas, dameros: irDameros, sudokus: irSudokus, sumas: irSumas });
}

function irInicio() {
  history.replaceState(null, '', '#crucigramas');
  mostrarInicio(app, irResolver, irColeccion, irMenu);
}

function irColeccion() {
  history.replaceState(null, '', '#coleccion');
  mostrarColeccion(app, { volver: irInicio, abrir: irResolver });
}

function irResolver(id: string) {
  const c = cargar(id);
  if (!c) return irInicio();
  history.replaceState(null, '', '#' + id);
  // Los de la colección vuelven a la colección.
  const volver = id.startsWith(PREFIJO_COLECCION) ? irColeccion : irInicio;
  mostrarResolver(app, c, { volver, editar: () => irEditor(id) });
}

function irEditor(id: string) {
  const c = cargar(id);
  if (!c) return irInicio();
  mostrarEditor(app, c, () => irResolver(id));
}

function irSopas() {
  history.replaceState(null, '', '#sopas');
  mostrarSopas(app, { volver: irMenu, abrir: irSopa });
}

function irSopa(id: string) {
  const s = cargarSopa(id);
  if (!s) return irSopas();
  history.replaceState(null, '', '#' + id);
  mostrarSopa(app, s, { volver: irSopas });
}

function irDameros() {
  history.replaceState(null, '', '#dameros');
  mostrarDameros(app, { volver: irMenu, abrir: irDamero });
}

function irDamero(id: string) {
  const d = cargarDamero(id);
  if (!d) return irDameros();
  history.replaceState(null, '', '#' + id);
  mostrarDamero(app, d, { volver: irDameros });
}

function irSudokus() {
  history.replaceState(null, '', '#sudokus');
  mostrarSudokus(app, { volver: irMenu, abrir: irSudoku });
}

function irSudoku(id: string) {
  const s = cargarSudoku(id);
  if (!s) return id.startsWith(ID_SUMAS) ? irSumas() : irSudokus();
  history.replaceState(null, '', '#' + id);
  // Los sumsudokus vuelven a su colección.
  mostrarSudoku(app, s, { volver: id.startsWith(ID_SUMAS) ? irSumas : irSudokus });
}

function irSumas() {
  history.replaceState(null, '', '#sumas');
  mostrarSumas(app, { volver: irMenu, abrir: irSudoku });
}

// Al recargar se vuelve a la pantalla (o al pasatiempo) que estaba abierta.
const inicial = location.hash.slice(1);
if (!inicial) irMenu();
else if (inicial === 'crucigramas') irInicio();
else if (inicial === 'coleccion') irColeccion();
else if (inicial === 'sopas') irSopas();
else if (inicial === 'dameros') irDameros();
else if (inicial === 'sudokus') irSudokus();
else if (inicial === 'sumas') irSumas();
else if (inicial.startsWith(ID_SUDOKU) || inicial.startsWith(ID_SUMAS)) irSudoku(inicial);
else if (inicial.startsWith(ID_SOPA)) irSopa(inicial);
else if (inicial.startsWith(ID_DAMERO)) irDamero(inicial);
else irResolver(inicial);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* sin modo sin conexión */ });
}
