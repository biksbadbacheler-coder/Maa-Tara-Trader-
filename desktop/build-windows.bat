@echo off
setlocal enabledelayedexpansion
title MAA TARA TRADER - Windows EXE Builder

echo ==================================================
echo  MAA TARA TRADER - Windows .exe Installer Builder
echo ==================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js installed nahi hai. Pehle https://nodejs.org se LTS install karein.
  pause
  exit /b 1
)

cd /d "%~dp0.."

echo [1/4] Installing web dependencies...
call npm install --legacy-peer-deps
if errorlevel 1 goto :fail

echo [2/4] Building MAA TARA TRADER web bundle...
call npm run build
if errorlevel 1 goto :fail

echo [3/4] Copying dist bundle into desktop\dist ...
if exist "desktop\dist" rmdir /s /q "desktop\dist"
xcopy /e /i /y "dist" "desktop\dist" >nul
if exist "desktop\dist\sw.js" del /q "desktop\dist\sw.js"
if exist "desktop\dist\registerSW.js" del /q "desktop\dist\registerSW.js"

echo [4/4] Building Windows .exe installer and portable exe...
cd /d "%~dp0"
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npm install --legacy-peer-deps
if errorlevel 1 goto :fail
call npm run dist:win
if errorlevel 1 goto :fail

echo.
echo [DONE] Installer ready in: desktop\release\
start "" "%~dp0release"
pause
exit /b 0

:fail
echo.
echo [ERROR] Build fail ho gaya. Upar error message check karein.
pause
exit /b 1
