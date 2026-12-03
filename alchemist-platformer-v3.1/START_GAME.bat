@echo off
cd /d "%~dp0"
start "Alchemist Local Server" cmd /k ""%~dp0server.bat""
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8000/"
echo.
echo Keep the server window open while playing.
echo Close that window or press Ctrl+C in it to stop the game server.
