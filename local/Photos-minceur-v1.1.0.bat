@echo off
chcp 65001 >nul
setlocal
title Photos des nouvelles recettes minceur - Panier futé
set "DEST=D:\Panier futé"
set "WORK=%DEST%\photos-ia"
set "HF_HOME=%WORK%\hf"
echo.
echo  === Photos des 200 nouvelles recettes minceur (environ 5 minutes) ===
echo.
if not exist "%WORK%\venv\Scripts\python.exe" (
  echo  Lance d'abord Photos-Recettes-v1.0.0.bat une fois : il installe les outils de dessin.
  pause
  exit /b 1
)
"%WORK%\venv\Scripts\python.exe" "%DEST%\robot\photos_pc.py" --ids "^m(14[6-9]|1[5-9][0-9]|2[0-9][0-9]|3[0-4][0-9])-"
echo.
pause
