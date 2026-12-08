import React from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  School,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { QuickPortalsCard } from './QuickPortalsCard';
import type { NeisConfig, PortalLink } from '../types/widget';

interface NeisIntegrationHubProps {
  neisConfig: NeisConfig;
  schoolYear: string;
  semester: '1' | '2';
  neisSynced: boolean;
  neisSyncedAt?: string;
  mealsRefreshing: boolean;
  onRefreshMeals: () => void;
  onOpenNeisModal: () => void;
  onOpenSettings: () => void;
  cloudUser: { uid: string; displayName: string | null; email: string | null } | null;
  cloudAuthLoading: boolean;
  cloudSyncing: boolean;
  cloudSyncMessage: string | null;
  cloudError: string | null;
  lastCloudSyncAt: string | null;
  schoolMemberCount: number;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onBackupToCloud: () => void;
  onRestoreFromCloud: () => void;
  portals: PortalLink[];
  onUpdatePortals: (next: PortalLink[]) => void;
  onResetPortals: () => void;
}

export const NeisIntegrationHub: React.FC<NeisIntegrationHubProps> = ({
  neisConfig,
  schoolYear,
  semester,
  neisSynced,
  neisSyncedAt,
  mealsRefreshing,
  onRefreshMeals,
  onOpenNeisModal,
  onOpenSettings,
  cloudUser,
  cloudAuthLoading,
  cloudSyncing,
  cloudSyncMessage,
  cloudError,
  lastCloudSyncAt,
  schoolMemberCount,
  onSignInGoogle,
  onSignOutGoogle,
  onBackupToCloud,
  onRestoreFromCloud,
  portals,
  onUpdatePortals,
  onResetPortals,
}) => {
  const hasSchool = Boolean(neisConfig.officeCode.trim() && neisConfig.schoolCode.trim());

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* NEIS 학교 · 시간표 · 급식 연동 카드 */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <School className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    NEIS 나이스 학교 데이터 연동
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    교육부 NEIS 오픈 API로 학사일정·주간 시간표·급식 식단을 자동 동기화합니다
                  </p>
                </div>
              </div>
              {neisSynced && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  연동됨
                </span>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-1 text-xs">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {hasSchool ? neisConfig.schoolName : '연결된 학교가 없습니다'}
              </div>
              <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                {schoolYear}학년도 {semester}학기
                {neisConfig.phone ? ` · ${neisConfig.phone}` : ''}
                {neisSyncedAt ? ` · 최근 동기화 ${neisSyncedAt}` : ''}
              </div>
              {neisConfig.address && (
                <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                  {neisConfig.address}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenNeisModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              학교 선택 · NEIS 시간표/급식 불러오기
            </button>
            {hasSchool && (
              <button
                type="button"
                disabled={mealsRefreshing}
                onClick={onRefreshMeals}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${mealsRefreshing ? 'animate-spin' : ''}`} />
                식단 새로고침
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              상세 설정
            </button>
          </div>
        </section>

        {/* Firebase 클라우드 계정 연동 카드 */}
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  {cloudUser ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    교직원 계정 · 클라우드 실시간 동기화
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    교실 PC와 개인 노트북 간 시간표·메모·학교 공유 게시판을 실시간 동기화합니다
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-semibold shrink-0 ${
                  cloudUser
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {cloudUser ? '연결됨' : '미연결'}
              </span>
            </div>

            {cloudUser ? (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 text-xs space-y-1">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  {cloudUser.displayName || '교사 계정'} ({cloudUser.email})
                </div>
                <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                  {hasSchool ? `${neisConfig.schoolName} 연동 교직원 ${schoolMemberCount}명` : '학교 선택 시 같은 학교 교직원과 공유됩니다'}
                  {lastCloudSyncAt ? ` · 최근 동기화 ${lastCloudSyncAt}` : ''}
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Google 계정으로 로그인하면 개인 설정, 학반 시간표, 학생 특이사항, 학교 공유 일정 및 게시판이 안전하게 보관·동기화됩니다.
              </div>
            )}

            {cloudSyncMessage && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {cloudSyncMessage}
              </p>
            )}
            {cloudError && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{cloudError}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {cloudUser ? (
              <>
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={onBackupToCloud}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {cloudSyncing ? '백업 중…' : '지금 백업'}
                </button>
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={onRestoreFromCloud}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  불러오기
                </button>
                <button
                  type="button"
                  disabled={cloudAuthLoading}
                  onClick={onSignOutGoogle}
                  className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  로그아웃
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={cloudAuthLoading}
                onClick={onSignInGoogle}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                <LogIn className="w-3.5 h-3.5" />
                {cloudAuthLoading ? '로그인 창 여는 중…' : 'Google 계정으로 로그인'}
              </button>
            )}
          </div>
        </section>
      </div>

      {/* 주요 업무 포털 빠른 실행 & 순서 편집 */}
      <QuickPortalsCard
        portals={portals}
        onUpdatePortals={onUpdatePortals}
        onResetPortals={onResetPortals}
      />
    </div>
  );
};
