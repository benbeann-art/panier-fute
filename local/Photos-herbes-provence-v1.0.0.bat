@echo off
chcp 65001 >nul
setlocal
title Photos des recettes au poulet aux herbes de Provence - Panier futé
set "DEST=D:\Panier futé"
set "WORK=%DEST%\photos-ia"
set "HF_HOME=%WORK%\hf"
echo.
echo  === Photos des 20 recettes au poulet aux herbes de Provence (environ 1 minute) ===
echo.
if not exist "%WORK%\venv\Scripts\python.exe" (
  echo  Lance d'abord Photos-Recettes-v1.0.0.bat une fois : il installe les outils de dessin.
  pause
  exit /b 1
)
"%WORK%\venv\Scripts\python.exe" "%DEST%\robot\photos_pc.py" --ids "^(h0(0[1-9]|10)|m3(4[6-9]|5[0-5]))-"
echo.
pause
