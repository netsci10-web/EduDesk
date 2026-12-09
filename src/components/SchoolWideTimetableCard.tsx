import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Sparkles,
  Table2,
} from 'lucide-react';
import { PERIOD_SLOT_TIMES } from '../data/initialData';
import {
  fetchNeisSchoolWideDailyTimetable,
  type SchoolWideDailyTimetableResult,
} from '../services/environmentApi';
import type { NeisConfig } from '../types/widget';

interface SchoolWideTimetableCardProps {
  neisConfig: NeisConfig;
  schoolYear: string;
  semester: '1' | '2';
  now: Date;
  activePeriod?: number;
  hasSchoolConfigured: boolean;
  onOpenNeisModal: () => void;
  compact?: boolean;
}

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'] as const;

function getLocalIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function shiftDateIso(dateIso: string, delta: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + delta);
  return getLocalIso(dt);
}

function getKoreanWeekday(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return DAY_NAMES[dt.getDay()] ?? '';
}

function getSubjectTintClass(subject: string, isMatch: boolean): string {
  if (isMatch) {
    return 'bg-amber-200/90 dark:bg-amber-600/50 text-amber-950 dark:text-amber-50 font-bold ring-1 ring-inset ring-amber-500';
  }
  if (!subject) return 'text-slate-300 dark:text-slate-700';
  if (/체육/.test(subject)) {
    return 'bg-emerald-50/85 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-300 font-semibold';
  }
  if (/영어/.test(subject)) {
    return 'bg-sky-50/85 dark:bg-sky-950/45 text-sky-800 dark:text-sky-300 font-semibold';
  }
  if (/음악|미술/.test(subject)) {
    return 'bg-violet-50/80 dark:bg-violet-950/40 text-violet-800 dark:text-violet-300 font-medium';
  }
  if (/과학|실과/.test(subject)) {
    return 'bg-teal-50/80 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 font-medium';
  }
  if (/창체|자율|동아리|진로|봉사/.test(subject)) {
    return 'bg-amber-50/75 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 font-medium';
  }
  return 'text-slate-800 dark:text-slate-200 font-medium';
}

