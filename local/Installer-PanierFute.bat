@echo off
chcp 65001 >nul
setlocal
title Installation de Panier fute
set "SRC=%~dp0"
set "DEST=%LOCALAPPDATA%\PanierFute"
echo.
echo  === Panier fute sur ton ordi ===
echo  Dossier : %DEST%
echo.
if not exist "%DEST%" mkdir "%DEST%"

echo  1/5 Copie de l'app et des donnees...
robocopy "%SRC%app" "%DEST%" /E /XO /NFL /NDL /NJH /NJS /NP >nul

if exist "%DEST%\node\node.exe" goto havenode
echo  2/5 Telechargement de Node.js (une seule fois, environ 30 Mo)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; $z=Join-Path $env:TEMP 'pf-node.zip'; $x=Join-Path $env:TEMP 'pf-node'; Invoke-WebRequest 'https://nodejs.org/dist/v22.12.0/node-v22.12.0-win-x64.zip' -OutFile $z; if (Test-Path $x) { Remove-Item $x -Recurse -Force }; Expand-Archive $z $x -Force; Move-Item (Join-Path $x 'node-v22.12.0-win-x64') (Join-Path $env:LOCALAPPDATA 'PanierFute\node') -Force; Remove-Item $z -Force"
if not exist "%DEST%\node\node.exe" (
  echo  ERREUR : Node.js n'a pas pu etre telecharge. Verifie Internet et relance l'installation.
  pause
  exit /b 1
)
:havenode
echo  2/5 Node.js pret.

cd /d "%DEST%"
if exist "node_modules\pdf-parse" goto havepdf
echo  3/5 Outil de lecture des circulaires PDF...
call "%DEST%\node\npm.cmd" install --no-save --no-package-lock pdf-parse@1.1.1 >nul 2>&1
:havepdf
echo  3/5 Outils prets.

echo  4/5 Demarrage automatique avec Windows...
> "%DEST%\PanierFute.vbs" echo CreateObject("WScript.Shell").Run """%DEST%\node\node.exe"" ""%DEST%\server.mjs""", 0, False
copy /y "%DEST%\PanierFute.vbs" "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\PanierFute.vbs" >nul
> "%USERPROFILE%\Desktop\Panier fute.url" echo [InternetShortcut]
>> "%USERPROFILE%\Desktop\Panier fute.url" echo URL=http://localhost:8080/
> "%DEST%\Lancer-le-robot-maintenant.bat" echo @curl -s http://localhost:8080/api/robot/run ^& echo. ^& echo Robot lance : suis-le dans robot.log ^& pause
wscript "%DEST%\PanierFute.vbs"
timeout /t 3 /nobreak >nul

echo  5/5 Tailscale (pour ton cell, partout, sans ouvrir de port)...
set "TS=%ProgramFiles%\Tailscale\tailscale.exe"
if exist "%TS%" goto havets
echo  Installation de Tailscale...
winget install -e --id tailscale.tailscale --accept-source-agreements --accept-package-agreements
:havets
if not exist "%TS%" (
  echo  Tailscale n'est pas installe : va sur https://tailscale.com/download et relance ce fichier.
  start https://tailscale.com/download
  goto fin
)
echo  Connecte-toi a Tailscale (une page va s'ouvrir, prends ton compte Google)...
"%TS%" up
"%TS%" serve --bg 8080
echo.
echo  ===== L'adresse pour ton cell (installe Tailscale sur le cell avec le meme compte) =====
"%TS%" serve status
"%TS%" serve status > "%DEST%\adresse-pour-le-cell.txt" 2>&1

:fin
echo.
echo  C'est pret. L'app s'ouvre sur ton ordi : http://localhost:8080
echo  Le robot lit les circulaires tout seul chaque jeudi (journal : %DEST%\robot.log).
start "" http://localhost:8080/
pause
