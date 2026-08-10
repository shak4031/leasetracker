@echo off
setlocal
set "ROOT=%~dp0"
cd /d "%ROOT%"
if exist "%LOCALAPPDATA%\Programs\Python\Python314\python.exe" (
  set "PYTHON=%LOCALAPPDATA%\Programs\Python\Python314\python.exe"
) else if exist "C:\Users\ashak\AppData\Local\Programs\Python\Python314\python.exe" (
  set "PYTHON=C:\Users\ashak\AppData\Local\Programs\Python\Python314\python.exe"
) else (
  set "PYTHON=python"
)
"%PYTHON%" -m pytest -q services\solver\test_solver.py -rA
endlocal
