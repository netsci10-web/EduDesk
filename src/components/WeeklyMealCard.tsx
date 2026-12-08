import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { WeeklyMealDay } from '../types/widget';

interface WeeklyMealCardProps {
  schoolName: string;
  weeklyMeals: WeeklyMealDay[];
  now: Date;
  mealsRefreshing: boolean;
  hasSchoolConfigured: boolean;
  onRefreshMeals: () => void;
  onOpenNeisModal: () => void;
}

type FitTier = 'normal' | 's10' | 's9_5' | 's9' | 's8_5' | 's8' | 'wrap';

const FIT_CANDIDATES: Array<{ tier: Exclude<FitTier, 'normal' | 'wrap'>; px: number; trackingPx: number }> = [
  { tier: 's10', px: 10, trackingPx: -0.3 },
  { tier: 's9_5', px: 9.5, trackingPx: -0.35 },
  { tier: 's9', px: 9, trackingPx: -0.4 },
  { tier: 's8_5', px: 8.5, trackingPx: -0.45 },
  { tier: 's8', px: 8, trackingPx: -0.5 },
];

const FIT_TIER_CLASS: Record<FitTier, string> = {
  normal: 'text-[11px] whitespace-nowrap',
  s10: 'text-[10px] tracking-[-0.03em] whitespace-nowrap',
  s9_5: 'text-[9.5px] tracking-[-0.035em] whitespace-nowrap',
  s9: 'text-[9px] tracking-[-0.04em] whitespace-nowrap',
  s8_5: 'text-[8.5px] tracking-[-0.045em] whitespace-nowrap',
  s8: 'text-[8px] tracking-[-0.05em] whitespace-nowrap',
  wrap: 'text-[11px] break-all [overflow-wrap:anywhere]',
};

let sharedMeasureCtx: CanvasRenderingContext2D | null = null;
function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (sharedMeasureCtx) return sharedMeasureCtx;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  sharedMeasureCtx = canvas.getContext('2d');
  return sharedMeasureCtx;
}

function measureDishFit(name: string, availWidth: number, fontFamily: string): FitTier {
  if (!name || availWidth <= 20) return 'wrap';
  const ctx = getMeasureCtx();
  if (!ctx) return 'wrap';

  const basePx = 11;
  ctx.font = `400 ${basePx}px ${fontFamily}`;
  const fullWidth = ctx.measureText(name).width;
  if (fullWidth <= availWidth - 1) return 'normal';

  // Measure the width of 3 typical Korean characters at 11px to detect <= 3-char overflow
  const threeCharWidth = ctx.measureText('가나다').width;
  const overflow = fullWidth - availWidth;

  if (overflow <= threeCharWidth) {
    const charCount = Math.max(1, name.length - 1);
    for (const c of FIT_CANDIDATES) {
      ctx.font = `400 ${c.px}px ${fontFamily}`;
      const adjustedWidth = ctx.measureText(name).width + charCount * c.trackingPx;
      if (adjustedWidth <= availWidth - 1) {
        return c.tier;
      }
    }
    return 's8';
  }

  return 'wrap';
}

interface WeeklyDayCellListProps {
  day: WeeklyMealDay;
  hasAnyDish: boolean;
}

const WeeklyDayCellList: React.FC<WeeklyDayCellListProps> = ({ day, hasAnyDish }) => {
  const listRef = useRef<HTMLUListElement | null>(null);
  const [tiers, setTiers] = useState<FitTier[]>([]);

  const recompute = useCallback(() => {
    const el = listRef.current;
    if (!el || day.dishes.length === 0) return;
    const availWidth = el.clientWidth;
    if (availWidth <= 0) return;
    const fontFamily = window.getComputedStyle(el).fontFamily || 'sans-serif';
    const next = day.dishes.map((dish) => measureDishFit(dish.name, availWidth, fontFamily));
    setTiers((prev) =>
      prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next
    );
  }, [day.dishes]);

  useLayoutEffect(() => {
    recompute();
  }, [recompute]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => recompute());
    ro.observe(el);
    let active = true;
    document.fonts?.ready.then(() => {
      if (active) recompute();
    });
    return () => {
      active = false;
      ro.disconnect();
    };
  }, [recompute]);

  if (day.dishes.length === 0) {
    return (
      <div className="py-4 text-center text-[10px] text-slate-400 dark:text-slate-500">
        {hasAnyDish ? '식단 없음' : '-'}
      </div>
    );
  }

  return (
    <ul ref={listRef} className="space-y-1 leading-snug text-slate-800 dark:text-slate-200">
      {day.dishes.map((dish, idx) => {
        const tier = tiers[idx] ?? 'wrap';
        return (
          <li
            key={`${day.date}-${dish.name}-${idx}`}
            className={FIT_TIER_CLASS[tier]}
            title={dish.name}
          >
            {dish.name}
          </li>
        );
      })}
    </ul>
  );
};

