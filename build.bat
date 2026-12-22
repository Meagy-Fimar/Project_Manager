@echo off
cd /d "%~dp0core"
call npm test
if errorlevel 1 pause & exit /b 1
cd /d "%~dp0core\src-tauri"
cargo test
if errorlevel 1 pause & exit /b 1
cd /d "%~dp0core"
npm run tauri build
pause
