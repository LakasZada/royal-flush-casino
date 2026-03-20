@echo off
echo.
echo  =========================================
echo    Royal Flush Casino - Windows Builder
echo  =========================================
echo.

where node >nul 2>&1
if %errorlevel% neq 0 (
  echo  ERROR: Node.js not found!
  echo  Download from https://nodejs.org ^(LTS version^)
  pause
  exit /b 1
)

echo  [1/3] Installing dependencies...
call npm install
if %errorlevel% neq 0 (
  echo  ERROR: npm install failed.
  pause
  exit /b 1
)

echo.
echo  [2/3] Building app...
call npm run build
if %errorlevel% neq 0 (
  echo  ERROR: Build failed.
  pause
  exit /b 1
)

echo.
echo  [3/3] Packaging as Windows .exe...
call npm run dist:win
if %errorlevel% neq 0 (
  echo  ERROR: Packaging failed.
  pause
  exit /b 1
)

echo.
echo  =========================================
echo    SUCCESS! Your .exe is in dist-exe/
echo  =========================================
echo.
pause
