@echo off
setlocal EnableExtensions
title Limbo Backend - OT6.5
cd /d "%~dp0"

echo ========================================
echo        LIMBO BACKEND - OT6.5
echo ========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js was not found.
    echo Install Node.js 18 or newer from https://nodejs.org/
    echo Then run this file again.
    echo.
    pause
    exit /b 1
)

for /f "tokens=1" %%V in ('node -p "Number(process.versions.node.split('.')[0])"') do set "NODE_MAJOR=%%V"
if not defined NODE_MAJOR (
    echo [ERROR] Could not determine the Node.js version.
    pause
    exit /b 1
)
if %NODE_MAJOR% LSS 18 (
    echo [ERROR] Limbo Backend requires Node.js 18 or newer.
    node --version
    echo.
    pause
    exit /b 1
)

if not exist ".env" (
    > ".env" echo PORT=3551
)

rem Ensure JWT_SECRET is present and non-empty. Use Node to edit .env directly;
rem this avoids CMD quoting and FOR /F parsing issues.
node -e "const fs=require('fs'),c=require('crypto');let s=fs.existsSync('.env')?fs.readFileSync('.env','utf8'):'';s=s.replace(/^JWT_SECRET=.*(?:\\r?\\n|$)/m,'');fs.writeFileSync('.env',s+(s&&!s.endsWith('\\n')?'\\r\\n':'')+'JWT_SECRET='+c.randomBytes(48).toString('hex')+'\\r\\n')"
if errorlevel 1 (
    echo [ERROR] Could not write JWT_SECRET to .env.
    pause
    exit /b 1
)
findstr /R /C:"^JWT_SECRET=.." ".env" >nul
if errorlevel 1 (
    echo [ERROR] JWT_SECRET is still missing or empty in .env.
    pause
    exit /b 1
)
echo [OK] JWT_SECRET is configured. Keep .env private.
if not exist "node_modules\express\package.json" (
    echo.
    echo [SETUP] Installing backend dependencies...
    call npm install
    if errorlevel 1 (
        echo.
        echo [ERROR] npm install failed. Check your internet connection and Node.js installation.
        pause
        exit /b 1
    )
)

echo.
echo [START] Starting Limbo Backend...
echo HTTP API: http://localhost:3551
echo XMPP chat: port 5222
echo.
echo Keep this window open while playing.
echo Press Ctrl+C to stop the backend.
echo ========================================
echo.

call npm start
set "EXIT_CODE=%ERRORLEVEL%"
echo.
echo [STOP] Backend process ended with exit code %EXIT_CODE%.
pause
exit /b %EXIT_CODE%
