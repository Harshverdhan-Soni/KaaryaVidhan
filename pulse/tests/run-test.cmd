@echo off
rem usage: run-test.cmd runner3 dlog     (set APPDIR / WLDIR first if not using the defaults)
setlocal
set HERE=%~dp0
if "%APPDIR%"=="" set APPDIR=%HERE%..
if "%WLDIR%"=="" set WLDIR=%HERE%wl
set D=%HERE%out\%2
if exist "%D%" rmdir /s /q "%D%"
mkdir "%D%\ud" "%D%\ad" "%D%\out"
set UD=%D%\ud
set AD=%D%\ad
set OUT=%D%\out
set STEPS=%HERE%steps\%2.js
cd /d "%HERE%"
"%APPDIR%\node_modules\.bin\electron.cmd" --no-sandbox %1.js
