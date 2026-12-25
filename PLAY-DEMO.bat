@echo off
rem Opens the demo in its own Chrome window on the high-performance GPU.
rem A separate profile is needed because Chrome ignores GPU flags if it is already running.
set "PAGE=%~dp0NIGHTFALL-demo.html"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if exist "%CHROME%" (
  start "" "%CHROME%" --force_high_performance_gpu --no-first-run --no-default-browser-check --user-data-dir="%LOCALAPPDATA%\NightfallDemo" --app="file:///%PAGE:\=/%"
) else (
  start "" "%PAGE%"
)
