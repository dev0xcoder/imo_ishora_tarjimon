@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Imo-ishora AI Tarjimon
cd /d "%~dp0"

:: ============================================================================
:: 1. Python 3.10+ mavjudligini tekshirish (bo'lmasa avtomatik o'rnatish)
:: ============================================================================
set "PY_EXE="

call :find_python
if defined PY_EXE goto :run_app

echo [SOZLASH] Kompyuterda Python 3.10+ topilmadi. Avtomatik o'rnatilmoqda...

where winget >nul 2>&1
if %ERRORLEVEL% EQU 0 (
  winget install -e --id Python.Python.3.12 --scope user --accept-package-agreements --accept-source-agreements
  call :find_python
  if defined PY_EXE goto :run_app
)

echo [SOZLASH] Rasmiy Python 3.12 o'rnatuvchisi yuklab olinmoqda...
set "PY_INST=%TEMP%\python-3.12-amd64.exe"
curl.exe -fL "https://www.python.org/ftp/python/3.12.8/python-3.12.8-amd64.exe" -o "%PY_INST%"
if exist "%PY_INST%" (
  "%PY_INST%" /quiet InstallAllUsers=0 PrependPath=1 Include_test=0
  del /q "%PY_INST%" >nul 2>&1
  call :find_python
  if defined PY_EXE goto :run_app
)

echo [XATO] Python 3.10+ avtomatik o'rnatib bo'lmadi.
echo Iltimos, https://www.python.org/downloads/ sahifasidan Python o'rnating ("Add Python to PATH" belgilansin).
pause
exit /b 1

:run_app
"%PY_EXE%" "%~dp0run.py"
set "EXIT_CODE=%ERRORLEVEL%"
if %EXIT_CODE% NEQ 0 (
  echo.
  echo Dastur xatolik bilan yakunlandi ^(kod: %EXIT_CODE%^).
  pause
)
exit /b %EXIT_CODE%

:: ----------------------------------------------------------------------------
:find_python
python -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
  set "PY_EXE=python"
  exit /b 0
)

py -3 -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
  for /f "delims=" %%P in ('py -3 -c "import sys; print(sys.executable)" 2^>nul') do (
    set "PY_EXE=%%P"
    exit /b 0
  )
)

for %%D in ("%LOCALAPPDATA%\Programs\Python\Python313" "%LOCALAPPDATA%\Programs\Python\Python312" "%LOCALAPPDATA%\Programs\Python\Python311" "%LOCALAPPDATA%\Programs\Python\Python310" "C:\Program Files\Python313" "C:\Program Files\Python312" "C:\Program Files\Python311" "C:\Program Files\Python310") do (
  if exist "%%~D\python.exe" (
    set "PY_EXE=%%~D\python.exe"
    exit /b 0
  )
)
exit /b 1
