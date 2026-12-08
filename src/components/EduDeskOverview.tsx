import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarCheck2,
  Check,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Link2,
  Megaphone,
  Plus,
  Users,
  Utensils,
} from 'lucide-react';
import type { EduDeskNavTab } from './EduDeskSidebar';
import { PortalIcon } from './QuickPortalsCard';
import type {
  AdminTask,
  CalendarEvent,
  DashboardRole,
  DashboardVisibility,
  MealInfo,
  PortalLink,
  SchoolBoardPost,
  StaffLeaveRecord,
  Student,
  TeacherAssignmentType,
  TimetablePeriod,
  WeekdayIndex,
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
  boardPosts: SchoolBoardPost[];
  portals: PortalLink[];
  privacyBlur: boolean;
  hasSchoolConfigured: boolean;
  searchQuery: string;
  visibleWidgets: DashboardVisibility;
  onToggleTask: (id: string) => void;
  onAddTask: (title: string, department: string, dueDate: string) => void;
  onNavigateTab: (tab: EduDeskNavTab) => void;
  onOpenNeisModal: () => void;
  onOpenWidgetManager?: () => void;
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
  boardPosts,
  portals,
  privacyBlur,
  hasSchoolConfigured,
  searchQuery,
  visibleWidgets,
  onToggleTask,
  onAddTask,
  onNavigateTab,
  onOpenNeisModal,
  onOpenWidgetManager,
}) => {
  const [selectedWeekday, setSelectedWeekday] = useState<WeekdayIndex>(todayWeekday);
  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [showQuickTodoInput, setShowQuickTodoInput] = useState(false);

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
    staffLeaves.forEach((l) => {
      if (l.leaveType === '출장') trip++;
      else if (l.leaveType === '연가') annual++;
      else if (l.leaveType === '병가') sick++;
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
    return { trip, annual, sick, list };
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
    onAddTask(
      newTodoTitle.trim(),
      role === 'admin'
        ? '교무기획부'
        : teacherType === 'homeroom'
        ? '담임업무'
        : `${specialistSubject} 전담`,
      now.toISOString().slice(0, 10)
    );
    setNewTodoTitle('');
    setShowQuickTodoInput(false);
  };

  const timetableSubtitle =
    role === 'admin'
      ? '학교 공통 시정'
      : teacherType === 'specialist'
      ? `${specialistSubject} 전담`
      : `${grade}학년 ${classNm}반`;

  const showScheduleCard = role === 'homeroom' ? visibleWidgets.schedule : visibleWidgets.adminSchedule;
  const showAttendanceCard = role === 'homeroom' ? visibleWidgets.attendanceNotes : visibleWidgets.adminStaff;
  const showDocCard = role === 'homeroom' ? visibleWidgets.tasks : visibleWidgets.adminDocs;
  const showTimetableCard = role === 'homeroom' ? visibleWidgets.timetable : visibleWidgets.dailySchedule;
  const showTodoCard = visibleWidgets.tasks;
  const showMealCard = role === 'homeroom' ? visibleWidgets.meal : visibleWidgets.weeklyMeal;
  const showBoardCard = visibleWidgets.board;
  const showPortalsCard = role === 'homeroom' ? visibleWidgets.portals : visibleWidgets.adminOps;

  const row1Count = [showScheduleCard, showAttendanceCard, showDocCard].filter(Boolean).length;
  const row2Count = [showTimetableCard, showTodoCard, showMealCard].filter(Boolean).length;
  const row3Count = [showBoardCard, showPortalsCard].filter(Boolean).length;
  const totalVisibleOverviewCards = row1Count + row2Count + row3Count;

  const gridColsClass = (count: number) =>
    count === 1 ? 'grid-cols-1' : count === 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-3';

  if (totalVisibleOverviewCards === 0) {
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

  return (
    <div className="space-y-4">
      {/* ROW 1: summary cards */}
      {row1Count > 0 && (
      <div className={`grid ${gridColsClass(row1Count)} gap-4`}>
        {/* Card 1: 오늘의 학사일정 */}
        {showScheduleCard && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-300/90 dark:border-blue-700/70 shadow-[0_2px_12px_rgba(37,99,235,0.08)] p-5 flex flex-col justify-between min-h-[168px]">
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

            <div className="mt-3 text-[15px] font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {shortKoreanDate}
            </div>

            {upcomingEvents.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                등록된 학사일정이 없습니다. NEIS 동기화 또는 일정을 추가해 주세요.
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
        )}

        {/* Card 2: 일일 복무 현황 (교사 모드에서는 출결 요약도 함께 표시) */}
        {showAttendanceCard && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between min-h-[168px]">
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
              <span>출장 {leaveSummary.trip}명</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 font-normal">|</span>
              <span>연가 {leaveSummary.annual}명</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 font-normal">|</span>
              <span>병가 {leaveSummary.sick}명</span>
            </div>

            {leaveSummary.list.length > 0 ? (
              <ul className="mt-2 space-y-1.5 text-[13px] text-slate-700 dark:text-slate-300">
                {leaveSummary.list.map((rec) => (
                  <li key={rec.id} className="flex items-center gap-2 truncate">
                    <span className="w-1 h-1 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {rec.staffName} ({rec.leaveType})
                    </span>
                  </li>
                ))}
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
        )}

        {/* Card 3: 공문 · 마감 */}
        {showDocCard && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between min-h-[168px]">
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
        )}
      </div>
      )}

      {/* ROW 2: operational cards */}
      {row2Count > 0 && (
      <div className={`grid ${gridColsClass(row2Count)} gap-4`}>
        {/* Card 4: 오늘의 학급 시간표 */}
        {showTimetableCard && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col">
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

          {/* Weekday dot stepper timeline */}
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

          {/* 6-period horizontal compact tiles */}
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
        )}

        {/* Card 5: 오늘의 업무 할 일 (To-Do) */}
        {showTodoCard && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between">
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
              <form onSubmit={handleQuickAddTodo} className="mt-3 flex items-center gap-1.5">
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
                {todoItems.map((task) => (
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
                        className={`text-[13px] truncate transition-colors ${
                          task.completed
                            ? 'text-slate-400 dark:text-slate-500 line-through'
                            : 'text-slate-800 dark:text-slate-200 font-medium group-hover:text-blue-600 dark:group-hover:text-blue-400'
                        }`}
                      >
                        {task.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
        )}

        {/* Card 6: 급식 및 식단 안내 */}
        {showMealCard && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between">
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
        )}
      </div>
      )}

      {/* ROW 3: notices & quick links */}
      {row3Count > 0 && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Card 7: 주요 공지 및 공유사항 */}
        {showBoardCard && (
        <section className={`${row3Count === 1 ? 'lg:col-span-12' : 'lg:col-span-6'} bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5`}>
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
        )}

        {/* Card 8: 자주 찾는 바로가기 (Quick Links) */}
        {showPortalsCard && (
        <section className={`${row3Count === 1 ? 'lg:col-span-12' : 'lg:col-span-6'} bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.04)] p-5`}>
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
        )}
      </div>
      )}
    </div>
  );
};
