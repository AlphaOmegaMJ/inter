@echo off
title InternTrack Setup
color 0A
cd /d "%~dp0"
echo.
echo  ============================================
echo        InternTrack HR Monitoring System
echo              Setup / Installer
echo  ============================================
echo.

echo  [1/3] Installing required packages...
python -m pip install flask pyinstaller --quiet
if %errorlevel% neq 0 (
    echo  ERROR: Python not found or pip failed.
    pause & exit /b 1
)

echo  [2/3] Building application (2-4 mins)...
echo        Current folder: %~dp0
echo        Spec file: %~dp0InternTrack.spec

if not exist "%~dp0InternTrack.spec" (
    echo  ERROR: InternTrack.spec not found in %~dp0
    echo  Make sure all files are extracted properly.
    pause & exit /b 1
)

python -m PyInstaller "%~dp0InternTrack.spec" --noconfirm --clean --log-level WARN
if %errorlevel% neq 0 (
    echo  Build failed. See errors above.
    pause & exit /b 1
)

echo  [3/3] Installing to Desktop...
set "APPDIR=%USERPROFILE%\Desktop\InternTrack"
if not exist "%APPDIR%" mkdir "%APPDIR%"
copy /Y "%~dp0dist\InternTrack.exe" "%APPDIR%\InternTrack.exe" >nul

powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; $s=$ws.CreateShortcut('%USERPROFILE%\Desktop\InternTrack.lnk'); $s.TargetPath='%APPDIR%\InternTrack.exe'; $s.WorkingDirectory='%APPDIR%'; $s.IconLocation='%APPDIR%\InternTrack.exe,0'; $s.Description='InternTrack HR Monitoring'; $s.Save()"

rmdir /s /q "%~dp0dist" 2>nul
rmdir /s /q "%~dp0build" 2>nul

echo.
echo  ============================================
echo   Done! InternTrack is on your Desktop.
echo   Double-click it anytime to start.
echo  ============================================
echo.
pause
