@echo off
title Creator X Studio — Local AI Bridge + Studio Launcher
echo ============================================================
echo   CREATOR X STUDIO — Starting Local Bridge + Web Studio...
echo ============================================================
cd /d "%~dp0"

echo [1/2] Starting Local AI Bridge (Ollama, ComfyUI, Upscayl, TTS, FFmpeg) on port 4310...
start "Creator X Local Bridge" /min cmd /c "node server\index.mjs"

timeout /t 2 /nobreak >nul
echo [2/2] Starting Creator X Studio UI on http://localhost:5173 ...
start "" "http://localhost:5173"
npm.cmd run dev
