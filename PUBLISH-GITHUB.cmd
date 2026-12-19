@echo off
setlocal
cd /d "%~dp0"
set "PATH=%ProgramFiles%\Git\cmd;%ProgramFiles%\GitHub CLI;%PATH%"
where git >nul 2>&1
if errorlevel 1 winget install --id Git.Git -e --source winget
where gh >nul 2>&1
if errorlevel 1 winget install --id GitHub.cli -e --source winget
where git >nul 2>&1 || goto failed
where gh >nul 2>&1 || goto failed
gh auth status --hostname github.com >nul 2>&1
if errorlevel 1 (
  gh auth login --hostname github.com --git-protocol https --web || goto failed
)
for /f "delims=" %%u in ('gh api user --jq .login') do set "OWNER=%%u"
if not defined OWNER goto failed
echo Creating a new PRIVATE repository under %OWNER%/ai-codebase-explorer.
choice /M "Publish this project to that account"
if errorlevel 2 exit /b
if exist .git goto existing
git init -b main || goto failed
git add -- .gitignore .dockerignore .env.example README.md Dockerfile compose.yaml package.json package-lock.json public src test START-LOCAL-AI.cmd START-WINDOWS.cmd PUBLISH-GITHUB.cmd || goto failed
git -c "user.name=%OWNER%" -c "user.email=%OWNER%@users.noreply.github.com" commit -m "Build AI Codebase Explorer API and dashboard" || goto failed
gh auth setup-git --hostname github.com || goto failed
gh repo create "%OWNER%/ai-codebase-explorer" --private --source=. --remote=origin --push || goto failed
start "" "https://github.com/%OWNER%/ai-codebase-explorer"
goto done
:existing
echo This folder already has Git history. To avoid pushing unrelated work, use a fresh extraction.
goto done
:failed
echo Publishing did not finish. Check the error above and the README.
:done
pause
