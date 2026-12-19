@echo off
setlocal
cd /d "%~dp0"
set "PATH=%LOCALAPPDATA%\Programs\Ollama;%PATH%"
echo This optional mode installs Ollama if missing and downloads a local AI model.
echo Allow several GB of free space. No payment or API key is needed.
choice /M "Continue"
if errorlevel 2 exit /b
where ollama >nul 2>&1
if errorlevel 1 (
  winget install --id Ollama.Ollama -e --source winget || goto failed
)
ollama list >nul 2>&1
if errorlevel 1 (
  start "Ollama" /min ollama serve
  timeout /t 6 >nul
)
set OLLAMA_MODEL=qwen2.5-coder:1.5b
ollama show %OLLAMA_MODEL% >nul 2>&1
if errorlevel 1 (
  ollama pull %OLLAMA_MODEL% || goto failed
)
set SUMMARY_MODE=ollama
call START-WINDOWS.cmd
exit /b
:failed
echo Check that Ollama is installed and running, then try again or use START-WINDOWS.cmd.
pause
