# Publicar en el repositorio público

El repositorio público no comparte historial con el de trabajo. Se sube desde una rama aparte, `publico`, que tiene su propia historia: cada publicación es un commit nuevo con el contenido del último commit de `main`. Así no salen versiones antiguas de los ficheros, ni mensajes de commit privados, ni el correo personal.

## Cada vez que se quiera publicar

1. Confirmar en `main` lo que se quiera publicar (lo no confirmado no sale).
2. Ver qué cambiará y qué commits lo traen, para redactar el mensaje:

   ```bash
   node tools/publicar.mjs --ver
   ```

3. Publicar y subir:

   ```bash
   node tools/publicar.mjs "Qué cambia, en una línea" --subir
   ```

   Sin `--subir` solo mueve la rama `publico`; después se sube con `git push github publico:main`.

Si `publico` ya tiene el mismo contenido que `main`, no hace nada.

## Antes de publicar: lo prohibido

Si existe `.publico-prohibido` en la raíz (git lo ignora), el guion busca en todos los ficheros de texto cada expresión regular que contenga, una por línea y sin distinguir mayúsculas. Si encuentra alguna, no publica y dice dónde está. Sirve para que no se cuelen nombres de equipos, direcciones de la red de casa, rutas personales o correos:

```
# Nombre del NAS, IP fija, ruta personal
mi-nas
192\.168\.1\.10
C:[\\/]Users[\\/]yo
```

## Configuración (una sola vez)

Se guarda en `.git/config` del repositorio, no se publica:

```bash
git config publico.email 1234567+usuario@users.noreply.github.com
```

```bash
git config publico.remoto github
```

El correo `noreply` está en GitHub › Settings › Emails. El remoto es el del repositorio público (`git remote add github https://github.com/usuario/CruciGramix.git`).

El guion recuerda en `publico.ultimo` el commit de `main` que se publicó la última vez, para listar los commits nuevos con `--ver`.

## La primera vez

La rama `publico` se crea con un solo commit con el árbol de `main`, sin padres:

```bash
git branch publico $(git commit-tree "main^{tree}" -m "Primera versión pública")
```

```bash
git push github publico:main
```

Después, `git config publico.ultimo main` (o el hash de ese commit), y a partir de ahí, `tools/publicar.mjs`.
