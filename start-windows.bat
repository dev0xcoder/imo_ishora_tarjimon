@echo off
chcp 65001 >nul
setlocal
set "ROOT=%~dp0"

if exist "%ROOT%.tools\node-v22.12.0-win-x64\node.exe" (
  set "PATH=%ROOT%.tools\node-v22.12.0-win-x64;%PATH%"
)

echo ============================================================
echo   O'zbek imo-ishora tili AI tarjimoni ishga tushirilmoqda...
echo   Backend API : http://127.0.0.1:8000  (Hujjatlar: /docs)
echo   Web sayt    : http://localhost:5173
echo ============================================================

start "Imo-ishora Backend (FastAPI)" cmd /k "cd /d "%ROOT%backend" && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000"
timeout /t 2 /nobreak >nul
start "Imo-ishora Frontend (Vite)" cmd /k "cd /d "%ROOT%frontend" && set PATH=%PATH% && npm.cmd run dev -- --open"