export const SchoolWideTimetableCard: React.FC<SchoolWideTimetableCardProps> = ({
  neisConfig,
  schoolYear,
  semester,
  now,
  activePeriod,
  hasSchoolConfigured,
  onOpenNeisModal,
  compact = false,
}) => {
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [gradeFilter, setGradeFilter] = useState<string>('전체');
  const [subjectSearch, setSubjectSearch] = useState<string>('');
  const [data, setData] = useState<SchoolWideDailyTimetableResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTimetable = useCallback(
    async (dateStr: string, forceRefresh = false) => {
      if (!hasSchoolConfigured) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetchNeisSchoolWideDailyTimetable(
          neisConfig,
          dateStr,
          schoolYear,
          semester,
          forceRefresh
        );
        setData(res);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'NEIS에서 전교 시간표를 불러오는 중 오류가 발생했습니다.'
        );
      } finally {
        setLoading(false);
      }
    },
    [hasSchoolConfigured, neisConfig, schoolYear, semester]
  );

  useEffect(() => {
    void loadTimetable(selectedDate, false);
  }, [selectedDate, loadTimetable]);

  const normalizedQuery = subjectSearch.trim().toLowerCase();

  const visibleClasses = useMemo(() => {
    if (!data) return [];
    return data.classes.filter((cls) => {
      if (gradeFilter !== '전체' && cls.grade !== gradeFilter) return false;
      if (!normalizedQuery) return true;
      if (cls.label.toLowerCase().includes(normalizedQuery)) return true;
      return Object.values(cls.periods).some((subj) =>
        subj.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [data, gradeFilter, normalizedQuery]);

  // Determine how many periods to show (6 by default, 7 if any class has 7th period)
  const periodColumns = useMemo(() => {
    const has7 = (data?.classes ?? []).some((c) => Boolean(c.periods[7]));
    return has7 ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6];
  }, [data]);

  // Active period subject distribution summary
  const activePeriodSummary = useMemo(() => {
    if (!data || !activePeriod || selectedDate !== todayIso) return [];
    const counts = new Map<string, number>();
    data.classes.forEach((cls) => {
      const subj = cls.periods[activePeriod];
      if (!subj) return;
      counts.set(subj, (counts.get(subj) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [data, activePeriod, selectedDate, todayIso]);

  const totalFilledClasses = useMemo(
    () => (data?.classes ?? []).filter((c) => Object.keys(c.periods).length > 0).length,
    [data]
  );

  const isViewingToday = selectedDate === todayIso;

  return (
    <section className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Table2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              전교 당일 시간표 모음
            </h2>
            {hasSchoolConfigured && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                NEIS 연동 · {neisConfig.schoolName}
              </span>
            )}
            {isViewingToday && activePeriod && activePeriod >= 1 && activePeriod <= 6 && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                현재 {activePeriod}교시
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            전 학년·학급 1~6교시 실시간 교과 현황 (과목 검색으로 체육·영어·전담 및 보결 확인)
          </p>
        </div>

        {/* Date Picker & Refresh */}
        {hasSchoolConfigured && (
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateIso(d, -1))}
              title="이전 날짜"
              className="p-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <div className="relative inline-flex items-center">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                className="px-2 py-1 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100"
              />
              <span className="ml-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                ({getKoreanWeekday(selectedDate)})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateIso(d, 1))}
              title="다음 날짜"
              className="p-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            {!isViewingToday && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayIso)}
                className="px-2 py-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                오늘
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadTimetable(selectedDate, true)}
              disabled={loading}
              title="NEIS에서 전교 시간표 다시 불러오기"
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            </button>
          </div>
        )}
      </div>

      {!hasSchoolConfigured ? (
        <div className="py-10 text-center space-y-2.5">
          <Calendar className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            학교 NEIS 연동 후 전 학년·학급 당일 시간표가 자동으로 불러와집니다.
          </p>
          <button
            type="button"
            onClick={onOpenNeisModal}
            className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            학교 NEIS 연동하기
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {/* Grade Filter + Subject Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => setGradeFilter('전체')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  gradeFilter === '전체'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                전교 ({data?.classes.length ?? 0}학급)
              </button>
              {(data?.grades ?? ['1', '2', '3', '4', '5', '6']).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGradeFilter(g)}
                  className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors ${
                    gradeFilter === g
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {g}학년
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={subjectSearch}
                onChange={(e) => setSubjectSearch(e.target.value)}
                placeholder="과목·학급 검색 (예: 체육, 영어, 5-1)"
                className="pl-7 pr-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 w-52 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Fallback Date Notice */}
          {data?.fallbackNotice && (
            <div className="px-3 py-1.5 rounded-lg bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 flex items-center gap-1.5 text-[11px] text-amber-800 dark:text-amber-200">
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{data.fallbackNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* Timetable Matrix */}
          {loading && !data ? (
            <div className="py-10 text-center text-xs text-slate-400">
              NEIS에서 {neisConfig.schoolName} 전 학급 당일 시간표를 불러오는 중...
            </div>
          ) : visibleClasses.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              {data && data.classes.length > 0
                ? '검색 조건에 맞는 학급이나 교과가 없습니다.'
                : '선택한 날짜에 등록된 NEIS 시간표가 없습니다.'}
            </div>
          ) : (
            <div
              className={`overflow-x-auto widget-scroll rounded-lg border border-slate-200/90 dark:border-slate-800 ${
                compact ? 'max-h-[340px] overflow-y-auto' : 'max-h-[540px] overflow-y-auto'
              }`}
            >
              <table className="w-full text-center border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2 px-2.5 w-16 text-left font-bold text-slate-600 dark:text-slate-300 sticky left-0 bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
                      학급
                    </th>
                    {periodColumns.map((p) => {
                      const isCurrent = isViewingToday && activePeriod === p;
                      const slot = PERIOD_SLOT_TIMES[p];
                      return (
                        <th
                          key={p}
                          className={`py-1.5 px-2 min-w-[74px] font-semibold border-l border-slate-200/80 dark:border-slate-800 ${
                            isCurrent
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <div className="font-bold">{p}교시</div>
                          {slot && (
                            <div className="text-[10px] font-mono tabular-nums font-normal opacity-75">
                              {slot.start}
                            </div>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {visibleClasses.map((cls, idx) => {
                    const prevGrade = idx > 0 ? visibleClasses[idx - 1].grade : cls.grade;
                    const isNewGradeGroup = idx > 0 && prevGrade !== cls.grade;
                    return (
                      <tr
                        key={cls.label}
                        className={`${
                          isNewGradeGroup
                            ? 'border-t-2 border-slate-300/90 dark:border-slate-700'
                            : 'border-t border-slate-100 dark:border-slate-800/80'
                        } hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors`}
                      >
                        <td className="py-1.5 px-2.5 text-left font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200 sticky left-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                          {cls.grade}-{cls.classNm}
                        </td>
                        {periodColumns.map((p) => {
                          const subj = cls.periods[p] || '';
                          const isCurrent = isViewingToday && activePeriod === p;
                          const isMatch =
                            Boolean(normalizedQuery) &&
                            subj.toLowerCase().includes(normalizedQuery);
                          return (
                            <td
                              key={p}
                              title={subj ? `${cls.grade}학년 ${cls.classNm}반 ${p}교시: ${subj}` : ''}
                              className={`py-1.5 px-1.5 border-l border-slate-100 dark:border-slate-800/70 truncate max-w-[110px] ${
                                isCurrent && !isMatch ? 'bg-blue-50/40 dark:bg-blue-950/25' : ''
                              }`}
                            >
                              <span
                                className={`inline-block w-full px-1.5 py-0.5 rounded text-[11px] truncate ${getSubjectTintClass(
                                  subj,
                                  isMatch
                                )}`}
                              >
                                {subj || '—'}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Footer Summary Strip */}
          {data && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex items-center flex-wrap gap-1.5">
                <span className="font-mono tabular-nums">
                  표시 {visibleClasses.length}학급 (시간표 보유 {totalFilledClasses}학급)
                </span>
                {activePeriodSummary.length > 0 && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700">|</span>
                    <span className="font-semibold text-teal-700 dark:text-teal-400">
                      {activePeriod}교시 현황:
                    </span>
                    {activePeriodSummary.map(([subj, cnt]) => (
                      <span
                        key={subj}
                        className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium"
                      >
                        {subj} {cnt}
                      </span>
                    ))}
                  </>
                )}
              </div>
              <span className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500">
                기준일 {data.resolvedDate} · 갱신 {data.fetchedAt}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
