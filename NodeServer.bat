@echo off
setlocal EnableExtensions
title Limbo Backend
set "BACKEND=%~dp0"
cd /d "%BACKEND%"

rem Match Play Limbo's setup flow, without looking for or launching the game/client.
set "ESC="
ver | findstr /c:"Version 10." >nul && for /f %%e in ('echo prompt $E^| cmd') do set "ESC=%%e"
set "C=" & set "G=" & set "Y=" & set "R="
if defined ESC (
  set "C=%ESC%[96m"
  set "G=%ESC%[92m"
  set "Y=%ESC%[93m"
  set "R=%ESC%[0m"
)
call :banner
call :node || goto end

for /f "tokens=1" %%V in ('node -p "Number(process.versions.node.split('.')[0])"') do set "NODE_MAJOR=%%V"
if not defined NODE_MAJOR (
  echo Could not determine the Node.js version.
  goto end
)
if %NODE_MAJOR% LSS 18 (
  echo Limbo Backend needs Node.js 18 or newer. Found:
  node --version
  goto end
)

if not exist "%BACKEND%index.js" (
  echo No index.js found. Run this batch from the Limbo-Backend folder.
  goto end
)

rem Avoid starting a second copy when the API is already listening.
netstat -an | findstr /r /c:":3551 .*LISTENING" >nul && (
  echo The backend is already listening on port 3551.
  goto hosting
)

findstr /c:"""mongoose""" "%BACKEND%package.json" >nul && (
  echo This backend requires the legacy MongoDB setup.
  goto end
)

if not exist "%BACKEND%node_modules\dotenv-safe\package.json" (
  echo Installing backend packages ^(first run only^)...
  call npm install --no-audit --no-fund --loglevel=error
  if errorlevel 1 (
    echo Could not install backend packages.
    goto end
  )
)
if not exist "%BACKEND%node_modules\dotenv-safe\package.json" (
  echo dotenv-safe is still missing after installation.
  goto end
)

rem Create settings once, preserving existing values and never rotating a valid JWT secret.
if not exist "%BACKEND%.env" type nul > "%BACKEND%.env"
node -e "const fs=require('fs'),c=require('crypto'),p='.env';let a=fs.readFileSync(p,'utf8').split(/\r?\n/),j=false,port=false;a=a.map(x=>{if(x.startsWith('JWT_SECRET=')){if(!j){j=true;return 'JWT_SECRET='+(x.slice(11)||c.randomBytes(32).toString('hex'))}return x}if(x.startsWith('PORT=')){port=true;return x}return x});if(!j)a.push('JWT_SECRET='+c.randomBytes(32).toString('hex'));if(!port)a.push('PORT=3551');fs.writeFileSync(p,a.filter((x,i)=>i<a.length-1||x!=='').join('\r\n')+'\r\n')"
if errorlevel 1 (
  echo Could not create or update .env.
  goto end
)
findstr /R /C:"^JWT_SECRET=.." "%BACKEND%.env" >nul
if errorlevel 1 (
  echo JWT_SECRET is missing or empty in .env.
  goto end
)
echo %G%Backend settings are ready.%R%

echo.
echo Starting Limbo Backend...
start "Limbo Backend" cmd /k "cd /d "%BACKEND%" ^&^& node index.js"
for /l %%i in (1,1,20) do (
  netstat -an | findstr /r /c:":3551 .*LISTENING" >nul && goto hosting
  timeout /t 1 /nobreak >nul
)
echo The backend did not start listening on port 3551.
echo Check the Limbo Backend window for the error.
goto end

:hosting
echo.
echo %G%Limbo Backend is available on port 3551.%R%
echo Local API: http://127.0.0.1:3551
echo XMPP chat: port 5222
echo.
echo Other devices on your LAN or Radmin VPN can connect using one of these addresses:
node -e "for(const [n,l] of Object.entries(require('os').networkInterfaces()))for(const a of l)if(a.family==='IPv4'&&!a.internal)console.log('  '+a.address+'  '+n)"
echo.
echo Keep the Limbo Backend window open while playing.
echo You can close this launcher now; the backend runs in its own window.
goto finish

:node
where node >nul 2>&1 && exit /b 0
if exist "%ProgramFiles%\nodejs\node.exe" goto nodepath
where winget >nul 2>&1 || goto nodemissing
echo Installing Node.js LTS ^(Windows may ask for permission^)...
winget install -e --id OpenJS.NodeJS.LTS --source winget --silent --accept-package-agreements --accept-source-agreements
if not exist "%ProgramFiles%\nodejs\node.exe" goto nodemissing
:nodepath
set "PATH=%ProgramFiles%\nodejs;%PATH%"
exit /b 0
:nodemissing
echo Node.js is not installed and winget could not install it.
echo Get Node.js LTS from https://nodejs.org and run this again.
exit /b 1

:banner
echo.
echo %C% _     _           _                 %R%
echo %C%^| ^|   ^| ^|         ^| ^|                %R%
echo %C%^| ^|   ^| ^| ___  ___^| ^|__   ___        %R%
echo %C%^| ^|   ^| ^|/ _ \/ __^| '_ \ / _ \       %R%
echo %C%^| ^|___^| ^|  __/ (__^| ^| ^| ^| (_) ^|      %R%
echo %C% \_____/_^|\___^|\___^|_^| ^|_^|\___/       %R%
echo.
echo              %Y%OT6.5 BACKEND SERVER%R%
echo.
exit /b

:end
echo.
pause
:finish
exit /b
