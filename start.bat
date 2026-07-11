@echo off
setlocal

set PORT=3000

echo Starting Trade41 LMS server...
start "Trade41 LMS Server" /min cmd /c "cd server && node src\index.js"

echo Waiting for server to start...
ping -n 4 127.0.0.1 >nul

echo Opening browser...
start "" "http://localhost:%PORT%"

echo.
echo Trade41 LMS is running at http://localhost:%PORT%
echo A minimized window titled "Trade41 LMS Server" is running the server.
echo Close that window to stop the app.
echo.
pause
