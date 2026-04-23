@echo off
SET PATH=%APPDATA%\npm;%PATH%
SET ROOT=%~dp0

echo Iniciando contenedores Docker...
docker compose up -d

echo Iniciando API...
start "ifacrono-api" /D "%ROOT%apps\api" cmd /k "npx tsx src/server.ts"

echo Iniciando Web...
start "ifacrono-web" /D "%ROOT%apps\web" cmd /k "npx vite"

echo.
echo  API  -^> http://localhost:3001/health
echo  Web  -^> http://localhost:5173
echo.
