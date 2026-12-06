@echo off
title Creator X Studio — Local ComfyUI + AI Bridge + Studio Launcher
echo ============================================================
echo   CREATOR X STUDIO — Starting Local Engines + Web Studio...
echo ============================================================
cd /d "%~dp0"

if exist "F:\ComfyUI\start-comfyui.bat" (
  powershell -NoProfile -Command "if (-not (Test-NetConnection -ComputerName 127.0.0.1 -Port 8188 -InformationLevel Quiet -WarningAction SilentlyContinue)) { exit 1 }"
  if errorlevel 1 (
    echo [1/3] Starting Local ComfyUI ^(Intel Arc XPU^) on port 8188...
    start "Creator X Local ComfyUI" /min cmd /c "F:\ComfyUI\start-comfyui.bat"
  ) else (
    echo [1/3] Local ComfyUI already running on port 8188.
  )
) else (
  echo [1/3] Skipping Local ComfyUI ^(F:\ComfyUI\start-comfyui.bat not found^).
)

echo [2/3] Starting Local AI Bridge (Ollama, ComfyUI, Upscayl, TTS, FFmpeg) on port 4310...
start "Creator X Local Bridge" /min cmd /c "node server\index.mjs"

timeout /t 2 /nobreak >nul
echo [3/3] Starting Creator X Studio UI on http://localhost:5173 ...
start "" "http://localhost:5173"
npm.cmd run dev
