@echo off
title FireSafe AI - Frontend & Backend Server
cd /d "%~dp0"

echo ========================================================
echo   FireSafe AI - Starting Frontend ^& Backend Server
echo ========================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please install Node.js and try again.
    pause
    exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] npm is not installed or not in PATH.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [INFO] node_modules not found. Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo [ERROR] Failed to install dependencies.
        pause
        exit /b 1
    )
    echo.
)

if not exist ".env" (
    echo [WARNING] .env file not found. Gemini AI features require GEMINI_API_KEY in .env.
    echo.
)

echo [INFO] Starting FireSafe AI (Vite Frontend + Express Backend)...
echo [INFO] Open http://localhost:3000 in your browser once ready.
echo [INFO] Press Ctrl+C to stop the server.
echo.

call npm run dev

echo.
echo [INFO] Server stopped.
pause
