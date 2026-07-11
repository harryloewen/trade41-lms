@echo off
setlocal

echo === Trade41 LMS - Install ===
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo Node.js not found - installing it now...
    if not exist "%~dp0node22-installer.msi" (
        echo ERROR: node22-installer.msi not found next to this script.
        echo Place it in the same folder as install.bat and try again.
        pause
        exit /b 1
    )
    msiexec /i "%~dp0node22-installer.msi" /qb /norestart
    if errorlevel 1 (
        echo ERROR: Node.js installation failed or was cancelled.
        pause
        exit /b 1
    )
    rem Make node/npm available in this session without needing a new terminal
    set "PATH=%PATH%;C:\Program Files\nodejs"
    where node >nul 2>nul
    if errorlevel 1 (
        echo ERROR: Node.js was installed but could not be found on PATH.
        echo Please close this window, open a new one, and run install.bat again.
        pause
        exit /b 1
    )
    echo Node.js installed successfully.
    echo.
) else (
    echo Node.js already installed.
)

echo [1/4] Installing dependencies...
call npm install
if errorlevel 1 goto :error

echo [2/4] Generating Prisma client...
cd server
call npx prisma generate --schema=prisma/schema.prisma
if errorlevel 1 goto :error

echo [3/4] Setting up the database...
call npx prisma migrate deploy --schema=prisma/schema.prisma
if errorlevel 1 goto :error
cd ..

echo [4/4] Building the app...
call npm run build --workspace=client
if errorlevel 1 goto :error

echo.
echo === Install complete! Launching app... ===
echo.
call "%~dp0start.bat"
exit /b 0

:error
echo.
echo Something went wrong during install. See the error above.
pause
exit /b 1
