import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  CheckSquare,
  ExternalLink,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import type { AdminTask, CalendarEvent } from '../types/widget';
import {
  DEFAULT_SCHEDULE_SPREADSHEET_ID,
  SheetScheduleData,
  StyledTextSegment,
  fetchSchoolSheetSchedule,
  getCachedScheduleData,
  getSavedScheduleSheetSource,
  subscribeScheduleSheetUpdates,
} from '../services/schoolSheetSchedule';

interface TodayScheduleWidgetCardProps {
  now: Date;
  events: CalendarEvent[];
  tasks?: AdminTask[];
  onAddEvent?: (evt: Omit<CalendarEvent, 'id'>) => void;
  onDeleteEvent?: (id: string) => void;
  onToggleTask?: (id: string) => void;
  compact?: boolean;
}

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

function toLocalDateIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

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

function renderStyledSegments(segments: StyledTextSegment[]) {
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
        style={seg.color ? { color: seg.color } : undefined}
      >
        {seg.text}
      </span>
    );
  });
}

export const TodayScheduleWidgetCard: React.FC<TodayScheduleWidgetCardProps> = ({
  now,
  events,
  tasks = [],
  onAddEvent,
  onDeleteEvent,
  onToggleTask,
  compact = false,
}) => {
  const todayIso = toLocalDateIso(now);
  const tomorrowDate = useMemo(() => {
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return t;
  }, [todayIso]);
  const tomorrowIso = toLocalDateIso(tomorrowDate);
  const tomorrowLabel = `${tomorrowDate.getMonth() + 1}.${tomorrowDate.getDate()}(${
    DAY_NAMES[tomorrowDate.getDay()]
  })`;
  const formattedToday = `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일 (${
    DAY_NAMES[now.getDay()]
  })`;

  const [sheetData, setSheetData] = useState<SheetScheduleData | null>(() =>
    getCachedScheduleData(0, now)
  );
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('');
  const [newCat, setNewCat] = useState<CalendarEvent['category']>('학교행사');
  const [sheetSource, setSheetSource] = useState(() => getSavedScheduleSheetSource());

  const nowRef = useRef(now);
  nowRef.current = now;

  const refreshSheet = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    try {
      const result = await fetchSchoolSheetSchedule(0, {
        forceRefresh,
        now: nowRef.current,
      });
      setSheetData(result);
      setSheetSource(getSavedScheduleSheetSource());
    } catch {
      // Keep cached data if network fails
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSheet(false);
    return subscribeScheduleSheetUpdates(() => {
      const cached = getCachedScheduleData(0, nowRef.current);
      if (cached) setSheetData(cached);
      setSheetSource(getSavedScheduleSheetSource());
    });
  }, [todayIso, refreshSheet]);

  const sheetTodayEvents = useMemo(() => sheetData?.events ?? [], [sheetData]);

  // Deduplicate manual/shared calendar events for today against sheet events
  const sharedTodayEvents = useMemo(() => {
    const sheetTitleSet = new Set(sheetTodayEvents.map((e) => e.title.trim()));
    return events.filter(
      (ev) => ev.date === todayIso && !sheetTitleSet.has(ev.title.trim())
    );
  }, [events, todayIso, sheetTodayEvents]);

  // Tomorrow preview (from sheet weekDays + shared events)
  const tomorrowPreview = useMemo(() => {
    const sheetTomorrowDay = sheetData?.weekDays.find((d) => d.dateIso === tomorrowIso);
    const titles: string[] = [];
    const seen = new Set<string>();
    for (const ev of sheetTomorrowDay?.events ?? []) {
      const t = ev.title.trim();
      if (t && !seen.has(t)) {
        seen.add(t);
        titles.push(t);
      }
    }
    for (const ev of events) {
      if (ev.date === tomorrowIso) {
        const t = ev.title.trim();
        if (t && !seen.has(t)) {
          seen.add(t);
          titles.push(t);
        }
      }
    }
    return titles;
  }, [sheetData, tomorrowIso, events]);

  // Today's due tasks
  const todayDueTasks = useMemo(
    () => tasks.filter((t) => t.dueDate === todayIso && !t.completed),
    [tasks, todayIso]
  );

  const totalTodayCount = sheetTodayEvents.length + sharedTodayEvents.length;
  const sheetOpenUrl = buildGoogleSheetOpenUrl(sheetSource);

  const handleSubmitQuickEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddEvent || !newTitle.trim()) return;
    onAddEvent({
      title: newTitle.trim(),
      date: todayIso,
      time: newTime.trim() || undefined,
      category: newCat,
    });
    setNewTitle('');
    setNewTime('');
    setShowAddForm(false);
  };

  return (
    <div
      className={`bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 ${
        compact ? 'rounded-2xl shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 h-full flex flex-col justify-between' : 'rounded-xl p-4'
      }`}
    >
      <div>
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <CalendarCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                오늘의 일정
              </h2>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums font-semibold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70">
                {totalTodayCount}건
              </span>
            </div>
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
              {formattedToday}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <a
              href={sheetOpenUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="학사일정 구글 스프레드시트 바로 열기"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
            >
              <FileSpreadsheet className="w-3 h-3" />
              시트
              <ExternalLink className="w-2.5 h-2.5 opacity-75" />
            </a>
            <button
              type="button"
              onClick={() => void refreshSheet(true)}
              disabled={loading}
              title="오늘 일정 새로고침"
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-teal-600' : ''}`} />
            </button>
            {onAddEvent && (
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                title="오늘 일정 추가"
                className={`p-1.5 rounded-md border transition-colors ${
                  showAddForm
                    ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Inline quick add event for today */}
        {showAddForm && onAddEvent && (
          <form
            onSubmit={handleSubmitQuickEvent}
            className="mt-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
          >
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="오늘 일정 제목 입력"
              autoFocus
              className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
            />
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                aria-label="일정 시간"
                className="px-2 py-1 text-[11px] font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
              />
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as CalendarEvent['category'])}
                className="px-2 py-1 text-[11px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
              >
                <option value="학교행사">학교행사</option>
                <option value="학년회의">학년회의</option>
                <option value="공개수업">공개수업</option>
                <option value="연수">연수</option>
                <option value="외부방문">외부방문</option>
                <option value="특별실">특별실</option>
              </select>
              <button
                type="submit"
                className="ml-auto px-2.5 py-1 text-xs font-medium rounded-md bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap"
              >
                등록
              </button>
            </div>
          </form>
        )}

        {/* Monthly Focus strip */}
        {sheetData?.focus && (
          <div className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-amber-50/85 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 flex items-start gap-1.5 text-[11px] text-amber-900 dark:text-amber-200">
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span className="leading-snug">{sheetData.focus}</span>
          </div>
        )}

        {/* Today's schedule items */}
        <div className="mt-2.5 space-y-1.5">
          {loading && !sheetData && sharedTodayEvents.length === 0 ? (
            <p className="py-5 text-center text-xs text-slate-400">
              오늘의 일정을 불러오는 중...
            </p>
          ) : totalTodayCount === 0 ? (
            <div className="py-5 text-center rounded-lg bg-slate-50/70 dark:bg-slate-800/35 border border-dashed border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                오늘 등록된 학교 일정이 없습니다.
              </p>
              {onAddEvent && (
                <button
                  type="button"
                  onClick={() => setShowAddForm(true)}
                  className="mt-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                >
                  + 오늘 일정 바로 추가
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {sheetTodayEvents.map((evt, idx) => (
                <li
                  key={`sheet-today-${idx}`}
                  className="py-2 flex items-start justify-between gap-2"
                >
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-500 mt-1.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] text-slate-900 dark:text-slate-100 leading-snug break-words">
                        {renderStyledSegments(evt.segments)}
                      </p>
                      {(evt.dept || evt.manager || evt.note) && (
                        <div className="flex flex-wrap items-center gap-1 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {evt.dept && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                              {evt.dept}
                            </span>
                          )}
                          {evt.manager && <span>{evt.manager}</span>}
                          {evt.note && (
                            <span className="text-teal-700 dark:text-teal-400">· {evt.note}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              ))}

              {sharedTodayEvents.map((evt) => (
                <li
                  key={evt.id}
                  className="py-2 flex items-start justify-between gap-2 group"
                >
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-slate-900 dark:text-slate-100 leading-snug break-words">
                        {evt.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium">
                          {evt.category}
                        </span>
                        {evt.time && (
                          <span className="font-mono tabular-nums">{evt.time}</span>
                        )}
                        {evt.location && <span>· {evt.location}</span>}
                      </div>
                    </div>
                  </div>
                  {onDeleteEvent && (
                    <button
                      type="button"
                      onClick={() => onDeleteEvent(evt.id)}
                      title="일정 삭제"
                      className="p-1 text-slate-300 dark:text-slate-600 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Today's due tasks quick strip */}
        {todayDueTasks.length > 0 && (
          <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
            <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 mb-1.5">
              오늘 마감 할 일 ({todayDueTasks.length})
            </div>
            <ul className="space-y-1">
              {todayDueTasks.slice(0, 3).map((t) => (
                <li key={t.id} className="flex items-center gap-1.5 text-xs">
                  {onToggleTask ? (
                    <button
                      type="button"
                      onClick={() => onToggleTask(t.id)}
                      className="text-slate-400 hover:text-teal-600 shrink-0"
                      title="완료 표시"
                    >
                      {t.completed ? (
                        <CheckSquare className="w-3.5 h-3.5 text-teal-600" />
                      ) : (
                        <Square className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                  )}
                  <span className="truncate text-slate-700 dark:text-slate-200">{t.title}</span>
                  {t.dueTime && (
                    <span className="ml-auto text-[10px] font-mono tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                      {t.dueTime}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Tomorrow preview footer */}
      {tomorrowPreview.length > 0 && (
        <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono font-semibold shrink-0">
            내일 {tomorrowLabel}
          </span>
          <span className="leading-snug truncate">
            {tomorrowPreview.slice(0, 3).join(' · ')}
            {tomorrowPreview.length > 3 ? ` 외 ${tomorrowPreview.length - 3}건` : ''}
          </span>
        </div>
      )}
    </div>
  );
};
