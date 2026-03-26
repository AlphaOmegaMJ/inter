@echo off
REM Push InternTrack to GitHub for Render deployment

cd /d "%~dp0"

if not exist ".git" (
    echo Initializing Git repository...
    git init
    git add .
    git commit -m "Initial commit - InternTrack"
)

echo.
echo Enter your GitHub repository URL (e.g., https://github.com/username/interntrack.git)
set /p REPO_URL="GitHub URL: "

git remote remove origin 2>nul
git remote add origin %REPO_URL%
git branch -M main
git push -u origin main

echo.
echo ============================================================
echo  Repository pushed to GitHub!
echo  Now go to Render.com and connect your repository.
echo  See DEPLOY_RENDER.md for full instructions.
echo ============================================================
pause
