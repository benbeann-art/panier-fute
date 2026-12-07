@echo off
chcp 65001 >nul
setlocal
title Videos des exercices - Panier futé
set "DEST=D:\Panier futé"
set "WORK=%DEST%\photos-ia"
set "HF_HOME=%WORK%\hf"
echo.
echo  === Videos des exercices, faites sur ton ordi (une seule fois) ===
echo  La 1re fois : telechargement du modele video (environ 20 Go dans %WORK%\hf), puis quelques minutes par video.
echo  Tu peux fermer cette fenetre quand tu veux : la prochaine fois, ca reprend ou ca s'etait arrete.
echo.
if not exist "%WORK%\venv\Scripts\python.exe" (
  echo  Lance d'abord Photos-Recettes-v1.0.0.bat une fois : il installe les outils.
  pause
  exit /b 1
)
"%WORK%\venv\Scripts\python.exe" -m pip install -q -U diffusers transformers accelerate ftfy imageio imageio-ffmpeg sentencepiece
"%WORK%\venv\Scripts\python.exe" "%DEST%\robot\videos_pc.py" %*
echo.
pause