function formatDotDate(isoDate: string): string {
  if (!isoDate || isoDate.length < 10) return '';
  const m = Number(isoDate.slice(5, 7));
  const d = Number(isoDate.slice(8, 10));
  if (Number.isNaN(m) || Number.isNaN(d)) return '';
  return `${m}.${d}`;
}

export const WeeklyMealCard: React.FC<WeeklyMealCardProps> = ({
  schoolName,
  weeklyMeals,
  now,
  mealsRefreshing,
  hasSchoolConfigured,
  onRefreshMeals,
  onOpenNeisModal,
}) => {
  const todayIsoDate = useMemo(
    () =>
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`,
    [now]
  );

  // Build fallback Mon-Fri skeleton dates when weeklyMeals hasn't loaded yet
  const displayDays: WeeklyMealDay[] = useMemo(() => {
    if (weeklyMeals.length === 5) return weeklyMeals;
    const diffToMon = now.getDay() === 0 ? -6 : 1 - now.getDay();
    const mon = new Date(now);
    mon.setDate(now.getDate() + diffToMon);
    const labels = ['월', '화', '수', '목', '금'] as const;
    return ([0, 1, 2, 3, 4] as const).map((idx) => {
      const d = new Date(mon);
      d.setDate(mon.getDate() + idx);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      return {
        dayIdx: idx,
        date: iso,
        dayLabel: labels[idx],
        calories: '',
        dishes: [],
      };
    });
  }, [weeklyMeals, now]);

  const hasAnyDish = displayDays.some((d) => d.dishes.length > 0);

  return (
    <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-800">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            금주의 식단
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {hasSchoolConfigured
              ? `${schoolName} · 월~금 주간 식단`
              : '학교 NEIS 동기화 후 주간 식단이 표시됩니다'}
          </p>
        </div>

        {hasSchoolConfigured ? (
          <button
            type="button"
            disabled={mealsRefreshing}
            onClick={onRefreshMeals}
            title="금주의 식단 새로고침"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${mealsRefreshing ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenNeisModal}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            NEIS 연동
          </button>
        )}
      </div>

      {/* Classic 5-Column Mon~Fri Weekly Meal Table (식단만 표시) */}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[380px] table-fixed border-collapse border border-slate-300 dark:border-slate-700">
          <thead>
            {/* Row 1: 월 / 화 / 수 / 목 / 금 */}
            <tr>
              {displayDays.map((day) => {
                const isToday = day.date === todayIsoDate;
                return (
                  <th
                    key={`day-${day.dayIdx}`}
                    className={`py-1.5 px-1 text-xs font-bold text-center border border-slate-300 dark:border-slate-700 ${
                      isToday
                        ? 'bg-teal-100/90 dark:bg-teal-950/70 text-teal-900 dark:text-teal-200'
                        : 'bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {day.dayLabel}
                  </th>
                );
              })}
            </tr>
            {/* Row 2: M.D 날짜 */}
            <tr>
              {displayDays.map((day) => {
                const isToday = day.date === todayIsoDate;
                return (
                  <th
                    key={`date-${day.dayIdx}`}
                    className={`py-1 px-1 text-[11px] font-mono tabular-nums font-semibold text-center border border-slate-300 dark:border-slate-700 ${
                      isToday
                        ? 'bg-teal-50/90 dark:bg-teal-950/45 text-teal-800 dark:text-teal-300'
                        : 'bg-slate-100/70 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {formatDotDate(day.date)}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <tr>
              {displayDays.map((day) => {
                const isToday = day.date === todayIsoDate;
                return (
                  <td
                    key={`menu-${day.dayIdx}`}
                    className={`align-top px-1.5 py-2 overflow-hidden border border-slate-300 dark:border-slate-700 ${
                      isToday
                        ? 'bg-teal-50/35 dark:bg-teal-950/20'
                        : 'bg-white dark:bg-slate-900/70'
                    }`}
                  >
                    <WeeklyDayCellList day={day} hasAnyDish={hasAnyDish} />
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>

      {!hasAnyDish && (
        <p className="mt-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
          {hasSchoolConfigured
            ? '이번 주에 등록된 NEIS 식단이 아직 없습니다.'
            : 'NEIS 연동 또는 대시보드 설정에서 학교를 선택해 동기화해 주세요.'}
        </p>
      )}
    </div>
  );
};
