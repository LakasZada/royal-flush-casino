@echo off
title Royal Flush Casino - Building...
echo.
echo  ♠ Royal Flush Casino - Windows Installer Builder
echo  ================================================
echo.

:: Check Node is installed
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo  ERROR: Node.js not found!
    echo  Download from https://nodejs.org and install it first.
    pause
    exit /b 1
)

echo  [1/3] Installing dependencies...
call npm install --prefer-offline
if %errorlevel% neq 0 (
    echo  ERROR: npm install failed.
    pause
    exit /b 1
)

echo.
echo  [2/3] Building app...
call npm run dist:win
if %errorlevel% neq 0 (
    echo  ERROR: Build failed.
    pause
    exit /b 1
)

echo.
echo  [3/3] Done!
echo.
echo  Your installer is in the dist-exe folder.
echo  Look for:  Royal Flush Casino Setup.exe
echo.
explorer dist-exe
pause
