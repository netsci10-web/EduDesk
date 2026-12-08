@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo =====================================================
echo   에듀데스크 - Windows Electron (.exe) 빌드
echo =====================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [오류] Node.js가 설치되어 있지 않습니다.
  echo https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행해 주세요.
  pause
  exit /b 1
)

echo [1/3] Electron 및 npm 패키지 설치 중...
call npm install
if errorlevel 1 (
  echo [오류] npm install 실패. 인터넷 연결을 확인해 주세요.
  pause
  exit /b 1
)

echo.
echo [2/3] Vite 빌드 및 Windows Electron(.exe) 패키징 중...
call npm run electron:build
if errorlevel 1 (
  echo [오류] Electron 빌드 실패
  pause
  exit /b 1
)

echo.
echo [3/3] 빌드 완료!
echo 생성된 실행파일 위치:
echo   - 무설치 포터블: dist-electron\에듀데스크-Portable-1.0.0.exe
echo   - 설치 프로그램: dist-electron\에듀데스크-Setup-1.0.0.exe
echo.
if exist "dist-electron" start "" "dist-electron"
pause
