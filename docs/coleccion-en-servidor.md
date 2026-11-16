# Colección de crucigramas generados en un servidor

Idea anotada el 10-11-2026. **Opción A implementada el 11-11-2026** (ver «Lo hecho» al final).
La B queda como posible ampliación.

## La idea

Hoy el crucigrama se compone en el móvil, y el tamaño (hasta 13×13) y la calidad están
limitados por lo que el usuario está dispuesto a esperar (4 a 18 segundos). Si la composición
se hace en un equipo sin límite de tiempo, se puede tener una colección de crucigramas ya
hechos que la app descarga bajo pedido, y llevar la cuenta de los resueltos.

## Viabilidad

Es viable y aprovecha lo que hay: el generador (`src/generador.mjs`) es JavaScript sin
dependencias del navegador y ya funciona en Node (`tools/generar.mjs`). El formato guardado
(`Crucigrama` en `src/tipos.ts`) sirve tal cual como formato de intercambio.

## Qué se gana con más tiempo

- Tamaños mayores: 15×15, 17×17 y probablemente más. Referencia actual en 15-20 s:
  10×10 con 11-12 % de negras, 13×13 con 14,8 %, 15×15 con 16,4 %.
- Menos casillas negras y menos palabras de dos letras en los tamaños actuales.
- Vocabulario más exigente: frecuencia mínima más alta, sin palabras raras o extranjeras.
- Modo barras en tamaños grandes, que hoy no llega a tiempo en 12×12 y 13×13.
- Filtros de calidad imposibles en el móvil: descartar crucigramas con palabras sin pista de
  la IA, evitar que se repitan palabras entre crucigramas de la colección, estimar dificultad.

Cautela: en las pruebas, muchos reinicios cortos rindieron más que una búsqueda larga. Más
tiempo significa más reinicios (repartibles entre núcleos), no una búsqueda más profunda, y el
beneficio se irá agotando. Hay que medir cuánto mejora de 20 s a 5 min y a 1 h antes de decidir
los tiempos.

## Opciones

### A. Colección estática (sin servidor en marcha)

Un script genera N crucigramas a archivos JSON más un índice, y se publican junto a la app
como archivos estáticos. La app baja el índice, ofrece los no resueltos y apunta los resueltos
en el propio dispositivo. Una tarea programada repone la colección.

- A favor: lo más simple; sin proceso que mantener; funciona sin conexión con lo ya bajado.
- En contra: los resueltos son por dispositivo; no se comparten entre el móvil y la tableta.

### B. Servidor con reserva

Un servicio pequeño en Node mantiene una reserva (por ejemplo 10 por tamaño y modo), la repone
en segundo plano y responde a «dame uno que no haya hecho». Guarda los resueltos por usuario.

- A favor: resueltos y progreso sincronizados entre dispositivos; reposición automática.
- En contra: un equipo siempre encendido y accesible (el NAS, por la VPN), identificación de
  usuario o dispositivo, y más cosas que mantener.

### C. Mixta (recomendada)

Mantener la composición en el móvil para lo rápido y para las palabras propias, y añadir la
colección para los grandes y cuidados. Empezar por A; pasar a B solo si hace falta sincronizar
los resueltos entre dispositivos, que es lo único que A no da.

## Decisiones pendientes

- Dónde se ejecuta la generación (PC, NAS) y dónde se publica.
- Si los resueltos deben sincronizarse entre dispositivos.
- Tamaños y modos de la colección, y cuántos de cada uno.
- Si el progreso a medias de un crucigrama también se guarda fuera del dispositivo.

## Lo hecho (11-11-2026)

Decidido: opción A; se genera en el PC; se publica en `public/coleccion/` dentro de la app;
los resueltos se apuntan en el dispositivo, sin sincronizar; cada tanda es de un solo tamaño y
modo (para otro, otra tanda).

- `tools/coleccion.mjs`: compone en paralelo y añade a la colección (`indice.json` más un JSON
  por crucigrama). Usa el paquete `public/datos/lexico.json`, así que las pistas son las de la
  app. Las palabras de 4 letras o más ya usadas pesan un 5 %, para que no se repitan entre
  crucigramas; los que se componen a la vez no se ven entre sí y pueden repetir alguna.
- App: tarjeta «Colección» en el inicio (solo si hay colección) y pantalla con filtro por
  tamaño y modo, «Ocultar los resueltos» y botón PDF en cada crucigrama. Al abrir uno se copia
  como partida (`col-<id>`); los resueltos se guardan aparte y no se pierden al borrarla.
- El service worker pide el índice a la red primero, para que se vean los crucigramas nuevos.

## Medición del tiempo (11-11-2026)

15×15 con negras, 14 crucigramas por tiempo compuestos a la vez en un Ryzen 9 8945HS (8 núcleos,
16 hilos, así que cada uno tiene medio núcleo). Media y rango:

| Tiempo | % negras | De 2 letras | Long. media | Frec. mediana | Reintentos |
|---|---|---|---|---|---|
| 20 s | 16,9 (16,0-18,2) | 8,8 | 4,82 | 2189 | 17 |
| 1 min | 16,9 (16,0-19,1) | 8,7 | 4,75 | 2571 | 3 |
| 5 min | 16,0 (15,1-17,8) | 8,4 | 4,91 | 2400 | 1 |
| 20 min | 15,1 (14,2-16,4) | 8,7 | 4,98 | 1998 | 0 |
| 1 h | 15,0 (14,7-15,6) | 8,4 | 4,94 | 2327 | 0 |

(Reintentos: veces que no se encontró ninguna cuadrícula en el tiempo dado y se empezó de nuevo.)

- Cada cuadruplicar el tiempo quita unas dos negras hasta los 20 min; de 20 min a 1 h, nada.
- Las palabras de 2 letras no cambian: las fija su cupo.
- La frecuencia de las palabras no empeora de forma clara (lo de 20 min fue ruido).
- Con menos crucigramas a la vez se llega antes: 4 a la vez con 1 min dieron 15,6-16,4 %.

Decisión: 5 min por defecto y tope de 20 min en `tools/coleccion.mjs`.
