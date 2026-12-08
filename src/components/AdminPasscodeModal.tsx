import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import {
  changeAdminPasscode,
  getAdminPasscodeStatus,
  setNewAdminPasscode,
  verifyAdminPasscode,
} from '../services/adminAuth';

interface AdminPasscodeModalProps {
  mode: 'unlock' | 'change' | null;
  onClose: () => void;
  onUnlocked: (changedInitialPassword: boolean) => void;
  onPasswordChanged?: () => void;
}

export const AdminPasscodeModal: React.FC<AdminPasscodeModalProps> = ({
  mode,
  onClose,
  onUnlocked,
  onPasswordChanged,
}) => {
  const [step, setStep] = useState<'verify' | 'force-change' | 'change'>('verify');
  const [initialized, setInitialized] = useState(false);

  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!mode) return;
    const status = getAdminPasscodeStatus();
    setInitialized(status.initialized);
    setStep(mode === 'change' ? 'change' : 'verify');
    setCurrentPass('');
    setNewPass('');
    setConfirmPass('');
    setShowCurrent(false);
    setShowNew(false);
    setSubmitting(false);
    setErrorMsg(null);
  }, [mode]);

  if (!mode) return null;

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPass) {
      setErrorMsg('암호를 입력해 주세요.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await verifyAdminPasscode(currentPass);
      if (!res.ok) {
        setErrorMsg('관리자 암호가 올바르지 않습니다.');
        return;
      }
      if (res.mustChangePassword) {
        setStep('force-change');
        setNewPass('');
        setConfirmPass('');
        return;
      }
      onUnlocked(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleForceChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 4) {
      setErrorMsg('새 암호는 4자 이상으로 입력해 주세요.');
      return;
    }
    if (newPass !== confirmPass) {
      setErrorMsg('새 암호와 확인 암호가 일치하지 않습니다.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await setNewAdminPasscode(newPass);
      if (!res.ok) {
        setErrorMsg(res.error || '암호 변경에 실패했습니다.');
        return;
      }
      onUnlocked(true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPass) {
      setErrorMsg('현재 관리자 암호를 입력해 주세요.');
      return;
    }
    if (newPass.length < 4) {
      setErrorMsg('새 암호는 4자 이상으로 입력해 주세요.');
      return;
    }
    if (newPass !== confirmPass) {
      setErrorMsg('새 암호와 확인 암호가 일치하지 않습니다.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await changeAdminPasscode(currentPass, newPass);
      if (!res.ok) {
        setErrorMsg(res.error || '암호 변경에 실패했습니다.');
        return;
      }
      onPasswordChanged?.();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 text-xs"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300 shrink-0">
              {step === 'force-change' ? (
                <KeyRound className="w-4 h-4" />
              ) : step === 'change' ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {step === 'force-change'
                  ? '초기 암호 변경 (필수)'
                  : step === 'change'
                  ? '교무·관리자 암호 변경'
                  : '교무·관리자용 접속 인증'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {step === 'force-change'
                  ? '첫 접속 시 보안을 위해 새 암호로 반드시 변경해야 합니다.'
                  : step === 'change'
                  ? '현재 암호 확인 후 새 관리자 암호를 설정합니다.'
                  : '교무·관리자 대시보드 진입을 위해 암호를 입력하세요.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="창 닫기"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'verify' && !initialized && (
          <div className="mb-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
            최초 접속입니다. 초기 관리자 암호를 입력하면 새 암호 변경 화면으로 이동합니다.
          </div>
        )}

        {step === 'force-change' && (
          <div className="mb-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/70 px-3 py-2 text-[11px] text-teal-800 dark:text-teal-300 leading-relaxed">
            초기 암호 확인이 완료되었습니다. 앞으로 사용할 새 관리자 암호(4자 이상)를 설정해 주세요.
          </div>
        )}

        {errorMsg && (
          <div className="mb-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3 py-2 text-[11px] text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {step === 'verify' && (
          <form onSubmit={(e) => void handleVerifySubmit(e)} className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                관리자 암호
              </label>
              <div className="relative">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  autoFocus
                  value={currentPass}
                  onChange={(e) => setCurrentPass(e.target.value)}
                  placeholder="암호 입력"
                  className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label={showCurrent ? '암호 숨기기' : '암호 보기'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold disabled:opacity-50"
              >
                {submitting ? '확인 중…' : '확인'}
              </button>
            </div>
          </form>
        )}

        {step === 'force-change' && (
          <form onSubmit={(e) => void handleForceChangeSubmit(e)} className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                새 관리자 암호 (4자 이상)
              </label>
              <div className="relative">
                <input
                  type={showNew ? 'text' : 'password'}
                  autoFocus
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="새 암호 입력"
                  className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? '암호 숨기기' : '암호 보기'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                새 관리자 암호 확인
              </label>
              <input
                type={showNew ? 'text' : 'password'}
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                placeholder="새 암호 다시 입력"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold disabled:opacity-50"
              >
                {submitting ? '저장 중…' : '암호 변경 후 접속'}
              </button>
            </div>
          </form>
        )}

        {step === 'change' && (
          <form onSubmit={(e) => void handleChangeSubmit(e)} className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                현재 관리자 암호
              </label>
              <div className="relative">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  autoFocus
                  value={currentPass}
                  onChange={(e) => setCurrentPass(e.target.value)}
                  placeholder="현재 암호 입력"
                  className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label={showCurrent ? '암호 숨기기' : '암호 보기'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                새 관리자 암호 (4자 이상)
              </label>
              <div className="relative">
                <input
                  type={showNew ? 'text' : 'password'}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="새 암호 입력"
                  className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? '암호 숨기기' : '암호 보기'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                새 관리자 암호 확인
              </label>
              <input
                type={showNew ? 'text' : 'password'}
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                placeholder="새 암호 다시 입력"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold disabled:opacity-50"
              >
                {submitting ? '변경 중…' : '암호 변경'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
