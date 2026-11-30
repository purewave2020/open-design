@echo off
setlocal EnableExtensions

rem ==========================================================================
rem  OpenDesign - stop script for Windows
rem
rem  Usage:  stop.bat [all^|web^|daemon^|desktop]
rem    all      stop desktop + web + daemon (default)
rem    web      stop web + daemon
rem    daemon   stop daemon only
rem    desktop  stop Electron desktop only
rem ==========================================================================

cd /d "%~dp0"

set "APP=%~1"
if "%APP%"=="" set "APP=all"
if /i "%APP%"=="web" goto :app_ok
if /i "%APP%"=="daemon" goto :app_ok
if /i "%APP%"=="desktop" goto :app_ok
if /i "%APP%"=="all" goto :app_ok
echo [open-design] unknown app "%APP%". Use: all, web, daemon or desktop.
exit /b 2
:app_ok

if not exist "node_modules\.modules.yaml" (
  echo [open-design] dependencies not installed, nothing to stop.
  exit /b 0
)

echo [open-design] stopping %APP% ...
if /i "%APP%"=="all" (
  call pnpm tools-dev stop
) else (
  call pnpm tools-dev stop %APP%
)
if errorlevel 1 (
  echo [open-design] stop failed.
  exit /b 1
)

echo.
call pnpm tools-dev status
exit /b 0
