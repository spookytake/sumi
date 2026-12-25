@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul || (echo Install Node.js 22.14 or newer first. & pause & exit /b 1)
if not exist node_modules\next\dist\bin\next (
  call npm.cmd ci
  if errorlevel 1 (pause & exit /b 1)
)
set NEXT_TELEMETRY_DISABLED=1
echo Sumi: http://127.0.0.1:3217
powershell.exe -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3217' -TimeoutSec 3; if ($r.Content.Contains('Sumi')) { Start-Process 'http://127.0.0.1:3217'; exit 0 } } catch {}; exit 1"
if not errorlevel 1 exit /b 0
start "" /b powershell.exe -WindowStyle Hidden -NoProfile -Command "for ($i=0; $i -lt 45; $i++) { try { $r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3217' -TimeoutSec 8; if ($r.Content.Contains('Sumi')) { Start-Process 'http://127.0.0.1:3217'; break } } catch {}; Start-Sleep 1 }"
call npm.cmd run dev -- --hostname 127.0.0.1 --port 3217
if errorlevel 1 pause
