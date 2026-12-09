import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Calendar,
  CalendarCheck2,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileText,
  Grid2x2,
  Link2,
  ListTodo,
  Megaphone,
  MessageSquare,
  Plus,
  Shuffle,
  Timer,
  Users,
  Utensils,
  Volume2,
} from 'lucide-react';
import {
  DEFAULT_ADMIN_TAB_WIDGETS,
  DEFAULT_CLOCK_PREFERENCES,
  DEFAULT_HOMEROOM_TAB_WIDGETS,
} from '../data/initialData';
import { ClockCard } from './ClockCard';
import type { EduDeskNavTab } from './EduDeskSidebar';
import { PortalIcon } from './QuickPortalsCard';
import { SchoolWideTimetableCard } from './SchoolWideTimetableCard';
import {
  isStickyMemoWidgetId,
  StickyMemoWidgetCard,
  useStickyMemoPads,
} from './StickyMemoWidgetCard';
import { TodayScheduleWidgetCard } from './TodayScheduleWidgetCard';
import {
  fetchSchoolSheetSchedule,
  getCachedScheduleData,
  subscribeScheduleSheetUpdates,
  type SheetScheduleData,
} from '../services/schoolSheetSchedule';
import {
  getWorkSyncDailySummary,
  subscribeWorkSyncUpdates,
  type WorkSyncDailySummary,
} from '../services/workSyncStorage';
import type {
  AdminTask,
  CalendarEvent,
  ClockPreferences,
  DailyScheduleItem,
  DashboardRole,
  DashboardVisibility,
  MealInfo,
  MiniToolType,
  NeisConfig,
  PortalLink,
  SchoolBoardPost,
  StaffLeaveRecord,
  Student,
  TeacherAssignmentType,
  TimetablePeriod,
  VisitorSchedule,
  WeatherAirInfo,
  WeekdayIndex,
  WeeklyMealDay,
  WeeklyTimetable,
} from '../types/widget';

interface EduDeskOverviewProps {
  role: DashboardRole;
  teacherType: TeacherAssignmentType;
  grade: string;
  classNm: string;
  specialistSubject: string;
  now: Date;
  events: CalendarEvent[];
  staffLeaves: StaffLeaveRecord[];
  students: Student[];
  tasks: AdminTask[];
  weeklyTimetable: WeeklyTimetable;
  todayWeekday: WeekdayIndex;
  activePeriod: number;
  onSelectActivePeriod: (period: number) => void;
  meal: MealInfo;
  weeklyMeals?: WeeklyMealDay[];
  dailySchedule?: DailyScheduleItem[];
  visitors?: VisitorSchedule[];
  weather?: WeatherAirInfo | null;
  boardPosts: SchoolBoardPost[];
  portals: PortalLink[];
  privacyBlur: boolean;
  hasSchoolConfigured: boolean;
  searchQuery: string;
  visibleWidgets: DashboardVisibility;
  dashboardWidgetIds?: string[];
  onToggleTask: (id: string) => void;
  onAddTask: (title: string, department: string, dueDate: string) => void;
  onAddEvent?: (evt: Omit<CalendarEvent, 'id'>) => void;
  onDeleteEvent?: (id: string) => void;
  onNavigateTab: (tab: EduDeskNavTab) => void;
  onOpenNeisModal: () => void;
  onOpenTool?: (tool: MiniToolType) => void;
  onToggleClockOnly?: () => void;
  onOpenWidgetManager?: () => void;
  clockPrefs?: ClockPreferences;
  onUpdateClockPrefs?: (patch: Partial<ClockPreferences>) => void;
  neisConfig?: NeisConfig;
  schoolYear?: string;
  semester?: '1' | '2';
}

const WEEKDAY_LABELS: Array<{ idx: WeekdayIndex; label: string }> = [
  { idx: 0, label: '월' },
  { idx: 1, label: '화' },
  { idx: 2, label: '수' },
  { idx: 3, label: '목' },
  { idx: 4, label: '금' },
];

function computeDayDiff(dateStr: string, baseDate: Date): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1).getTime();
  const today = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate()
  ).getTime();
  return Math.round((target - today) / 86400000);
}

function formatDotDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

