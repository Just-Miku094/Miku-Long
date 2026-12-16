@echo off
setlocal
echo Installing Longlong Meter for Codex Desktop...
powershell.exe -NoLogo -NoProfile -File "%~dp0Install.ps1"
set "result=%errorlevel%"
if "%result%"=="0" (
  echo Open a local conversation using your normal Codex icon.
) else (
  echo Installation did not complete. Please see README.md.
)
pause
exit /b %result%
