import React, { useCallback, useEffect, useState } from 'react';
import {
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  type UserCredential,
} from 'firebase/auth';
import { CheckCircle2, Copy, LogIn, RefreshCw, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

export const ElectronAuthScreen: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const deliverTokensToElectron = useCallback(async (result: UserCredential) => {
    const cred = GoogleAuthProvider.credentialFromResult(result);
    const idToken = cred?.idToken ?? null;
    const accessToken = cred?.accessToken ?? null;

    if (!idToken && !accessToken) {
      setErrorMsg('Google 인증 토큰을 가져오지 못했습니다. 다시 시도해 주세요.');
      return;
    }

    const payload = { idToken, accessToken };
    const encoded = btoa(JSON.stringify(payload));
    setManualCode(encoded);

    // 1. If running inside Electron preload context, deliver via IPC directly
    if (typeof window !== 'undefined' && window.electronAPI?.sendGoogleAuthResult) {
      try {
        await window.electronAPI.sendGoogleAuthResult(payload);
        setCompleted(true);
        return;
      } catch {
        // Fall through to HTTP loopback callback
      }
    }

    // 2. Deliver to Electron's localhost loopback callback server
    const params = new URLSearchParams(window.location.search);
    const callbackPort = params.get('callbackPort') || window.location.port || '43123';
    const endpoints = [
      `http://localhost:${callbackPort}/__electron_auth_callback`,
      '/__electron_auth_callback',
    ];

    let delivered = false;
    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          delivered = true;
          break;
        }
      } catch {
        // Try next candidate
      }
    }

    setCompleted(true);
    if (delivered) {
      window.setTimeout(() => {
        try {
          window.close();
        } catch {
          // Browser may keep tab open if opened externally
        }
      }, 900);
    }
  }, []);

  // Check if returning from signInWithRedirect
  useEffect(() => {
    let active = true;
    getRedirectResult(auth)
      .then((res) => {
        if (active && res) {
          setLoading(true);
          void deliverTokensToElectron(res).finally(() => {
            if (active) setLoading(false);
          });
        }
      })
      .catch(() => {
        // Ignore if no redirect was in flight
      });
    return () => {
      active = false;
    };
  }, [deliverTokensToElectron]);

  const handleStartGoogleLogin = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await deliverTokensToElectron(result);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Google 로그인에 실패했습니다.';
      if (raw.includes('popup-blocked')) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirErr) {
          setErrorMsg(
            redirErr instanceof Error ? redirErr.message : '리다이렉트 로그인에 실패했습니다.'
          );
        }
      } else if (raw.includes('popup-closed-by-user')) {
        setErrorMsg('로그인 창이 닫혔습니다. 아래 버튼을 눌러 다시 시도해 주세요.');
      } else if (raw.includes('auth/unauthorized-domain')) {
        setErrorMsg(
          `승인되지 않은 도메인(${window.location.hostname})입니다. 주소창이 http://localhost 로 시작하는지 확인해 주세요.`
        );
      } else {
        setErrorMsg(raw);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = async () => {
    if (!manualCode) return;
    try {
      await navigator.clipboard.writeText(manualCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-100 text-slate-900 flex items-center justify-center p-5 select-none">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-6 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">
              에듀데스크 — 안전한 Google 브라우저 인증
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Google 보안 정책에 따라 기본 웹 브라우저(Chrome·Edge)에서 로그인합니다
            </p>
          </div>
        </div>

        {completed ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-xs text-emerald-900 space-y-1 leading-relaxed">
                <div className="font-bold text-sm">Google 로그인이 완료되었습니다!</div>
                <p>
                  에듀데스크 데스크톱 앱으로 인증 정보가 전달되었습니다. 이제 이 브라우저 탭을 닫고
                  에듀데스크 앱으로 돌아가세요.
                </p>
              </div>
            </div>

            {manualCode && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2 text-xs">
                <div className="font-semibold text-slate-700">
                  혹시 앱에서 자동 로그인이 되지 않았나요?
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  학교 방화벽 등으로 자동 전달이 차단된 경우, 아래 인증 코드를 복사해 에듀데스크
                  설정 창의 &apos;인증 코드 붙여넣기&apos;에 입력하면 즉시 로그인됩니다.
                </p>
                <div className="flex items-center gap-1.5">
                  <input
                    readOnly
                    value={manualCode}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-[11px] text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copied ? '복사됨!' : '코드 복사'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
              아래 <strong>Google 계정으로 로그인</strong> 버튼을 클릭해 학교 또는 개인 Google
              계정을 선택해 주세요. 로그인이 끝나면 에듀데스크 앱에 자동으로 연결됩니다.
            </p>

            {errorMsg && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 leading-relaxed break-words">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleStartGoogleLogin()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Google 로그인 진행 중…
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  Google 계정으로 로그인 시작
                </>
              )}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
