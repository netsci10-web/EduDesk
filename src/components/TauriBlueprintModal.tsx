import React, { useMemo, useState } from 'react';
import {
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

const ELECTRON_BUILD_CMD = `npm install
npm run electron:build`;

const BUILD_WINDOWS_BAT = `@echo off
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
echo   - 무설치 포터블: dist-electron\\에듀데스크-Portable-1.0.0.exe
echo   - 설치 프로그램: dist-electron\\에듀데스크-Setup-1.0.0.exe
echo.
if exist "dist-electron" start "" "dist-electron"
pause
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
  buildResources: build
  output: dist-electron

files:
  - dist/**/*
  - electron/**/*
  - build/**/*
  - package.json

asar: true

win:
  icon: build/icon.ico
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
    summary: '프레임 없는 모니터 좌·우 가장자리 도킹, 40×168 엣지 탭 축소, 트레이 및 Google 로그인 지원',
    code: `// 포함된 핵심 기능:
// 1. 프레임 없는 투명 창으로 모니터 실제 좌/우 가장자리에 직접 도킹
// 2. '사이드바 접기' 또는 Alt+Space 시 실제 창이 40x168px 모니터 끝 탭으로 축소
// 3. 시계 더블클릭(시계만 보기) 시 창 크기 316x326px 자동 축소/복원
// 4. 작업표시줄 시스템 트레이 아이콘 & 항상 위 모드 전환
// 5. localhost:43123 내장 정적 서버로 localStorage 영구 보존 및 Firebase 인증 지원
// 6. Google 로그인 팝업 허용 + 외부 포털 링크 기본 브라우저 실행`,
  },
  {
    id: 'electron-preload',
    filename: 'electron/preload.cjs',
    summary: '렌더러와 Electron 메인 프로세스 간 안전한 contextBridge IPC 연결',
    code: `const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  setAlwaysOnTop: (enabled) => ipcRenderer.invoke('electron:set-always-on-top', Boolean(enabled)),
  setCompactMode: (compact) => ipcRenderer.invoke('electron:set-compact-mode', Boolean(compact)),
  getVersion: () => ipcRenderer.invoke('electron:get-version'),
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
    "electron:start": "electron .",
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
  const blob = new Blob([content.replace(/\n/g, '\r\n')], {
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Windows Electron (.exe) 빌드 구성 안내
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              소스를 내려받은 뒤 Node.js만으로 무설치 Portable .exe 및 Setup .exe를 바로 생성할 수 있습니다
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
              <div className="p-4 rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30">
                <div className="flex items-center gap-2 text-xs font-semibold text-teal-900 dark:text-teal-200">
                  <FolderArchive className="w-4 h-4 shrink-0" />
                  소스 다운로드 후 바로 .exe를 만들 수 있도록 Electron 빌드 구성이 완료되었습니다
                </div>
                <p className="text-xs text-teal-800/90 dark:text-teal-300/90 mt-1 leading-relaxed">
                  별도의 Rust나 C++ 컴파일러 없이 <span className="font-semibold">Node.js만 있으면</span> 됩니다.
                  프로젝트에 <span className="font-mono">electron/main.cjs</span>,{' '}
                  <span className="font-mono">electron/preload.cjs</span>,{' '}
                  <span className="font-mono">electron-builder.yml</span>,{' '}
                  <span className="font-mono">build/icon.ico</span>,{' '}
                  <span className="font-mono">build-windows.bat</span>가 모두 포함되어 있습니다.
                </p>
              </div>

              {/* Primary Local Electron Build */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <Terminal className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                    1. 소스 다운로드 후 내 Windows PC에서 .exe 만들기
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadTextFile('build-windows.bat', BUILD_WINDOWS_BAT)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      build-windows.bat 받기
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyText('cmd', ELECTRON_BUILD_CMD)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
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

                <ol className="list-decimal list-inside space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <li>이 프로젝트 소스를 ZIP으로 다운로드해 압축을 풉니다 (Windows에 Node.js LTS 설치 필요).</li>
                  <li>
                    압축을 푼 폴더에서 <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">build-windows.bat</span>을 더블클릭하거나, 터미널에서 아래 두 줄을 실행합니다.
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
                      dist-electron\에듀데스크-Portable-1.0.0.exe
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      바탕화면 바로가기 포함 설치파일 (관리자 권한 불필요)
                    </div>
                    <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 mt-0.5 break-all">
                      dist-electron\에듀데스크-Setup-1.0.0.exe
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <Cloud className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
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
                      <Monitor className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                      3. 빌드 없이 웹 앱 창 모드로 즉시 실행
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      빌드 과정 없이 현재 웹 주소를 Edge/Chrome 독립 창으로 바로 띄우는 Windows 배치 실행기입니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile('에듀데스크_윈도우_런처.bat', buildWindowsLauncherBat(appOrigin))
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap shrink-0 transition-colors"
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
                          ? 'border-teal-700 bg-teal-700 text-white'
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
