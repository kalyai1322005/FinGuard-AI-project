@echo off
cd /d "%~dp0"
node -e "require('node:sqlite')" 2>nul
if errorlevel 1 (
 echo Please install Node.js 24 LTS from https://nodejs.org/ or open FinGuard-Demo.html
 pause
 exit /b 1
)
node server.mjs --open
if errorlevel 1 pause
