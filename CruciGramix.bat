@echo off
rem Instala lo necesario (la primera vez), prepara la app y la arranca en este equipo.
rem Requiere Node.js 20 o posterior: https://nodejs.org
chcp 65001 >nul
title CruciGramix
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto sin_node
if not exist "public\datos\lexico.json" goto sin_datos

if exist "node_modules\vite" goto preparar
echo.
echo Instalando dependencias (solo la primera vez, necesita internet)...
call npm install
if errorlevel 1 goto fallo

:preparar
echo.
echo Preparando la aplicación...
call npm run build
if errorlevel 1 goto fallo

echo.
echo CruciGramix se abrirá en el navegador.
echo Para usarlo desde el móvil (en la misma wifi), abre en él la dirección "Network" que aparece abajo.
echo Para cerrarlo, cierra esta ventana.
echo.
call npx vite preview --host --open
goto fin

:sin_node
echo.
echo Falta Node.js. Instálalo desde https://nodejs.org (versión LTS) y vuelve a ejecutar este archivo.
goto pausa

:sin_datos
echo.
echo Falta el archivo de palabras (public\datos\lexico.json). Pide el paquete completo a quien te lo pasó.
goto pausa

:fallo
echo.
echo Algo ha fallado. Copia el texto de esta ventana y envíaselo a quien te pasó el programa.

:pausa
echo.
pause

:fin
