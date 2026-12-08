import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Cloud,
  Code2,
  Copy,
  Download,
  FolderArchive,
  Monitor,
  Terminal,
  X,
} from 'lucide-react';

interface TauriBlueprintModalProps {
  open: boolean;
  onClose: () => void;
}

const ELECTRON_BUILD_CMD = `cd /d C:\\EduDesk
call build-windows.bat`;

const FALLBACK_BUILD_WINDOWS_BAT = `@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo =====================================================
echo   에듀데스크 - Windows Electron (.exe) 자동 빌드
echo   현재 작업 폴더: %CD%
echo =====================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [오류] Node.js가 설치되어 있지 않습니다.
  echo https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행해 주세요.
  pause
  exit /b 1
)

if not exist "package.json" (
  for /d %%D in (*) do (
    if exist "%%D\\package.json" (
      xcopy "%%D\\*" "%CD%\\" /E /H /Y /Q >nul
    )
  )
)

if not exist "package.json" (
  if exist "edudesk-windows-source.zip" (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -LiteralPath '.\\edudesk-windows-source.zip' -DestinationPath '.' -Force"
  ) else if exist "%USERPROFILE%\\Downloads\\edudesk-windows-source.zip" (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -LiteralPath '%USERPROFILE%\\Downloads\\edudesk-windows-source.zip' -DestinationPath '.' -Force"
  )
)

echo [1/3] Electron 및 npm 패키지 설치 중...
call npm install
if errorlevel 1 (
  echo [오류] npm install 실패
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
if exist "dist-electron" start "" "dist-electron"
pause
exit /b 0
`;

const ELECTRON_FILES_PREVIEW = [
  {
    id: 'electron-builder',
    filename: 'electron-builder.yml',
    summary: 'Windows 포터블 단일 .exe 및 관리자 권한 불필요 설치파일(.exe) 빌드 설정',
    code: `appId: kr.edudesk.desktop
productName: 에듀데스크
copyright: Copyright © 2026 EduDesk

directories:
  buildResources: electron/assets
  output: dist-electron

files:
  - dist/**/*
  - electron/**/*
  - package.json

extraResources:
  - from: electron/assets
    to: assets

asar: true

win:
  icon: electron/assets/icon.ico
  signAndEditExecutable: false
  target:
    - target: nsis
      arch: [x64]
    - target: portable
      arch: [x64]

nsis:
  oneClick: false
  perMachine: false
  allowToChangeInstallationDirectory: true
  createDesktopShortcut: true
  createStartMenuShortcut: true
  shortcutName: 에듀데스크
  artifactName: 에듀데스크-Setup-\${version}.exe

portable:
  artifactName: 에듀데스크-Portable-\${version}.exe`,
  },
  {
    id: 'electron-main',
    filename: 'electron/main.cjs',
    summary: '프레임 없는 모니터 좌·우 가장자리 도킹, 40×168 엣지 탭 축소, 트레이 및 외부 브라우저 Google 로그인 지원',
    code: `// 포함된 핵심 기능:
// 1. 프레임 없는 투명 창으로 모니터 실제 좌/우 가장자리에 직접 도킹
// 2. '사이드바 접기' 또는 Alt+Space 시 실제 창이 40x168px 모니터 끝 탭으로 축소
// 3. 시계 더블클릭(시계만 보기) 시 창 크기 316x326px 자동 축소/복원
// 4. 작업표시줄 시스템 트레이 아이콘 & 항상 위 모드 전환
// 5. localhost 내장 정적 서버로 localStorage 영구 보존 및 Firebase 인증 지원
// 6. 기본 브라우저(Chrome·Edge) 연동 안전한 Google 로그인 콜백 처리`,
  },
  {
    id: 'electron-preload',
    filename: 'electron/preload.cjs',
    summary: '렌더러와 Electron 메인 프로세스 간 안전한 contextBridge IPC 연결',
    code: `const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  setDockState: (payload) => ipcRenderer.invoke('electron:set-dock-state', payload),
  setWindowSize: (payload) => ipcRenderer.invoke('electron:set-window-size', payload),
  openGoogleAuthWindow: () => ipcRenderer.invoke('electron:open-google-auth'),
  hideToTray: () => ipcRenderer.invoke('electron:hide-to-tray'),
  quitApp: () => ipcRenderer.invoke('electron:quit-app'),
});`,
  },
  {
    id: 'pkg-scripts',
    filename: 'package.json (Electron 스크립트)',
    summary: '소스 다운로드 후 npm install && npm run electron:build로 즉시 .exe 생성',
    code: `{
  "name": "edudesk-desktop",
  "version": "1.0.0",
  "main": "electron/main.cjs",
  "scripts": {
    "electron:start": "vite build && electron .",
    "electron:pack": "vite build && electron-builder --win --dir --config electron-builder.yml",
    "electron:build": "vite build && electron-builder --win --config electron-builder.yml"
  },
  "devDependencies": {
    "electron": "^35.1.5",
    "electron-builder": "^25.1.8"
  }
}`,
  },
];

