import React, { useState } from 'react';
import { Check, RefreshCw, Search, X } from 'lucide-react';
import { EMPTY_MEAL } from '../data/initialData';
import {
  fetchNeisTodayMeal,
  fetchNeisWeekMeals,
  fetchNeisWeekTimetable,
  hasRegisteredNeisKey,
  searchNeisSchools,
} from '../services/environmentApi';
import type {
  MealInfo,
  NeisConfig,
  NeisSchoolSearchResult,
  TeacherAssignmentType,
  WeeklyMealDay,
  WeeklyTimetable,
} from '../types/widget';

interface NeisConnectModalProps {
  open: boolean;
  onClose: () => void;
  config: NeisConfig;
  grade: string;
  classNm: string;
  teacherType: TeacherAssignmentType;
  onSaveConfig: (cfg: NeisConfig) => void;
  onMealLoaded: (meal: MealInfo) => void;
  onWeeklyMealsLoaded: (weekMeals: WeeklyMealDay[]) => void;
  onWeeklyTimetableLoaded: (weekly: WeeklyTimetable) => void;
}

const OFFICE_OPTIONS = [
  { code: 'ALL', name: '전국 교육청' },
  { code: 'B10', name: '서울특별시교육청' },
  { code: 'J10', name: '경기도교육청' },
  { code: 'C10', name: '부산광역시교육청' },
  { code: 'D10', name: '대구광역시교육청' },
  { code: 'E10', name: '인천광역시교육청' },
  { code: 'F10', name: '광주광역시교육청' },
  { code: 'G10', name: '대전광역시교육청' },
  { code: 'H10', name: '울산광역시교육청' },
  { code: 'I10', name: '세종특별자치시교육청' },
  { code: 'K10', name: '강원특별자치도교육청' },
  { code: 'M10', name: '충청북도교육청' },
  { code: 'N10', name: '충청남도교육청' },
  { code: 'P10', name: '전북특별자치도교육청' },
  { code: 'Q10', name: '전라남도교육청' },
  { code: 'R10', name: '경상북도교육청' },
  { code: 'S10', name: '경상남도교육청' },
  { code: 'T10', name: '제주특별자치도교육청' },
];

export const NeisConnectModal: React.FC<NeisConnectModalProps> = ({
  open,
  onClose,
  config,
  grade,
  classNm,
  teacherType,
  onSaveConfig,
  onMealLoaded,
  onWeeklyMealsLoaded,
  onWeeklyTimetableLoaded,
}) => {
  const [form, setForm] = useState<NeisConfig>(config);
  const [searchOffice, setSearchOffice] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<NeisSchoolSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setSearching(true);
    try {
      const results = await searchNeisSchools(searchQuery, searchOffice);
      setSearchResults(results);
      if (results.length === 0) {
        setErrorMsg('일치하는 초등학교를 찾지 못했습니다. 학교명 일부로 다시 검색해 주세요.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '학교 검색에 실패했습니다.');
    } finally {
      setSearching(false);
    }
  };

  const selectSchool = (s: NeisSchoolSearchResult) => {
    setForm({
      officeCode: s.officeCode,
      schoolCode: s.schoolCode,
      schoolName: s.schoolName,
    });
    setSearchResults([]);
    setStatusMsg(`${s.schoolName} (${s.officeName}) 선택됨`);
  };

  const handleSyncNeis = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setLoading(true);
    try {
      onSaveConfig(form);
      const [liveMeal, liveWeekMeals] = await Promise.all([
        fetchNeisTodayMeal(form),
        fetchNeisWeekMeals(form),
      ]);
      if (liveMeal) {
        onMealLoaded(liveMeal);
      }
      if (liveWeekMeals.length > 0) {
        onWeeklyMealsLoaded(liveWeekMeals);
      }

      let ttLoaded = false;
      if (teacherType === 'homeroom') {
        const liveWeekly = await fetchNeisWeekTimetable(form, grade, classNm);
        if (liveWeekly) {
          onWeeklyTimetableLoaded(liveWeekly);
          ttLoaded = true;
        }
      }

      const hasAnyWeekMeal = liveWeekMeals.some((d) => d.dishes.length > 0);
      if (!liveMeal && !hasAnyWeekMeal && !ttLoaded) {
        setErrorMsg('오늘 날짜의 NEIS 급식·시간표 데이터가 없습니다. (주말·방학 또는 학교코드 확인)');
        return;
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'NEIS 연동 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              NEIS 학교 연동 (급식 · 시간표)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {hasRegisteredNeisKey()
                ? 'NEIS 인증키 사전 등록됨 · 별도 키 입력 없이 학교명만 검색하세요'
                : '학교명으로 초등학교를 검색해 급식과 시간표를 연동합니다'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4 mt-4 text-xs">
          {/* 학교명 실시간 검색 */}
          <form onSubmit={handleSearch} className="space-y-2">
            <label className="block font-medium text-slate-700 dark:text-slate-300">
              초등학교 검색
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={searchOffice}
                onChange={(e) => setSearchOffice(e.target.value)}
                className="w-36 px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {OFFICE_OPTIONS.map((o) => (
                  <option key={o.code} value={o.code}>
                    {o.name}
                  </option>
                ))}
              </select>
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="예: 한빛초, 가락초, 서울교대부설"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center gap-1 px-3 py-2 font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Search className="w-3.5 h-3.5" />
                {searching ? '검색 중' : '검색'}
              </button>
            </div>
          </form>

          {/* 검색 결과 목록 */}
          {searchResults.length > 0 && (
            <div className="max-h-44 overflow-y-auto widget-scroll border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
              {searchResults.map((s) => (
                <button
                  key={`${s.officeCode}-${s.schoolCode}`}
                  type="button"
                  onClick={() => selectSchool(s)}
                  className="w-full px-3 py-2 text-left hover:bg-teal-50/70 dark:hover:bg-teal-950/40 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {s.schoolName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {s.officeName} · {s.address}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    {s.schoolCode}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* 현재 선택된 학교 코드 확인 */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700 dark:text-slate-300">선택된 학교</span>
              <span className="font-semibold text-teal-700 dark:text-teal-400">
                {form.schoolName}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  시도교육청 코드
                </label>
                <input
                  value={form.officeCode}
                  onChange={(e) => setForm({ ...form, officeCode: e.target.value })}
                  className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  표준학교코드
                </label>
                <input
                  value={form.schoolCode}
                  onChange={(e) => setForm({ ...form, schoolCode: e.target.value })}
                  className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {teacherType === 'homeroom'
                ? `연동 대상: ${grade}학년 ${classNm}반 시간표 및 오늘의 급식 (대시보드 설정에서 학반 변경 가능)`
                : '전담교사 모드: 오늘의 학교 급식 식단을 불러옵니다.'}
            </div>
          </div>

          {statusMsg && (
            <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
              <Check className="w-3.5 h-3.5" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <p className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                onMealLoaded(EMPTY_MEAL);
                onWeeklyMealsLoaded([]);
                onClose();
              }}
              className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 underline"
            >
              식단 초기화
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                취소
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleSyncNeis}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                {loading ? '연동 중…' : '급식 · 시간표 불러오기'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
