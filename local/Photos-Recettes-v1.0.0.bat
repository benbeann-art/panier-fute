@echo off
chcp 65001 >nul
setlocal
title Photos des recettes - Panier futé
set "DEST=D:\Panier futé"
set "WORK=%DEST%\photos-ia"
set "HF_HOME=%WORK%\hf"
echo.
echo  === Photos des recettes, faites sur ton ordi (gratuit, sans Internet apres le 1er telechargement) ===
echo.
if not exist "%DEST%\index.html" (
  echo  ERREUR : Panier futé n'est pas dans %DEST%.
  pause
  exit /b 1
)
copy /y "%~dp0photos_pc.py" "%DEST%\robot\photos_pc.py" >nul
if not exist "%WORK%" mkdir "%WORK%"

rem its own Python 3.12, kept in D:\Panier futé\photos-ia (the Python 3.8 of the computer is too old for the image tools)
if exist "%WORK%\venv\Scripts\python.exe" "%WORK%\venv\Scripts\python.exe" -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" && goto havevenv
if exist "%WORK%\venv" rmdir /s /q "%WORK%\venv"
set "PY=%WORK%\python\python.exe"
if exist "%PY%" goto havepy
echo  1/3 Telechargement de Python 3.12 (une seule fois, dans %WORK%\python)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest 'https://www.python.org/ftp/python/3.12.8/python-3.12.8-amd64.exe' -OutFile (Join-Path $env:TEMP 'pf-python.exe')"
"%TEMP%\pf-python.exe" /quiet InstallAllUsers=0 TargetDir="%WORK%\python" PrependPath=0 Include_launcher=0 Include_test=0 Include_doc=0 Shortcuts=0 AssociateFiles=0
del /q "%TEMP%\pf-python.exe" 2>nul
:havepy
if not exist "%PY%" (
  echo  ERREUR : Python 3.12 n'a pas pu etre installe.
  pause
  exit /b 1
)
"%PY%" -m venv "%WORK%\venv"
if not exist "%WORK%\venv\Scripts\python.exe" (
  echo  ERREUR : impossible de preparer Python.
  pause
  exit /b 1
)
echo  2/3 Installation des outils de dessin (une seule fois, environ 3 Go)...
"%WORK%\venv\Scripts\python.exe" -m pip install -q --upgrade pip
nvidia-smi >nul 2>&1
if errorlevel 1 (
  "%WORK%\venv\Scripts\python.exe" -m pip install -q torch
) else (
  "%WORK%\venv\Scripts\python.exe" -m pip install -q torch --index-url https://download.pytorch.org/whl/cu124
)
"%WORK%\venv\Scripts\python.exe" -m pip install -q diffusers transformers accelerate safetensors pillow
:havevenv
echo  3/3 Photos (la 1re fois, le modele d'images se telecharge : environ 7 Go)...
echo  Tu peux fermer cette fenetre quand tu veux : la prochaine fois, ca reprend ou ca s'etait arrete.
echo.
"%WORK%\venv\Scripts\python.exe" "%DEST%\robot\photos_pc.py"
echo.
pause
