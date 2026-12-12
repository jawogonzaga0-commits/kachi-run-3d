@echo off
setlocal
title Kachi Run - 2.5D / 3D Endless Runner
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please install Node.js from https://nodejs.org/ and try again.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo [ERROR] Failed to install dependencies.
        pause
        exit /b 1
    )
)

echo.
echo Starting Kachi Run...
echo The game will open automatically in your browser.
echo Press Ctrl+C in this window to stop the server.
echo.

call npm run dev
if errorlevel 1 (
    echo.
    echo [ERROR] Server stopped with an error.
    pause
)
endlocal
