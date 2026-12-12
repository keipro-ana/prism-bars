@echo off
cd /d "%~dp0"
node test_game.js
if errorlevel 1 goto failed
node test_debug.js
if errorlevel 1 goto failed
echo All tests passed.
pause
exit /b 0
:failed
echo Test failed.
pause
exit /b 1