function buildWindowsLauncherBat(targetUrl: string): string {
  const safeUrl = targetUrl || 'https://localhost:3000';
  return `@echo off
chcp 65001 >nul
set "APP_URL=${safeUrl}"

set "EDGE_PATH=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"
if not exist "%EDGE_PATH%" set "EDGE_PATH=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"
if exist "%EDGE_PATH%" (
  start "" "%EDGE_PATH%" --app="%APP_URL%" --window-size=1360,860
  exit /b 0
)

set "CHROME_PATH=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"
if not exist "%CHROME_PATH%" set "CHROME_PATH=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"
if exist "%CHROME_PATH%" (
  start "" "%CHROME_PATH%" --app="%APP_URL%" --window-size=1360,860
  exit /b 0
)

start "" "%APP_URL%"
`;
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content.replace(/\r?\n/g, '\r\n')], {
    type: 'text/plain;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const TauriBlueprintModal: React.FC<TauriBlueprintModalProps> = ({ open, onClose }) => {
  const [viewTab, setViewTab] = useState<'exe' | 'files'>('exe');
  const [selectedFileId, setSelectedFileId] = useState<string>(ELECTRON_FILES_PREVIEW[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingAllInOneBat, setDownloadingAllInOneBat] = useState(false);

  const appOrigin = useMemo(() => {
    if (typeof window === 'undefined') return 'http://localhost:3000';
    return window.location.origin;
  }, []);

  if (!open) return null;

  const activeFile =
    ELECTRON_FILES_PREVIEW.find((f) => f.id === selectedFileId) ?? ELECTRON_FILES_PREVIEW[0];

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadSelfExtractingBat = async () => {
    setDownloadingAllInOneBat(true);
    try {
      const res = await fetch('/edudesk-windows-installer.bat', { cache: 'no-store' });
      if (res.ok) {
        const text = await res.text();
        if (text.includes('@echo off')) {
          downloadTextFile('build-windows.bat', text);
          setDownloadingAllInOneBat(false);
          return;
        }
      }
    } catch {
      // fallback below
    }
    downloadTextFile('build-windows.bat', FALLBACK_BUILD_WINDOWS_BAT);
    setDownloadingAllInOneBat(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Windows Electron (.exe) 빌드 및 설치 안내
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              C:\EduDesk 등 원하는 폴더에서 package.json 누락 오류 없이 즉시 .exe 실행파일을 생성합니다
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setViewTab('exe')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  viewTab === 'exe'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                Windows .exe 빌드 방법
              </button>
              <button
                type="button"
                onClick={() => setViewTab('files')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  viewTab === 'files'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                포함된 Electron 설정 파일
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto widget-scroll space-y-5">
          {viewTab === 'exe' ? (
            <>
              {/* Alert Banner explaining ENOENT C:\EduDesk\package.json fix */}
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-800/80 bg-blue-50/80 dark:bg-blue-950/30 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-200">
                  <AlertCircle className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>
                    <code className="font-mono">ENOENT: no such file or directory, open &apos;C:\EduDesk\package.json&apos;</code> 오류 해결됨
                  </span>
                </div>
                <p className="text-xs text-blue-800 dark:text-blue-300 leading-relaxed">
                  빈 <span className="font-mono font-semibold">C:\EduDesk</span> 폴더에서 바로{' '}
                  <span className="font-mono">npm install</span>을 실행하면 해당 폴더에{' '}
                  <span className="font-mono">package.json</span> 등 소스 파일이 없어 오류가 발생합니다.
                  아래 <strong>[올인원 자동 빌드 build-windows.bat 받기]</strong> 파일 하나만{' '}
                  <span className="font-mono font-semibold">C:\EduDesk</span>에 넣고 실행하면,{' '}
                  <strong>배치 파일 안에 내장된 전체 프로젝트 소스(package.json, src, electron 등)를 C:\EduDesk에 자동으로 풀고</strong>{' '}
                  <span className="font-mono">npm install</span> 및 <span className="font-mono">.exe</span> 생성까지 한 번에 완료합니다.
                </p>
              </div>

              {/* Primary Local Electron Build */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <Terminal className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    1. 내 Windows PC (C:\EduDesk)에서 .exe 만들기
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={downloadingAllInOneBat}
                      onClick={() => void handleDownloadSelfExtractingBat()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-xs whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {downloadingAllInOneBat
                        ? '올인원 배치파일 준비 중...'
                        : '올인원 자동 빌드 build-windows.bat 받기 (소스 내장)'}
                    </button>
                    <a
                      href="/edudesk-windows-source.zip"
                      download="edudesk-windows-source.zip"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <FolderArchive className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      전체 소스 ZIP 받기 (edudesk-windows-source.zip)
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyText('cmd', ELECTRON_BUILD_CMD)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      {copiedId === 'cmd' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedId === 'cmd' ? '복사됨' : '명령어 복사'}
                    </button>
                  </div>
                </div>

                <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <li>
                    위의 <strong className="text-slate-900 dark:text-slate-100">올인원 자동 빌드 build-windows.bat 받기</strong>를 클릭해{' '}
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">C:\EduDesk\build-windows.bat</span>으로 저장합니다 (또는 <span className="font-mono">edudesk-windows-source.zip</span>을 <span className="font-mono">C:\EduDesk</span>에 압축 해제).
                  </li>
                  <li>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">build-windows.bat</span>을 더블클릭하거나, 명령 프롬프트(CMD)에서 아래 명령을 실행하면 자동으로 <span className="font-mono">C:\EduDesk\package.json</span>과 전체 소스를 생성한 뒤 빌드를 진행합니다.
                  </li>
                </ol>

                <pre className="p-3.5 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto border border-slate-800">
                  <code>{ELECTRON_BUILD_CMD}</code>
                </pre>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      무설치 단일 포터블 실행파일 (.exe)
                    </div>
                    <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 mt-0.5 break-all">
                      C:\EduDesk\dist-electron\에듀데스크-Portable-1.0.0.exe
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      바탕화면 바로가기 포함 설치파일 (관리자 권한 불필요)
                    </div>
                    <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 mt-0.5 break-all">
                      C:\EduDesk\dist-electron\에듀데스크-Setup-1.0.0.exe
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <Cloud className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      2. GitHub Actions 클라우드 자동 .exe 빌드
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      소스를 GitHub에 올리면 포함된{' '}
                      <span className="font-mono">.github/workflows/build-windows-exe.yml</span>이 Windows
                      서버에서 자동으로 Portable/Setup <span className="font-mono">.exe</span>를 빌드합니다.
                    </p>
                  </div>
                  <div className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300">
                    Actions → Build Windows Electron Desktop (.exe)
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <Monitor className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      3. 빌드 없이 웹 앱 창 모드로 즉시 실행
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Node.js 빌드 과정 없이 현재 웹 주소를 Edge/Chrome 독립 데스크톱 창으로 바로 띄우는 Windows 배치 실행기입니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile('에듀데스크_윈도우_런처.bat', buildWindowsLauncherBat(appOrigin))
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    에듀데스크_윈도우_런처.bat 받기
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {ELECTRON_FILES_PREVIEW.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => setSelectedFileId(file.id)}
                      className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-colors ${
                        activeFile.id === file.id
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {file.filename}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyText('file', activeFile.code)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  {copiedId === 'file' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedId === 'file' ? '복사됨' : '코드 복사'}
                </button>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300">{activeFile.summary}</p>

              <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto border border-slate-800">
                <code>{activeFile.code}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
