import React, { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { LogIn, RefreshCw, X } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

export const ElectronAuthScreen: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleStartGoogleLogin = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      await window.electronAPI?.sendGoogleAuthResult?.({
        idToken: cred?.idToken ?? null,
        accessToken: cred?.accessToken ?? null,
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Google 로그인에 실패했습니다.';
      if (raw.includes('popup-closed-by-user')) {
        setErrorMsg('로그인 창이 닫혔습니다. 아래 버튼을 눌러 다시 시도해 주세요.');
      } else if (raw.includes('auth/unauthorized-domain')) {
        setErrorMsg(
          `승인되지 않은 도메인(${window.location.hostname})입니다. Firebase 콘솔 → Authentication → 승인된 도메인에 localhost가 포함되어 있는지 확인해 주세요.`
        );
      } else {
        setErrorMsg(raw);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 flex items-center justify-center p-5 select-none">
      <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-lg p-6 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-base font-bold text-slate-900">에듀데스크 Google 계정 로그인</h1>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              아래 버튼을 누르면 Google 계정 선택 창이 열립니다. 로그인 완료 후 이 창은 자동으로 닫힙니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void window.electronAPI?.closeGoogleAuthWindow?.()}
            aria-label="창 닫기"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-xs text-red-700 leading-relaxed break-words">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleStartGoogleLogin()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Google 로그인 진행 중…
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                Google 계정으로 로그인
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void window.electronAPI?.closeGoogleAuthWindow?.()}
            className="w-full py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors"
          >
            취소하고 돌아가기
          </button>
        </div>
      </div>
    </div>
  );
};
