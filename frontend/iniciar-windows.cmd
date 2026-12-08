@echo off
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 && process.arch === 'x64' ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
  echo Instale o Node.js 24 LTS x64 em https://nodejs.org/ e abra um novo terminal.
  pause
  exit /b 1
)
call npm ci --no-audit --no-fund
if errorlevel 1 (
  pause
  exit /b 1
)
call npm run local
if errorlevel 1 pause
