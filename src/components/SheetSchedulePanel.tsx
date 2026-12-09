import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  RefreshCw,
  Check,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { CalendarEvent } from '../types/widget';
import {
  DEFAULT_SCHEDULE_SPREADSHEET_ID,
  SheetScheduleData,
  StyledTextSegment,
  fetchSchoolSheetSchedule,
  getCachedScheduleData,
  getSavedScheduleSheetSource,
  saveScheduleSheetSource,
  subscribeScheduleSheetUpdates,
} from '../services/schoolSheetSchedule';

function buildGoogleSheetOpenUrl(source: string): string {
  const trimmed = source.trim();
  if (!trimmed || trimmed.startsWith('local:')) {
    return `https://docs.google.com/spreadsheets/d/${DEFAULT_SCHEDULE_SPREADSHEET_ID}/edit`;
  }
  const sheetIdMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (sheetIdMatch) {
    return `https://docs.google.com/spreadsheets/d/${sheetIdMatch[1]}/edit`;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(trimmed)}/edit`;
}

interface SheetSchedulePanelProps {
  now: Date;
  existingEvents?: CalendarEvent[];
  onImportEventsToCalendar?: (events: Array<Omit<CalendarEvent, 'id'>>) => void;
  compact?: boolean;
}

const renderStyledSegments = (segments: StyledTextSegment[], isPast: boolean) => {
  return segments.map((seg, idx) => {
    const classNames: string[] = [];
    if (seg.bold) classNames.push('font-bold');
    if (seg.italic) classNames.push('italic');
    if (seg.strike) classNames.push('line-through');
    if (seg.underline) classNames.push('underline');
    if (seg.color) classNames.push('dark:brightness-125');
    return (
      <span
        key={idx}
        className={classNames.join(' ')}
        style={
          !isPast && seg.color
            ? { color: seg.color }
            : isPast && seg.color
            ? { color: seg.color, opacity: 0.7 }
            : undefined
        }
      >
        {seg.text}
      </span>
    );
  });
};

export const SheetSchedulePanel: React.FC<SheetSchedulePanelProps> = ({
  now,
  existingEvents = [],
  onImportEventsToCalendar,
  compact = false,
}) => {
  const [weekOffset, setWeekOffset] = useState(0);
  const [data, setData] = useState<SheetScheduleData | null>(() =>
    getCachedScheduleData(0, now)
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSourceConfig, setShowSourceConfig] = useState(false);
  const [sourceDraft, setSourceDraft] = useState(() => getSavedScheduleSheetSource());
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const sheetOpenUrl = buildGoogleSheetOpenUrl(sourceDraft);

  const todayDateKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  const nowRef = useRef(now);
  nowRef.current = now;

  const loadSchedule = useCallback(
    async (targetOffset: number, forceRefresh = false, sourceOverride?: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const result = await fetchSchoolSheetSchedule(targetOffset, {
          forceRefresh,
          sourceOverride,
          now: nowRef.current,
        });
        setData(result);
        if (result.error) {
          setErrorMsg(result.error);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : '구글 시트 학사일정을 불러오지 못했습니다.'
        );
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todayDateKey]
  );

  // Initial load & when weekOffset or calendar date changes
  useEffect(() => {
    void loadSchedule(weekOffset, false);
  }, [weekOffset, loadSchedule]);

  // Keep synced when another panel refreshes or imports a local Excel file
  useEffect(() => {
    return subscribeScheduleSheetUpdates(() => {
      const cached = getCachedScheduleData(weekOffset, nowRef.current);
      if (cached) {
        setData(cached);
        setErrorMsg(cached.error ?? null);
      }
    });
  }, [weekOffset, todayDateKey]);

  const handleSaveSource = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveScheduleSheetSource(sourceDraft);
    setSourceDraft(saved);
    setShowSourceConfig(false);
    void loadSchedule(weekOffset, true, saved);
  };

  const handleResetDefaultSource = () => {
    const saved = saveScheduleSheetSource(DEFAULT_SCHEDULE_SPREADSHEET_ID);
    setSourceDraft(saved);
    setShowSourceConfig(false);
    void loadSchedule(weekOffset, true, saved);
  };

  const handlePushToCalendar = () => {
    if (!data || !onImportEventsToCalendar || data.monthEventsForSync.length === 0) return;
    const existingKeySet = new Set(
      existingEvents.map((ev) => `${ev.date}::${ev.title.trim()}`)
    );
    const toAdd = data.monthEventsForSync.filter(
      (ev) => !existingKeySet.has(`${ev.date}::${ev.title.trim()}`)
    );
    if (toAdd.length === 0) {
      setSyncNotice('이번 달 시트 일정이 이미 모두 등록되어 있습니다.');
      window.setTimeout(() => setSyncNotice(null), 3000);
      return;
    }
    onImportEventsToCalendar(toAdd);
    setSyncNotice(`시트 일정 ${toAdd.length}건을 학사일정에 반영했습니다.`);
    window.setTimeout(() => setSyncNotice(null), 3500);
  };

  return (
    <div className="space-y-2.5">
      {/* Top control strip: Week Nav + Refresh + Link + Local Excel Upload */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setWeekOffset((o) => o - 1)}
            title="이전 주"
            className="p-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset(0)}
            title="이번 주로 이동"
            className={`px-2 py-1 rounded-md text-xs font-mono tabular-nums font-semibold transition-colors ${
              weekOffset === 0
                ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {data?.weekRangeLabel || '이번 주'}
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset((o) => o + 1)}
            title="다음 주"
            className="p-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          {weekOffset !== 0 && (
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              className="px-1.5 py-0.5 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              오늘
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {onImportEventsToCalendar && data && data.monthEventsForSync.length > 0 && (
            <button
              type="button"
              onClick={handlePushToCalendar}
              title="이번 달 구글 시트 일정을 공유 학사일정(D-Day)에 일괄 반영"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-colors"
            >
              <Download className="w-3 h-3" />
              일정 반영
            </button>
          )}

          <a
            href={sheetOpenUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="학사일정 구글 스프레드시트 바로 열기"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
          >
            <FileSpreadsheet className="w-3 h-3" />
            구글 시트
            <ExternalLink className="w-2.5 h-2.5 opacity-75" />
          </a>

          <button
            type="button"
            onClick={() => setShowSourceConfig((v) => !v)}
            title="구글 스프레드시트 링크·ID 변경"
            className={`p-1 rounded-md border transition-colors ${
              showSourceConfig
                ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void loadSchedule(weekOffset, true)}
            disabled={loading}
            title="구글 시트에서 최신 일정 다시 불러오기"
            className="p-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-teal-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Spreadsheet URL/ID Config Popover */}
      {showSourceConfig && (
        <form
          onSubmit={handleSaveSource}
          className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              구글 스프레드시트 ID · 공유 링크 (또는 Apps Script 웹앱 URL)
            </span>
            <button
              type="button"
              onClick={handleResetDefaultSource}
              className="text-teal-700 dark:text-teal-400 hover:underline font-medium"
            >
              기본 시트 복원
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={sourceDraft}
              onChange={(e) => setSourceDraft(e.target.value)}
              placeholder="스프레드시트 ID 또는 https://docs.google.com/spreadsheets/d/..."
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap"
            >
              <Check className="w-3 h-3" />
              연결
            </button>
          </div>
        </form>
      )}

      {/* Sync feedback toast */}
      {syncNotice && (
        <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[11px] font-medium text-emerald-800 dark:text-emerald-200">
          {syncNotice}
        </div>
      )}

      {/* Monthly Focus Banner (▸중점사항 / 청렴실천약속 등 3~4행 추출) */}
      {data?.focus && (
        <div className="px-3 py-1.5 rounded-lg bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 flex items-start gap-1.5 text-[11px] text-amber-900 dark:text-amber-200">
          <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span className="leading-snug">{data.focus}</span>
        </div>
      )}

      {/* Error State */}
      {errorMsg && (
        <div className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p>{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Weekly Schedule Table/List (Mon ~ Fri + Sat if events exist) */}
      {loading && !data ? (
        <div className="py-8 text-center text-xs text-slate-400">
          구글 스프레드시트에서 이번 주 행사계획표를 불러오는 중...
        </div>
      ) : data && data.weekDays.length > 0 ? (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {data.weekDays.map((day) => (
            <div
              key={day.dateIso}
              className={`py-2 px-2 rounded-lg transition-colors flex items-start gap-3 ${
                day.isToday
                  ? 'bg-blue-50/85 dark:bg-blue-950/45 ring-1 ring-inset ring-blue-200/90 dark:ring-blue-800/70 my-0.5'
                  : day.isPast
                  ? 'opacity-55'
                  : ''
              }`}
            >
              <div className="w-16 shrink-0 pt-0.5">
                <div
                  className={`text-xs font-mono tabular-nums font-bold ${
                    day.isToday
                      ? 'text-blue-700 dark:text-blue-300'
                      : day.isPast
                      ? 'text-slate-400 dark:text-slate-500'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {day.dateLabel}
                </div>
                {day.isToday && (
                  <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-blue-600 text-white text-[10px] font-bold">
                    오늘
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                {day.events.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500 py-0.5">
                    등록된 일정 없음
                  </p>
                ) : (
                  day.events.map((evt, eIdx) => (
                    <div
                      key={`${day.dateIso}-${eIdx}`}
                      className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5"
                    >
                      <p
                        className={`${
                          compact ? 'text-xs' : 'text-[13px]'
                        } text-slate-900 dark:text-slate-100 leading-snug break-words`}
                      >
                        {renderStyledSegments(evt.segments, day.isPast)}
                      </p>
                      {(evt.dept || evt.manager || evt.note) && (
                        <div className="flex items-center flex-wrap gap-1 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          {evt.dept && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                              {evt.dept}
                            </span>
                          )}
                          {evt.manager && (
                            <span className="text-slate-600 dark:text-slate-300">
                              {evt.manager}
                            </span>
                          )}
                          {evt.note && (
                            <span className="text-teal-700 dark:text-teal-400">
                              · {evt.note}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-6 text-center text-xs text-slate-400">
          표시할 주간 시트 일정이 없습니다. 상단 새로고침 또는 구글 시트 연결 설정을 확인해 주세요.
        </div>
      )}

      {/* Footer notices from bottom of monthly sheet (e.g., ★ 교육복지안전망사업...) */}
      {data?.footerNotes && data.footerNotes.length > 0 && (
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
          {data.footerNotes.map((note, idx) => (
            <p
              key={idx}
              className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed"
            >
              {note}
            </p>
          ))}
        </div>
      )}

      {/* Subtle updated timestamp */}
      {data?.updatedAt && (
        <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 pt-1">
          <span className="truncate">
            시트 연동 ({data.dateStr})
          </span>
          <span className="font-mono tabular-nums shrink-0">
            갱신 {data.updatedAt}
          </span>
        </div>
      )}
    </div>
  );
};
