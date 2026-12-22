@echo off
chcp 65001 >nul
setlocal

set "ROOT=%~dp0"
set "RELEASE_DIR=%ROOT%release"
set "STAGE_DIR=%RELEASE_DIR%\Project_Manager_Portable"
set "ZIP_PATH=%RELEASE_DIR%\Project_Manager_Portable.zip"
set "EXE_SRC=%ROOT%core\src-tauri\target\release\project-manager.exe"

echo [1/4] 运行前端单元测试 (npm test)...
cd /d "%ROOT%core"
call npm test
if errorlevel 1 (
    echo [错误] 前端测试未通过，已终止打包。
    pause
    exit /b 1
)

echo [2/4] 运行后端单元测试 (cargo test)...
cd /d "%ROOT%core\src-tauri"
cargo test
if errorlevel 1 (
    echo [错误] Rust 后端测试未通过，已终止打包。
    pause
    exit /b 1
)

echo [3/4] 编译正式版程序 (npm run tauri build)...
cd /d "%ROOT%core"
call npm run tauri build
if errorlevel 1 (
    echo [错误] Tauri 编译失败，已终止打包。
    pause
    exit /b 1
)

if not exist "%EXE_SRC%" (
    echo [错误] 未找到编译产物: %EXE_SRC%
    pause
    exit /b 1
)

echo [4/4] 封装绿色便携版目录与 ZIP 压缩包...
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
    echo [错误] 压缩便携包失败。
    pause
    exit /b 1
)

echo.
echo ==================================================
echo 打包完成！
echo 绿色便携目录: %STAGE_DIR%
echo 便携版压缩包: %ZIP_PATH%
echo ==================================================
pause
