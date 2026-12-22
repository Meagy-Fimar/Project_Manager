@echo off
setlocal

set "ROOT=%~dp0"
set "RELEASE_DIR=%ROOT%release"
set "STAGE_DIR=%RELEASE_DIR%\Project_Manager_Portable"
set "ZIP_PATH=%RELEASE_DIR%\Project_Manager_Portable.zip"
set "EXE_SRC=%ROOT%core\src-tauri\target\release\project-manager.exe"

echo [1/4] Running frontend tests (npm test)...
cd /d "%ROOT%core"
call npm test
if errorlevel 1 (
    echo [ERROR] Frontend tests failed. Packaging aborted.
    pause
    exit /b 1
)

echo [2/4] Running Rust backend tests (cargo test)...
cd /d "%ROOT%core\src-tauri"
cargo test
if errorlevel 1 (
    echo [ERROR] Rust tests failed. Packaging aborted.
    pause
    exit /b 1
)

echo [3/4] Building Tauri release (npm run tauri build)...
cd /d "%ROOT%core"
call npm run tauri build
if errorlevel 1 (
    echo [ERROR] Tauri build failed. Packaging aborted.
    pause
    exit /b 1
)

if not exist "%EXE_SRC%" (
    echo [ERROR] Release binary not found: %EXE_SRC%
    pause
    exit /b 1
)

echo [4/4] Assembling portable folder and ZIP archive...
if exist "%STAGE_DIR%" rmdir /s /q "%STAGE_DIR%"
if exist "%ZIP_PATH%" del /f /q "%ZIP_PATH%"
mkdir "%STAGE_DIR%\data\themes"
mkdir "%STAGE_DIR%\cache"
mkdir "%STAGE_DIR%\plugins"

copy /y "%EXE_SRC%" "%STAGE_DIR%\Project Manager.exe" >nul
copy /y "%ROOT%data\*.default.json" "%STAGE_DIR%\data\" >nul
if exist "%ROOT%data\themes\README.md" copy /y "%ROOT%data\themes\README.md" "%STAGE_DIR%\data\themes\" >nul
if exist "%ROOT%cache\.gitkeep" copy /y "%ROOT%cache\.gitkeep" "%STAGE_DIR%\cache\" >nul
xcopy /e /i /y "%ROOT%plugins" "%STAGE_DIR%\plugins" >nul
if exist "%ROOT%README.md" copy /y "%ROOT%README.md" "%STAGE_DIR%\" >nul
if exist "%ROOT%LICENSE" copy /y "%ROOT%LICENSE" "%STAGE_DIR%\" >nul

powershell -NoProfile -ExecutionPolicy Bypass -Command "Compress-Archive -Path '%STAGE_DIR%\*' -DestinationPath '%ZIP_PATH%' -Force"
if errorlevel 1 (
    echo [ERROR] Failed to create portable ZIP archive.
    pause
    exit /b 1
)

echo.
echo ==================================================
echo Packaging completed!
echo Portable folder: %STAGE_DIR%
echo Portable zip:    %ZIP_PATH%
echo ==================================================
pause