# Atribuciones

CruciGramix se apoya en el trabajo de mucha gente. Estos son los orígenes de sus datos y de las bibliotecas que usa.

## Datos

### Wikcionario en español — palabras y acepciones

- **Qué se usa**: la lista de palabras, sus categorías y sus acepciones, que son la base de todas las pistas. Cuando una palabra no tiene pista redactada, la pista es su acepción recortada.
- **Autoría**: [contribuidores del Wikcionario en español](https://es.wiktionary.org/).
- **Obtenido de**: el volcado de [kaikki.org](https://kaikki.org/eswiktionary/), extraído con [wiktextract](https://github.com/tatuylonen/wiktextract) (Tatu Ylonen).
- **Licencia**: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es) (el Wikcionario se publica también bajo GFDL).
- **Cambios**: se filtran las palabras, se recortan y se reescriben las acepciones.

### Pistas redactadas por modelos de lenguaje

- **Qué son**: la mayoría de las pistas (`data/pistas.jsonl`) las redactó un modelo de lenguaje ejecutado en local, reformulando como pista de crucigrama cada acepción del Wikcionario. Son, por tanto, obra derivada del Wikcionario y llevan su misma licencia.
- **Modelos**: [gpt-oss-120b](https://huggingface.co/openai/gpt-oss-120b) (OpenAI) para la mayoría y [Gemma 4 26B A4B](https://huggingface.co/google/gemma-4-26B-A4B-it) (Google) para repasar las que fallaron. Ambos con licencia Apache 2.0, que no pone condiciones al texto generado.
- **Aviso**: se revisaron con filtros automáticos, no una a una. Puede haber pistas inexactas; las correcciones son bienvenidas.

### Frecuencias de uso — FrequencyWords

- **Qué se usa**: la frecuencia de cada palabra, para preferir las conocidas.
- **Autoría**: Hermit Dave, [FrequencyWords](https://github.com/hermitdave/FrequencyWords), lista de 2018 para el español, obtenida de los subtítulos de [OpenSubtitles](https://www.opensubtitles.org/).
- **Licencia**: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es) para los datos.

### Wikiquote en español — citas de los dameros

- **Qué se usa**: citas de autores fallecidos hace más de 80 años, de la sección de citas propias de cada autor.
- **Autoría**: [contribuidores de Wikiquote en español](https://es.wikiquote.org/). Cada cita lleva en la app el nombre de su autor.
- **Obtenido de**: el volcado de [Wikimedia](https://dumps.wikimedia.org/eswikiquote/).
- **Licencia**: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es) para la recopilación. Los textos originales son de dominio público por la fecha de fallecimiento de sus autores; algunas citas son traducciones al español, que Wikiquote publica con esa misma licencia.

## Bibliotecas

| Biblioteca | Para qué | Licencia |
|---|---|---|
| [jsPDF](https://github.com/parallax/jsPDF) | Exportar a PDF | MIT |
| [html2canvas](https://github.com/niklasvh/html2canvas) | Dependencia de jsPDF | MIT |
| [DOMPurify](https://github.com/cure53/DOMPurify) | Dependencia de jsPDF | Apache 2.0 o MPL 2.0 |
| canvg, core-js, fflate, fast-png, pako y otras menores | Dependencias de jsPDF | MIT (pako: MIT y Zlib) |
| [Vite](https://vite.dev/) y [TypeScript](https://www.typescriptlang.org/) | Compilar (solo en desarrollo) | MIT y Apache 2.0 |
| [nginx](https://nginx.org/) | Servir la app en Docker (imagen oficial, no se distribuye) | BSD de 2 cláusulas |
