@echo off
chcp 65001 >nul
setlocal
title Verifier et refaire les photos des repas - Panier futé
set "DEST=D:\Panier futé"
set "WORK=%DEST%\photos-ia"
set "HF_HOME=%WORK%\hf"
echo.
echo  === Verifier toutes les photos des repas et refaire celles qui ne sont pas bonnes (environ 30 a 45 minutes) ===
echo.
if not exist "%WORK%\venv\Scripts\python.exe" (
  echo  Lance d'abord Photos-Recettes-v1.0.0.bat une fois : il installe les outils de dessin.
  pause
  exit /b 1
)
"%WORK%\venv\Scripts\python.exe" "%DEST%\robot\photos_pc.py" --scan
echo.
pause
