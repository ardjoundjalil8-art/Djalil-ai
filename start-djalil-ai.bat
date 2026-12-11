@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo          DJALIL AI - LOCAL START
echo ==========================================

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed. Install Node.js 22 or newer first.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm was not found. Reinstall Node.js with npm included.
  pause
  exit /b 1
)

where ollama >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Ollama is not installed or not in PATH.
  pause
  exit /b 1
)

curl -fsS http://127.0.0.1:11434/api/tags >nul 2>nul
if errorlevel 1 (
  echo [INFO] Starting the local Ollama service...
  start "Ollama" /min ollama serve
  timeout /t 4 /nobreak >nul
)

ollama list | findstr /i "qwen2.5:3b" >nul
if errorlevel 1 (
  echo [INFO] Downloading the default AI model. This happens only once.
  ollama pull qwen2.5:3b
  if errorlevel 1 (
    echo [ERROR] Could not download the model.
    pause
    exit /b 1
  )
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo [INFO] Created .env from .env.example.
)

if not exist "node_modules" (
  echo [INFO] Installing project dependencies...
  call npm install
  if errorlevel 1 (
    echo [ERROR] Dependency installation failed.
    pause
    exit /b 1
  )
)

echo.
echo [INFO] Starting DJALIL AI at http://localhost:3000
echo [INFO] Keep this window open while using the app.
echo.
call npm run dev
pause
