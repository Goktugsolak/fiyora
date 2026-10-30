@echo off
rem Fiyora - tek tikla sunum baslatici. Cift tiklayin; durdurmak icin bu pencerede Ctrl+C.
rem Yeniden derlemeyi zorlamak icin: SITEYI-BASLAT.bat --rebuild
chcp 65001 >nul
title Fiyora
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js bulunamadi. https://nodejs.org adresinden Node.js 20 veya ustunu kurun.
  echo.
  pause
  exit /b 1
)

node scripts\start-presentation.mjs %*
if errorlevel 1 (
  echo.
  pause
)
