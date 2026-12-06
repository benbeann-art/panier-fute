@echo off
chcp 65001 >nul
setlocal
title Refaire les photos des sandwichs - Panier futé
set "DEST=D:\Panier futé"
set "WORK=%DEST%\photos-ia"
set "HF_HOME=%WORK%\hf"
echo.
echo  === Refaire les photos des sous-marins, sandwichs, burgers, wraps, tacos, pizzas, poutines, crepes et pates ===
echo.
if not exist "%WORK%\venv\Scripts\python.exe" (
  echo  Lance d'abord Photos-Recettes-v1.0.0.bat une fois : il installe les outils de dessin.
  pause
  exit /b 1
)
"%WORK%\venv\Scripts\python.exe" "%DEST%\robot\photos_pc.py" --refaire "sous-marin|sandwich|guédille|croque|panini|burger|wrap|burrito|quesadilla|tacos|chimichanga|tostada|enchilada|calzone|pizza|hot chicken|sloppy|philly|pan bagnat|banh mi|poutine|crêpe|pâté au|pâté à la|pâté mexicain|pâté végé"
echo.
pause