export const EduDeskOverview: React.FC<EduDeskOverviewProps> = ({
  role,
  teacherType,
  grade,
  classNm,
  specialistSubject,
  now,
  events,
  staffLeaves,
  students,
  tasks,
  weeklyTimetable,
  todayWeekday,
  activePeriod,
  onSelectActivePeriod,
  meal,
  weeklyMeals = [],
  dailySchedule = [],
  visitors = [],
  weather,
  boardPosts,
  portals,
  privacyBlur,
  hasSchoolConfigured,
  searchQuery,
  visibleWidgets,
  dashboardWidgetIds,
  onToggleTask,
  onAddTask,
  onAddEvent,
  onDeleteEvent,
  onNavigateTab,
  onOpenNeisModal,
  onOpenTool,
  onToggleClockOnly,
  onOpenWidgetManager,
  clockPrefs = DEFAULT_CLOCK_PREFERENCES,
  onUpdateClockPrefs,
  neisConfig,
  schoolYear = '2026',
  semester = '1',
}) => {
  const [selectedWeekday, setSelectedWeekday] = useState<WeekdayIndex>(todayWeekday);
  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [newTodoDate, setNewTodoDate] = useState(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });
  const [showQuickTodoInput, setShowQuickTodoInput] = useState(false);
  const { pads: stickyPads } = useStickyMemoPads();
  const todayDateKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  const [sheetSchedule, setSheetSchedule] = useState<SheetScheduleData | null>(() =>
    getCachedScheduleData(0, now)
  );
  const [workSyncToday, setWorkSyncToday] = useState<WorkSyncDailySummary>(() =>
    getWorkSyncDailySummary(new Date())
  );

  useEffect(() => {
    let active = true;
    const baseDate = new Date();
    void fetchSchoolSheetSchedule(0, { now: baseDate })
      .then((res) => {
        if (active) setSheetSchedule(res);
      })
      .catch(() => {});
    const unsubSheet = subscribeScheduleSheetUpdates(() => {
      const cached = getCachedScheduleData(0, new Date());
      if (cached) setSheetSchedule(cached);
    });
    const refreshWs = () => setWorkSyncToday(getWorkSyncDailySummary(new Date()));
    refreshWs();
    const unsubWs = subscribeWorkSyncUpdates(refreshWs);
    return () => {
      active = false;
      unsubSheet();
      unsubWs();
    };
  }, [todayDateKey]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const shortKoreanDate = useMemo(() => {
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    return `${now.getMonth() + 1}월 ${now.getDate()}일 (${days[now.getDay()]})`;
  }, [now]);

  // 1. Academic calendar events (prioritize today & upcoming)
  const upcomingEvents = useMemo(() => {
    const filtered = events
      .filter((e) => e.category !== '외부방문' && e.category !== '특별실')
      .filter((e) => !normalizedQuery || e.title.toLowerCase().includes(normalizedQuery))
      .map((e) => ({ event: e, diff: computeDayDiff(e.date, now) }))
      .filter((item) => item.diff === null || item.diff >= 0)
      .sort((a, b) => (a.diff ?? 999) - (b.diff ?? 999));
    return filtered.slice(0, 3);
  }, [events, now, normalizedQuery]);

  // 2. Staff leave counts & attendance counts
  const leaveSummary = useMemo(() => {
    let trip = 0;
    let annual = 0;
    let sick = 0;
    let unassignedSub = 0;
    staffLeaves.forEach((l) => {
      if (l.leaveType === '출장') trip++;
      else if (l.leaveType === '연가') annual++;
      else if (l.leaveType === '병가') sick++;
      if (!l.substituteTeacher) unassignedSub++;
    });
    const list = staffLeaves
      .filter(
        (l) =>
          !normalizedQuery ||
          l.staffName.toLowerCase().includes(normalizedQuery) ||
          l.leaveType.toLowerCase().includes(normalizedQuery) ||
          l.reason.toLowerCase().includes(normalizedQuery)
      )
      .slice(0, 3);
    return { trip, annual, sick, unassignedSub, list };
  }, [staffLeaves, normalizedQuery]);

  const attendanceSummary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let early = 0;
    students.forEach((s) => {
      if (s.attendance === '출석') present++;
      else if (s.attendance === '결석') absent++;
      else if (s.attendance === '지각') late++;
      else if (s.attendance === '조퇴') early++;
    });
    return { present, absent, late, early, total: students.length };
  }, [students]);

  // 3. Official Documents & Deadlines
  const docMetrics = useMemo(() => {
    const pendingAll = tasks.filter((t) => !t.completed);
    const docsOnly = pendingAll.filter((t) => t.type === '공문·보고');
    const source = docsOnly.length > 0 ? docsOnly : pendingAll;
    const filtered = source.filter(
      (t) =>
        !normalizedQuery ||
        t.title.toLowerCase().includes(normalizedQuery) ||
        t.department.toLowerCase().includes(normalizedQuery)
    );
    const withDiff = filtered
      .map((t) => ({ task: t, diff: computeDayDiff(t.dueDate, now) }))
      .sort((a, b) => (a.diff ?? 999) - (b.diff ?? 999));
    const dueTodayCount = withDiff.filter((x) => x.diff === 0).length;
    return {
      dueTodayCount,
      pendingCount: withDiff.length,
      topItems: withDiff.slice(0, 3),
    };
  }, [tasks, now, normalizedQuery]);

  // 4. Today's / Selected Day Timetable
  const dayPeriods: TimetablePeriod[] = useMemo(() => {
    return weeklyTimetable[selectedWeekday] ?? [];
  }, [weeklyTimetable, selectedWeekday]);

  // 5. To-Do Checklist items
  const todoItems = useMemo(() => {
    const list = tasks.filter(
      (t) =>
        !normalizedQuery ||
        t.title.toLowerCase().includes(normalizedQuery) ||
        t.department.toLowerCase().includes(normalizedQuery)
    );
    return list.slice(0, 5);
  }, [tasks, normalizedQuery]);

  // 6. Meal summary
  const mealDishesText = useMemo(() => {
    if (!meal.dishes || meal.dishes.length === 0) return '';
    return meal.dishes.map((d) => d.name).join(', ');
  }, [meal.dishes]);

  const mealAllergyAlertCount = useMemo(() => {
    if (!meal.dishes.length || !students.length) return 0;
    let count = 0;
    students.forEach((st) => {
      if (!st.allergies.length) return;
      const hit = meal.dishes.some((d) => d.allergens.some((c) => st.allergies.includes(c)));
      if (hit) count++;
    });
    return count;
  }, [meal.dishes, students]);

  // 7. Notices / School Board Posts
  const recentNotices = useMemo(() => {
    const matchingPosts = boardPosts
      .filter(
        (p) =>
          !normalizedQuery ||
          p.title.toLowerCase().includes(normalizedQuery) ||
          p.content.toLowerCase().includes(normalizedQuery)
      )
      .slice(0, 4)
      .map((p) => ({
        id: p.id,
        dateLabel: formatDotDate(p.createdAtMs),
        title: p.title,
        category: p.category,
      }));
    return matchingPosts;
  }, [boardPosts, normalizedQuery]);

  // 8. Quick Portals (up to 6 clean grid slots)
  const visiblePortals = useMemo(() => {
    return portals
      .filter(
        (p) =>
          !normalizedQuery ||
          p.name.toLowerCase().includes(normalizedQuery) ||
          p.shortDesc.toLowerCase().includes(normalizedQuery)
      )
      .slice(0, 6);
  }, [portals, normalizedQuery]);

  const handleQuickAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTodoTitle.trim()) return;
    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    onAddTask(
      newTodoTitle.trim(),
      role === 'admin'
        ? '교무기획부'
        : teacherType === 'homeroom'
        ? '담임업무'
        : `${specialistSubject} 전담`,
      newTodoDate || localToday
    );
    setNewTodoTitle('');
    setNewTodoDate(localToday);
    setShowQuickTodoInput(false);
  };

  const timetableSubtitle =
    role === 'admin'
      ? '학교 공통 시정'
      : teacherType === 'specialist'
      ? `${specialistSubject} 전담`
      : `${grade}학년 ${classNm}반`;

  // Compute ordered list of active widget cards on the Dashboard based on BOTH dashboardWidgetIds and visibleWidgets
  const activeCardEntries = useMemo(() => {
    const defaultIds =
      role === 'homeroom'
        ? DEFAULT_HOMEROOM_TAB_WIDGETS.dashboard
        : DEFAULT_ADMIN_TAB_WIDGETS.dashboard;
    const rawIds = Array.isArray(dashboardWidgetIds) ? dashboardWidgetIds : defaultIds;

    const visibilityKeyMap: Record<string, keyof DashboardVisibility> = {
      todaySchedule: 'todaySchedule',
      schedule: 'schedule',
      attendanceNotes: 'attendanceNotes',
      tasks: 'tasks',
      timetable: 'timetable',
      meal: 'meal',
      board: 'board',
      portals: 'portals',
      clock: 'clock',
      stickyMemo: 'stickyMemo',
      dailySchedule: 'dailySchedule',
      miniTools: 'miniTools',
      weeklyMeal: 'weeklyMeal',
      adminKpi: 'adminKpi',
      adminTimetable: 'adminTimetable',
      adminSchedule: 'adminSchedule',
      adminStaff: 'adminStaff',
      adminDocs: 'adminDocs',
      adminOps: 'adminOps',
    };

    const enabledIds = rawIds.filter((id) => {
      const vKey = visibilityKeyMap[id];
      return vKey ? Boolean(visibleWidgets[vKey]) : false;
    });

    // Expand 'tasks' in homeroom mode into 'docs' + 'todo' so the 8-card Bento grid matches the reference layout while respecting user ordering
    const cards: Array<{ key: string; span: 4 | 6 | 12 }> = [];
    const hasTimetableNext =
      role === 'homeroom' &&
      enabledIds.includes('tasks') &&
      enabledIds.includes('timetable') &&
      enabledIds.indexOf('timetable') === enabledIds.indexOf('tasks') + 1;

    for (let i = 0; i < enabledIds.length; i++) {
      const id = enabledIds[i];
      if (id === 'tasks' && role === 'homeroom') {
        cards.push({ key: 'docs', span: 4 });
        if (!hasTimetableNext) {
          cards.push({ key: 'todo', span: 4 });
        }
      } else if (id === 'timetable' && hasTimetableNext) {
        cards.push({ key: 'timetable', span: 4 });
        cards.push({ key: 'todo', span: 4 });
      } else if (id === 'adminKpi' || id === 'adminTimetable') {
        cards.push({ key: id, span: 12 });
      } else if (id === 'board' || id === 'portals' || id === 'adminOps') {
        cards.push({ key: id, span: 6 });
      } else if (id === 'stickyMemo') {
        for (const pad of stickyPads) {
          cards.push({ key: pad.padId, span: 4 });
        }
      } else {
        cards.push({ key: id, span: 4 });
      }
    }

    return cards;
  }, [dashboardWidgetIds, role, stickyPads, visibleWidgets]);

  if (activeCardEntries.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
          대시보드에 표시 설정된 위젯이 없습니다.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          위젯 · 탭 관리 창에서 대시보드에 표시할 위젯을 켜거나 사이드바 각 탭으로 이동하세요.
        </p>
        {onOpenWidgetManager && (
          <button
            type="button"
            onClick={onOpenWidgetManager}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            위젯 · 탭 구성 창 열기
          </button>
        )}
      </div>
    );
  }

  const renderOverviewCard = (cardKey: string) => {
    switch (cardKey) {
      case 'schedule':
      case 'adminSchedule': {
        const sheetUpcoming = (sheetSchedule?.weekDays ?? [])
          .filter((d) => !d.isPast && d.events.length > 0)
          .flatMap((d) =>
            d.events
              .filter(
                (ev) => !normalizedQuery || ev.title.toLowerCase().includes(normalizedQuery)
              )
              .map((ev) => ({
                dayLabel: d.dateLabel,
                isToday: d.isToday,
                event: ev,
              }))
          )
          .slice(0, 4);

        return (
          <section className="h-full bg-white dark:bg-slate-900 rounded-2xl border border-blue-300/90 dark:border-blue-700/70 shadow-[0_2px_12px_rgba(37,99,235,0.08)] p-5 flex flex-col justify-between min-h-[168px]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 truncate">
                    오늘의 학사일정
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('calendar')}
                  className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                >
                  일정 관리
                </button>
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-2">
                <span className="text-[15px] font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {shortKoreanDate}
                </span>
                {sheetSchedule?.weekRangeLabel && (
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    시트 {sheetSchedule.weekRangeLabel}
                  </span>
                )}
              </div>

              {sheetSchedule?.focus && (
                <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300 truncate">
                  {sheetSchedule.focus}
                </p>
              )}

              {sheetUpcoming.length > 0 ? (
                <ul className="mt-2 space-y-1.5 text-[13px] text-slate-700 dark:text-slate-300">
                  {sheetUpcoming.map((item, idx) => (
                    <li key={`${item.dayLabel}-${idx}`} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            item.isToday ? 'bg-blue-600' : 'bg-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {item.event.segments.map((seg, sIdx) => (
                            <span
                              key={sIdx}
                              className={`${seg.bold ? 'font-bold' : ''} ${
                                seg.italic ? 'italic' : ''
                              } ${seg.strike ? 'line-through' : ''} ${
                                seg.underline ? 'underline' : ''
                              } ${seg.color ? 'dark:brightness-125' : ''}`}
                              style={seg.color ? { color: seg.color } : undefined}
                            >
                              {seg.text}
                            </span>
                          ))}
                        </span>
                      </span>
                      <span
                        className={`text-[11px] font-mono tabular-nums shrink-0 ${
                          item.isToday
                            ? 'font-semibold text-blue-600 dark:text-blue-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {item.isToday ? '오늘' : item.dayLabel}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : upcomingEvents.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  등록된 학사일정이 없습니다. 시트 연동 또는 일정을 추가해 주세요.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-[13px] text-slate-700 dark:text-slate-300">
                  {upcomingEvents.map(({ event, diff }) => (
                    <li key={event.id} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-1 h-1 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
                        <span className="truncate">{event.title}</span>
                      </span>
                      {diff !== null && (
                        <span
                          className={`text-[11px] font-mono tabular-nums shrink-0 ${
                            diff === 0
                              ? 'font-semibold text-blue-600 dark:text-blue-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {diff === 0 ? '오늘' : `D-${diff}`}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        );
      }

      case 'attendanceNotes':
      case 'adminStaff': {
        const useWs = workSyncToday.activeEvents.length > 0 || workSyncToday.totalStaff > 0;
        const dispTrip = useWs ? workSyncToday.tripCount : leaveSummary.trip;
        const dispAnnual = useWs ? workSyncToday.annualCount : leaveSummary.annual;
        const dispSick = useWs ? workSyncToday.sickCount : leaveSummary.sick;
        const wsItems = workSyncToday.activeEvents
          .filter(
            (ev) =>
              !normalizedQuery ||
              ev.name.toLowerCase().includes(normalizedQuery) ||
              ev.type.toLowerCase().includes(normalizedQuery) ||
              ev.details.toLowerCase().includes(normalizedQuery)
          )
          .slice(0, 3);

        return (
          <section className="h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between min-h-[168px]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Users className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 truncate">
                    일일 복무 현황
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('attendance')}
                  className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
                >
                  상세 보기
                </button>
              </div>

              <div className="mt-3 flex items-center flex-wrap gap-x-2 gap-y-1 text-[14px] font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                <span>출장 {dispTrip}명</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 font-normal">|</span>
                <span>연가 {dispAnnual}명</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 font-normal">|</span>
                <span>병가 {dispSick}명</span>
                {workSyncToday.totalStaff > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 font-normal">|</span>
                    <span className="text-emerald-700 dark:text-emerald-400 text-[12px]">
                      출근 {workSyncToday.presentCount}/{workSyncToday.totalStaff}
                    </span>
                  </>
                )}
              </div>

              {wsItems.length > 0 ? (
                <ul className="mt-2 space-y-1.5 text-[13px] text-slate-700 dark:text-slate-300">
                  {wsItems.map((ev) => (
                    <li key={ev.id} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {ev.name} ({ev.originalStatus || ev.type})
                        </span>
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate max-w-[96px]">
                        {ev.tripPlace || ev.details || '오늘'}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : leaveSummary.list.length > 0 ? (
                <ul className="mt-2 space-y-1.5 text-[13px] text-slate-700 dark:text-slate-300">
                  {leaveSummary.list.map((rec) => {
                    const shortDate = rec.date
                      ? `${parseInt(rec.date.slice(5, 7), 10)}.${parseInt(rec.date.slice(8, 10), 10)}`
                      : '';
                    return (
                      <li key={rec.id} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="w-1 h-1 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {rec.staffName} ({rec.leaveType})
                          </span>
                        </span>
                        {shortDate && (
                          <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                            {shortDate}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : role === 'homeroom' && attendanceSummary.total > 0 ? (
                <div className="mt-2.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  {privacyBlur ? (
                    <span className="text-slate-400 dark:text-slate-500">
                      우리 반 출결 현황 (화면 보호 중 · 재적 {attendanceSummary.total}명)
                    </span>
                  ) : (
                    <span>
                      우리 반 출결: 출석 {attendanceSummary.present} · 결석 {attendanceSummary.absent} · 지각{' '}
                      {attendanceSummary.late} · 조퇴 {attendanceSummary.early}
                    </span>
                  )}
                </div>
              ) : (
                <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                  오늘 등록된 교직원 출장·연가·병가 내역이 없습니다.
                </p>
              )}
            </div>
          </section>
        );
      }

      case 'docs':
      case 'adminDocs':
        return (
          <section className="h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between min-h-[168px]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 truncate">
                    공문 · 마감
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('tasks')}
                  className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
                >
                  전체 보기
                </button>
              </div>

              <div className="mt-3 flex items-center gap-2 text-[14px] font-bold tabular-nums">
                <span className="text-rose-600 dark:text-rose-400">
                  오늘 마감 {docMetrics.dueTodayCount}건
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 font-normal">|</span>
                <span className="text-slate-900 dark:text-slate-100">
                  대기 {docMetrics.pendingCount}건
                </span>
              </div>

              {docMetrics.topItems.length === 0 ? (
                <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                  마감 대기 중인 공문 및 제출 업무가 없습니다.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {docMetrics.topItems.map(({ task, diff }) => {
                    const badgeLabel =
                      diff === null
                        ? '예정'
                        : diff === 0
                        ? 'D-0'
                        : diff > 0
                        ? `D-${diff}`
                        : `D+${Math.abs(diff)}`;
                    const isUrgent = diff !== null && diff <= 1;
                    return (
                      <li key={task.id} className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                            isUrgent
                              ? 'bg-rose-500 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {badgeLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigateTab('tasks')}
                          className="text-[13px] text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 truncate text-left"
                        >
                          {task.title}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        );

      case 'timetable':
        return (
          <section className="h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarCheck2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 truncate">
                  오늘의 학급 시간표 ({timetableSubtitle})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('timetable')}
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
              >
                편집
              </button>
            </div>

            <div className="mt-4 relative px-2">
              <div
                aria-hidden="true"
                className="absolute left-5 right-5 bottom-[5px] h-0.5 bg-slate-200 dark:bg-slate-800"
              />
              <div className="relative grid grid-cols-5 text-center">
                {WEEKDAY_LABELS.map((d) => {
                  const isSelected = selectedWeekday === d.idx;
                  const isToday = todayWeekday === d.idx;
                  return (
                    <button
                      key={d.idx}
                      type="button"
                      onClick={() => setSelectedWeekday(d.idx)}
                      className="flex flex-col items-center gap-1.5 group focus:outline-none"
                    >
                      <span
                        className={`text-xs transition-colors ${
                          isSelected
                            ? 'font-bold text-blue-600 dark:text-blue-400'
                            : isToday
                            ? 'font-semibold text-slate-800 dark:text-slate-200'
                            : 'font-medium text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200'
                        }`}
                      >
                        {d.label}
                      </span>
                      <span
                        className={`w-3 h-3 rounded-full border-2 transition-colors ${
                          isSelected
                            ? 'bg-blue-600 border-blue-600 ring-4 ring-blue-100 dark:ring-blue-900/50'
                            : 'bg-slate-300 dark:bg-slate-700 border-white dark:border-slate-900 group-hover:bg-blue-400'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-6 gap-1.5 mt-4">
              {[1, 2, 3, 4, 5, 6].map((pNum) => {
                const slot = dayPeriods.find((p) => p.period === pNum);
                const isCurrent = selectedWeekday === todayWeekday && pNum === activePeriod;
                const subject = slot?.subject?.trim() || '—';
                return (
                  <button
                    key={pNum}
                    type="button"
                    onClick={() => onSelectActivePeriod(pNum)}
                    title={`${pNum}교시 ${subject === '—' ? '미입력' : subject} (${slot?.startTime || ''})`}
                    className={`flex flex-col items-center justify-between py-2.5 px-1 rounded-xl border text-center transition-colors ${
                      isCurrent
                        ? 'border-blue-500 bg-blue-50/80 dark:bg-blue-950/60 shadow-2xs'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 hover:border-blue-300 dark:hover:border-blue-700'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-medium tabular-nums ${
                        isCurrent
                          ? 'text-blue-600 dark:text-blue-300'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {pNum}교시
                    </span>
                    <span
                      className={`mt-1 text-xs font-bold truncate max-w-full ${
                        isCurrent
                          ? 'text-blue-700 dark:text-blue-200'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {subject}
                    </span>
                    <span className="mt-1 text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      {slot?.startTime || ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );

      case 'todo':
        return (
          <section className="h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ClipboardCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 truncate">
                    오늘의 업무 할 일 (To-Do)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickTodoInput((v) => !v)}
                  aria-label="할 일 빠르게 추가"
                  className="p-1 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {showQuickTodoInput && (
                <form onSubmit={handleQuickAddTodo} className="mt-3 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      value={newTodoTitle}
                      onChange={(e) => setNewTodoTitle(e.target.value)}
                      placeholder="할 일 입력 후 Enter"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 shrink-0"
                    >
                      추가
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      마감일
                    </span>
                    <input
                      type="date"
                      value={newTodoDate}
                      onChange={(e) => setNewTodoDate(e.target.value)}
                      aria-label="할 일 마감 날짜"
                      className="px-2 py-1 text-[11px] font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </form>
              )}

              {todoItems.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  <p>등록된 업무 할 일이 없습니다.</p>
                  <button
                    type="button"
                    onClick={() => setShowQuickTodoInput(true)}
                    className="mt-1.5 text-blue-600 dark:text-blue-400 font-medium hover:underline"
                  >
                    + 첫 할 일 추가하기
                  </button>
                </div>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {todoItems.map((task) => {
                    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
                      2,
                      '0'
                    )}-${String(now.getDate()).padStart(2, '0')}`;
                    const isTodayDue = task.dueDate === localToday;
                    const isOverdue = !task.completed && task.dueDate < localToday;
                    const shortDue = task.dueDate ? task.dueDate.slice(5).replace('-', '.') : '';
                    return (
                      <li key={task.id}>
                        <button
                          type="button"
                          onClick={() => onToggleTask(task.id)}
                          className="w-full flex items-center gap-2.5 text-left group"
                        >
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                              task.completed
                                ? 'bg-blue-600 border-blue-600 text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 group-hover:border-blue-500'
                            }`}
                          >
                            {task.completed && <Check className="w-3 h-3 stroke-[2.75]" />}
                          </span>
                          <span
                            className={`flex-1 min-w-0 text-[13px] truncate transition-colors ${
                              task.completed
                                ? 'text-slate-400 dark:text-slate-500 line-through'
                                : 'text-slate-800 dark:text-slate-200 font-medium group-hover:text-blue-600 dark:group-hover:text-blue-400'
                            }`}
                          >
                            {task.title}
                          </span>
                          {shortDue && (
                            <span
                              className={`text-[10px] font-mono tabular-nums shrink-0 px-1.5 py-0.5 rounded ${
                                task.completed
                                  ? 'text-slate-400 dark:text-slate-500'
                                  : isOverdue
                                  ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400 font-semibold'
                                  : isTodayDue
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 font-semibold'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {isTodayDue ? '오늘' : shortDue}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        );

      case 'meal':
        return (
          <section className="h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Utensils className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 truncate">
                  급식 및 식단 안내
                </h2>
              </div>

              <div className="mt-3.5 p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-100 dark:border-slate-800">
                <div className="text-[13px] font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  오늘의 급식 ({now.getMonth() + 1}월 {now.getDate()}일)
                </div>
                {mealDishesText ? (
                  <>
                    <p className="mt-1.5 text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-2">
                      {mealDishesText}
                    </p>
                    <div className="mt-2.5 flex items-center flex-wrap gap-x-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {meal.calories && <span>칼로리: {meal.calories}</span>}
                      {mealAllergyAlertCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-rose-600 dark:text-rose-400 font-semibold font-sans">
                            주의 학생 {mealAllergyAlertCount}명
                          </span>
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {hasSchoolConfigured
                      ? '오늘 급식 정보가 등록되지 않았거나 휴업일입니다.'
                      : '학교 NEIS 연동 후 오늘의 급식 식단이 표시됩니다.'}
                    {!hasSchoolConfigured && (
                      <button
                        type="button"
                        onClick={onOpenNeisModal}
                        className="block mt-1.5 text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                      >
                        학교 NEIS 연동하기
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => onNavigateTab('meals')}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
              >
                전체 보기
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        );

      case 'weeklyMeal':
        return (
          <section className="h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Utensils className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 truncate">
                    금주의 식단 (월~금)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('meals')}
                  className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
                >
                  식단표 열기
                </button>
              </div>

              {weeklyMeals.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {hasSchoolConfigured
                    ? '이번 주 급식 식단 데이터를 불러오는 중이거나 등록된 식단이 없습니다.'
                    : '학교 NEIS 연동 후 월~금 주간 식단이 표시됩니다.'}
                </p>
              ) : (
                <ul className="mt-3 space-y-1.5 text-xs">
                  {weeklyMeals.slice(0, 5).map((day) => (
                    <li
                      key={day.date}
                      className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800/70 last:border-b-0"
                    >
                      <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0 tabular-nums">
                        {day.dayLabel}
                      </span>
                      <span className="text-slate-600 dark:text-slate-400 truncate">
                        {day.dishes.length > 0
                          ? day.dishes.map((d) => d.name).join(', ')
                          : '급식 없음'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        );

      case 'clock':
        return (
          <ClockCard
            now={now}
            prefs={clockPrefs}
            onUpdatePrefs={(patch) => onUpdateClockPrefs?.(patch)}
            onToggleClockOnly={onToggleClockOnly}
          />
        );

      case 'stickyMemo':
        return <StickyMemoWidgetCard padId="stickyMemo" compact />;

      case 'dailySchedule': {
        const slots = dailySchedule.filter((s) => s.kind === 'slot').slice(0, 4);
        return (
          <section className="h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between min-h-[168px]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListTodo className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">
                    일과 운영표 (시정표)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('timetable')}
                  className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                >
                  전체 시정표
                </button>
              </div>
              <ul className="mt-3 space-y-1.5 text-xs">
                {slots.map((slot) => (
                  <li
                    key={slot.id}
                    className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/70 last:border-b-0"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {slot.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {slot.startTime} ~ {slot.endTime}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        );
      }

      case 'miniTools':
        return (
          <section className="h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between min-h-[168px]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Timer className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100">
                    수업 보조 미니 도구
                  </h2>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3.5">
                {[
                  { id: 'timer' as MiniToolType, label: '수업 타이머', icon: Timer },
                  { id: 'picker' as MiniToolType, label: '발표 뽑기', icon: Shuffle },
                  { id: 'seating' as MiniToolType, label: '자리 배치', icon: Grid2x2 },
                  { id: 'noise' as MiniToolType, label: '소음 신호등', icon: Volume2 },
                  { id: 'notice' as MiniToolType, label: '알림장 칠판', icon: MessageSquare },
                ].map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onOpenTool?.(tool.id)}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-950/40 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      <Icon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span className="truncate">{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'adminKpi':
        return (
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-4">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                교무 · 행정 핵심 운영 지표 (4대 KPI)
              </h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-100 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400">오늘 복무 인원</div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                  {workSyncToday.activeEvents.length > 0
                    ? workSyncToday.activeEvents.length
                    : staffLeaves.length}
                  명
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-100 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400">미배정 보결</div>
                <div className="text-lg font-bold text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
                  {leaveSummary.unassignedSub}건
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-100 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400">미세먼지 (PM10)</div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                  {weather ? `${weather.pm10} ㎍/㎥` : '측정 중'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-100 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400">외부 방문객</div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                  {visitors.length}건
                </div>
              </div>
            </div>
          </section>
        );

      case 'todaySchedule':
        return (
          <TodayScheduleWidgetCard
            now={now}
            events={events}
            tasks={tasks}
            onAddEvent={onAddEvent}
            onDeleteEvent={onDeleteEvent}
            onToggleTask={onToggleTask}
            compact
          />
        );

      case 'adminTimetable':
        return neisConfig ? (
          <SchoolWideTimetableCard
            neisConfig={neisConfig}
            schoolYear={schoolYear}
            semester={semester}
            now={now}
            activePeriod={activePeriod}
            hasSchoolConfigured={hasSchoolConfigured}
            onOpenNeisModal={onOpenNeisModal}
            compact
          />
        ) : null;

      case 'board':
        return (
          <section className="h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Megaphone className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 truncate">
                  주요 공지 및 공유사항
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('tasks')}
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
              >
                게시판 열기
              </button>
            </div>

            {recentNotices.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                <p>공유된 교직원 공지사항이 아직 없습니다.</p>
                <button
                  type="button"
                  onClick={() => onNavigateTab('tasks')}
                  className="mt-1.5 text-blue-600 dark:text-blue-400 font-medium hover:underline"
                >
                  교직원 공유 게시판에서 글쓰기
                </button>
              </div>
            ) : (
              <ul className="mt-3.5 space-y-2.5">
                {recentNotices.map((notice) => (
                  <li key={notice.id}>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('tasks')}
                      className="w-full flex items-center gap-3 text-left group"
                    >
                      <span className="w-1 h-1 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
                      <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                        {notice.dateLabel}
                      </span>
                      <span className="text-[13px] font-medium text-slate-700 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 truncate">
                        {notice.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );

      case 'portals':
      case 'adminOps':
        return (
          <section className="h-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 truncate">
                  자주 찾는 바로가기 (Quick Links)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('neis')}
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
              >
                편집 · 더보기
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-3.5">
              {visiblePortals.map((portal) => (
                <a
                  key={portal.id}
                  href={portal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950/60 hover:border-blue-400 dark:hover:border-blue-600 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 transition-colors min-w-0"
                >
                  <span className="text-blue-600 dark:text-blue-400 shrink-0">
                    <PortalIcon iconKey={portal.iconKey} />
                  </span>
                  <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-300 truncate">
                    {portal.name}
                  </span>
                </a>
              ))}
            </div>
          </section>
        );

      default:
        if (isStickyMemoWidgetId(cardKey)) {
          return <StickyMemoWidgetCard padId={cardKey} compact />;
        }
        return null;
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
      {activeCardEntries.map((entry) => {
        const spanClass =
          entry.span === 12
            ? 'md:col-span-12'
            : entry.span === 6
            ? 'md:col-span-6'
            : 'md:col-span-4';
        return (
          <div key={entry.key} className={spanClass}>
            {renderOverviewCard(entry.key)}
          </div>
        );
      })}
    </div>
  );
};
