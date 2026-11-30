@echo off
setlocal EnableExtensions

rem ==========================================================================
rem  OpenDesign - PRODUCTION restart script for Windows (also works as "start")
rem
rem  Builds the web UI with `next build` (server output in apps\web\.next) and
rem  restarts the services with `tools-dev --prod`, so the UI is served from
rem  the optimized build instead of `next dev`. The running services are left
rem  untouched while the build runs and are only restarted if it succeeds.
rem  For hot-reload development use restart-dev.bat instead.
rem
rem  Usage:  restart.bat [web^|daemon^|desktop^|all]
rem    web      daemon + web, no Electron window (default)
rem    daemon   daemon only (no web build)
rem    desktop  Electron desktop (daemon + web are started if needed)
rem    all      daemon + web + desktop
rem
rem  Reuse the last build instead of rebuilding:
rem    set OD_SKIP_BUILD=1
rem
rem  Ports are pinned so the URL stays the same after every restart.
rem  Override before running, e.g.:
rem    set OPEN_DESIGN_DAEMON_PORT=7457
rem    set OPEN_DESIGN_WEB_PORT=5175
rem  To reach the web UI from other machines on the LAN:
rem    set OD_HOST=0.0.0.0
rem
rem  When run over SSH, the script relaunches itself outside the SSH
rem  session (Windows OpenSSH kills every process of a session when it
rem  closes), waits for it, and prints its output.
rem ==========================================================================

cd /d "%~dp0"

set "APP=%~1"
if "%APP%"=="" set "APP=web"
if /i "%APP%"=="web" goto :app_ok
if /i "%APP%"=="daemon" goto :app_ok
if /i "%APP%"=="desktop" goto :app_ok
if /i "%APP%"=="all" (
  set "APP="
  goto :app_ok
)
echo [open-design] unknown app "%APP%". Use: web, daemon, desktop or all.
exit /b 2
:app_ok

if not defined OPEN_DESIGN_DAEMON_PORT set "OPEN_DESIGN_DAEMON_PORT=7457"
if not defined OPEN_DESIGN_WEB_PORT set "OPEN_DESIGN_WEB_PORT=5175"
rem Public reverse-proxy origin (nginx 8443). The daemon only accepts browser
rem requests from origins in this list.
if not defined OD_ALLOWED_ORIGINS set "OD_ALLOWED_ORIGINS=https://design.ai.agentdock.cc:8443"

where node >nul 2>nul || (
  echo [open-design] node not found on PATH. Install Node.js 24.x first.
  exit /b 1
)
where pnpm >nul 2>nul || (
  echo [open-design] pnpm not found on PATH. Run: corepack enable
  exit /b 1
)

if not exist "node_modules\.modules.yaml" (
  echo [open-design] dependencies not installed, running pnpm install ...
  if not defined ELECTRON_MIRROR set "ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/"
  call pnpm install
  if errorlevel 1 goto :fail
)

if defined SSH_CONNECTION if not defined OD_SCRIPT_DETACHED goto :ssh_detach

if "%APP%"=="" (set "APP_LABEL=all") else (set "APP_LABEL=%APP%")

if /i "%APP%"=="daemon" goto :restart
if "%OD_SKIP_BUILD%"=="1" goto :skip_build

echo [open-design] building web for production ^(next build^) ...
setlocal
set "NODE_ENV=production"
set "OD_WEB_OUTPUT_MODE=server"
set "OD_WEB_PROD=1"
call pnpm --filter @open-design/web exec next build
set "OD_BUILD_RC=%errorlevel%"
endlocal & set "OD_BUILD_RC=%OD_BUILD_RC%"
if not "%OD_BUILD_RC%"=="0" (
  echo.
  echo [open-design] web build failed ^(exit %OD_BUILD_RC%^). Running services were left untouched.
  exit /b 1
)
goto :restart

:skip_build
if not exist "apps\web\.next\BUILD_ID" (
  echo [open-design] OD_SKIP_BUILD=1 but apps\web\.next\BUILD_ID is missing. Unset OD_SKIP_BUILD to build first.
  exit /b 1
)
echo [open-design] OD_SKIP_BUILD=1, reusing the existing production build.

:restart
echo [open-design] restarting %APP_LABEL% in PRODUCTION mode ^(daemon port %OPEN_DESIGN_DAEMON_PORT%, web port %OPEN_DESIGN_WEB_PORT%^) ...

call pnpm tools-dev restart %APP% --prod --daemon-port %OPEN_DESIGN_DAEMON_PORT% --web-port %OPEN_DESIGN_WEB_PORT%
if errorlevel 1 goto :fail

echo.
call pnpm tools-dev status
echo.
echo [open-design] done ^(production^). Web UI: http://127.0.0.1:%OPEN_DESIGN_WEB_PORT%/  public: %OD_ALLOWED_ORIGINS%/
exit /b 0

:fail
echo.
echo [open-design] restart failed. Recent logs:
call pnpm tools-dev check
exit /b 1

:ssh_detach
set "OD_DETACH_SELF=%~f0"
set "OD_DETACH_ARG=%~1"
set "OD_DETACH_ROOT=%CD%"
set "OD_DETACH_LOG=%CD%\.tmp\restart-detached.log"
if not exist "%CD%\.tmp" mkdir "%CD%\.tmp"
if exist "%OD_DETACH_LOG%" del /q "%OD_DETACH_LOG%"
echo [open-design] SSH session detected: running outside the session so services survive disconnect ...
echo [open-design] progress log: %OD_DETACH_LOG%
powershell -NoProfile -ExecutionPolicy Bypass -Command "$q=[char]34; $envs=@(Get-ChildItem env: | Where-Object { $_.Name -notlike 'SSH_*' } | ForEach-Object { $_.Name + '=' + $_.Value }) + 'OD_SCRIPT_DETACHED=1'; $si=New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ShowWindow=[uint16]0; EnvironmentVariables=[string[]]$envs}; $cl='cmd.exe /d /c '+$q+$q+$env:OD_DETACH_SELF+$q+' '+$env:OD_DETACH_ARG+' 1>'+$q+$env:OD_DETACH_LOG+$q+' 2>&1'+$q; $r=Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine=$cl; CurrentDirectory=$env:OD_DETACH_ROOT; ProcessStartupInformation=$si}; if ($r.ReturnValue -ne 0) { Write-Host ('[open-design] WMI process create failed: ' + $r.ReturnValue); exit 1 }; $p=Get-Process -Id $r.ProcessId -ErrorAction SilentlyContinue; if ($p) { $null=$p.Handle; $p.WaitForExit(); exit $p.ExitCode }; exit 0"
set "OD_DETACH_RC=%errorlevel%"
if exist "%OD_DETACH_LOG%" type "%OD_DETACH_LOG%"
exit /b %OD_DETACH_RC%
