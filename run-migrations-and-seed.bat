@echo off
setlocal
set "ROOT=%~dp0"
cd /d "%ROOT%"
set "PGHOST=localhost"
set "PGPORT=5432"
set "PGUSER=postgres"
set "PGPASSWORD=admin"
set "PGDATABASE=postgres"
set "PG_BIN=C:\Program Files\PostgreSQL\18\bin"

if exist "%PG_BIN%\psql.exe" (
  set "PSQL=%PG_BIN%\psql.exe"
) else (
  where psql >nul 2>nul
  if errorlevel 1 (
    echo psql not found in PATH or at C:\Program Files\PostgreSQL\18\bin.
    exit /b 1
  )
  for /f "delims=" %%I in ('where psql') do set "PSQL=%%I"
)

"%PSQL%" -h localhost -p 5432 -U postgres -d postgres -c "CREATE DATABASE leasetracker;" 2>nul
"%PSQL%" -h localhost -p 5432 -U postgres -d leasetracker -f db\migrations\001_init_schema.sql
"%PSQL%" -h localhost -p 5432 -U postgres -d leasetracker -f db\seed.sql
"%PSQL%" -h localhost -p 5432 -U postgres -d leasetracker -c "SELECT id, vehicle_id, region, program_month, term_months, miles_per_year, money_factor, residual_pct, msrp, confidence, source, pair_count, captured_at FROM v_current_programs ORDER BY region, term_months, miles_per_year;"
endlocal
