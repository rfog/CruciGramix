// Hoja de créditos y licencias: la atribución que piden las licencias de los datos (CC BY-SA 4.0).
// El detalle completo está en ATRIBUCIONES.md y LICENSE-DATOS.md, en el repositorio.

const CC = 'https://creativecommons.org/licenses/by-sa/4.0/deed.es';

const FUENTES: { nombre: string; url: string; texto: string }[] = [
  { nombre: 'Wikcionario en español', url: 'https://es.wiktionary.org/', texto: 'Palabras y acepciones, base de todas las definiciones. Contribuidores del Wikcionario, a través de kaikki.org (wiktextract).' },
  { nombre: 'Definiciones redactadas por IA', url: 'https://huggingface.co/openai/gpt-oss-120b', texto: 'La mayoría las redactaron los modelos gpt-oss-120b y Gemma 4 a partir de las acepciones del Wikcionario. Puede haber alguna inexacta.' },
  { nombre: 'FrequencyWords', url: 'https://github.com/hermitdave/FrequencyWords', texto: 'Frecuencias de uso de las palabras. Hermit Dave, a partir de OpenSubtitles.' },
  { nombre: 'Wikiquote en español', url: 'https://es.wikiquote.org/', texto: 'Citas de los dameros, de autores fallecidos hace más de 80 años. Contribuidores de Wikiquote.' },
];

export function mostrarCreditos(donde: HTMLElement) {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase = '', texto = '') => {
    const e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto) e.textContent = texto;
    return e;
  };
  const dlg = el('dialog', 'hoja creditos');
  dlg.append(el('h3', '', 'Créditos y licencias'));
  const enlace = (texto: string, url: string) => {
    const a = el('a', '', texto);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  };
  const intro = el('p');
  intro.append('Los datos se publican con la licencia ', enlace('CC BY-SA 4.0', CC), ', la misma que sus fuentes:');
  dlg.append(intro);
  const lista = el('ul');
  for (const f of FUENTES) {
    const li = el('li');
    li.append(enlace(f.nombre, f.url), el('span', '', f.texto));
    lista.append(li);
  }
  dlg.append(lista);
  dlg.append(el('p', '', 'El código es software libre con licencia MIT. Exporta a PDF con jsPDF (MIT).'));
  const cerrar = el('button', 'opcion cerrar', 'Cerrar');
  cerrar.onclick = () => dlg.close();
  dlg.append(cerrar);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => dlg.remove());
  donde.append(dlg);
  dlg.showModal();
}
