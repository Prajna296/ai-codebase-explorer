@echo off
setlocal
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%PATH%"
node -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(major*1000+minor >=24005?0:1)" >nul 2>&1
if errorlevel 1 (
  echo Installing Node.js LTS with Windows Package Manager. Approve the installer if asked.
  winget install --id OpenJS.NodeJS.LTS -e --source winget
  if errorlevel 1 goto neednode
)
if not exist node_modules\.package-lock.json (
  call npm ci --no-audit --no-fund
  if errorlevel 1 goto failed
)
set PORT=3000
set HOST=127.0.0.1
start "" /b powershell.exe -NoProfile -Command "1..60 | ForEach-Object { try { $r=Invoke-RestMethod http://127.0.0.1:3000/api/health -TimeoutSec 1; if ($r.database) { Start-Process 'http://127.0.0.1:3000'; exit } } catch {}; Start-Sleep 1 }"
call npm start
goto done
:neednode
echo Install Node.js LTS from https://nodejs.org/ then reopen this launcher.
start "" https://nodejs.org/
goto done
:failed
echo Setup failed. Check your internet connection and try again.
:done
pause
