import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  Edit3,
  ExternalLink,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  Grid2x2,
  LayoutGrid,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Sliders,
  Sparkles,
  Square,
  Timer,
  Trash2,
  Users,
  Utensils,
  Volume2,
  X,
} from 'lucide-react';
import { ALLERGEN_MAP, DEFAULT_HOMEROOM_LAYOUT } from '../data/initialData';
import { ClockCard } from './ClockCard';
import { DailyScheduleCard } from './DailyScheduleCard';
import {
  DashboardLayoutBoard,
  normalizeLayoutColumns,
  type DashboardColumnCount,
  type DashboardLaneConfig,
} from './DashboardLayoutBoard';
import { QuickPortalsCard } from './QuickPortalsCard';
import { SchoolBoardCard } from './SchoolBoardCard';
import { SheetSchedulePanel } from './SheetSchedulePanel';
import {
  isStickyMemoWidgetId,
  StickyMemoWidgetCard,
  useStickyMemoPads,
} from './StickyMemoWidgetCard';
import { TodayScheduleWidgetCard } from './TodayScheduleWidgetCard';
import { WeeklyMealCard } from './WeeklyMealCard';
import type {
  AdminTask,
  AttendanceStatus,
  CalendarEvent,
  ClockPreferences,
  DailyScheduleItem,
  DashboardVisibility,
  HomeroomWidgetId,
  MealInfo,
  MiniToolType,
  PortalLink,
  SchoolBoardCategory,
  SchoolBoardPost,
  Student,
  StudentNote,
  StudentNoteCategory,
  TimetablePeriod,
  WeekdayIndex,
  WeeklyMealDay,
  WeeklyTimetable,
} from '../types/widget';

const HOMEROOM_WIDGET_LABELS: Record<HomeroomWidgetId, string> = {
  clock: '시계',
  stickyMemo: '포스트잇 메모장',
  timetable: '주간 시간표',
  dailySchedule: '일과 운영표',
  miniTools: '수업 보조 미니 도구',
  todaySchedule: '오늘의 일정',
  schedule: '학사일정 · D-Day',
  board: '교직원 공유 게시판',
  meal: '오늘의 식단 · 알레르기',
  weeklyMeal: '금주의 식단',
  attendanceNotes: '출결 · 학생 특이사항',
  tasks: '담임 할 일 체크리스트',
  portals: '업무 포털 빠른 실행',
};

const WEEKDAY_META: Array<{ idx: WeekdayIndex; label: string; headerClass: string }> = [
  { idx: 0, label: '월', headerClass: 'bg-emerald-600 dark:bg-emerald-600/90 text-white' },
  { idx: 1, label: '화', headerClass: 'bg-amber-500 dark:bg-amber-500/90 text-white' },
  { idx: 2, label: '수', headerClass: 'bg-orange-500 dark:bg-orange-500/90 text-white' },
  { idx: 3, label: '목', headerClass: 'bg-blue-700 dark:bg-blue-600/90 text-white' },
  { idx: 4, label: '금', headerClass: 'bg-sky-400 dark:bg-sky-500/90 text-white' },
];

interface HomeroomDashboardProps {
  schoolName: string;
  schoolYear: string;
  semester: '1' | '2';
  teacherType: 'homeroom' | 'specialist';
  grade: string;
  classNm: string;
  specialistSubject: string;
  specialistGrades: string;
  weeklyTimetable: WeeklyTimetable;
  todayWeekday: WeekdayIndex;
  onUpdateWeeklyCell: (dayIdx: WeekdayIndex, periodNum: number, patch: Partial<TimetablePeriod>) => void;
  activePeriod: number;
  onSelectActivePeriod: (period: number) => void;
  students: Student[];
  onCycleAttendance: (studentNumber: number) => void;
  onAddStudents: (entries: Array<{ name: string; allergies: number[] }>) => void;
  onDeleteStudent: (studentNumber: number) => void;
  studentNotes: StudentNote[];
  onAddStudentNote: (note: Omit<StudentNote, 'id' | 'resolved'>) => void;
  onToggleNoteResolved: (id: string) => void;
  onDeleteNote: (id: string) => void;
  events: CalendarEvent[];
  onAddEvent: (evt: Omit<CalendarEvent, 'id'>) => void;
  onAddEventsBatch?: (items: Array<Omit<CalendarEvent, 'id'>>) => void;
  onDeleteEvent: (id: string) => void;
  calendarShareStatus: 'live' | 'login-needed' | 'school-needed';
  boardPosts: SchoolBoardPost[];
  boardMemberCount: number;
  currentUserUid?: string;
  onCreateBoardPost: (draft: {
    category: SchoolBoardCategory;
    title: string;
    content: string;
    pinned: boolean;
  }) => Promise<void>;
  onUpdateBoardPost: (
    postId: string,
    patch: {
      category: SchoolBoardCategory;
      title: string;
      content: string;
      pinned: boolean;
    }
  ) => Promise<void>;
  onTogglePinBoardPost: (postId: string, nextPinned: boolean) => Promise<void>;
  onDeleteBoardPost: (postId: string) => Promise<void>;
  onSignInGoogle: () => void;
  tasks: AdminTask[];
  onToggleTask: (id: string) => void;
  onAddTask: (title: string, department: string, dueDate: string) => void;
  onUpdateTaskDueDate?: (id: string, dueDate: string) => void;
  onDeleteTask: (id: string) => void;
  meal: MealInfo;
  weeklyMeals: WeeklyMealDay[];
  mealsRefreshing: boolean;
  onRefreshMeals: () => void;
  hasSchoolConfigured: boolean;
  onOpenNeisModal: () => void;
  portals: PortalLink[];
  onUpdatePortals: (next: PortalLink[]) => void;
  onResetPortals: () => void;
  privacyBlur: boolean;
  onTogglePrivacyBlur: () => void;
  onOpenTool: (tool: MiniToolType) => void;
  visibleWidgets: DashboardVisibility;
  onOpenSettings: () => void;
  dailySchedule: DailyScheduleItem[];
  dailyScheduleNotes: string[];
  now: Date;
  onUpdateDailySchedule: (items: DailyScheduleItem[]) => void;
  onUpdateDailyScheduleNotes: (notes: string[]) => void;
  onResetDailySchedule: () => void;
  clockPrefs: ClockPreferences;
  onUpdateClockPrefs: (patch: Partial<ClockPreferences>) => void;
  onToggleClockOnly: () => void;
  layoutColumns: HomeroomWidgetId[][];
  columnCount: DashboardColumnCount;
  layoutEditMode: boolean;
  onChangeColumnCount: (next: DashboardColumnCount) => void;
  onChangeLayoutColumns: (next: HomeroomWidgetId[][]) => void;
  onResetLayout: () => void;
  onExitLayoutEditMode: () => void;
  focusWidgetIds?: HomeroomWidgetId[];
}

function getDDayInfo(dateStr: string): { label: string; isPast: boolean; isToday: boolean } {
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const [y, m, d] = dateStr.split('-').map(Number);
  const targetMidnight = new Date(y, (m || 1) - 1, d || 1).getTime();
  const diffDays = Math.round((targetMidnight - todayMidnight) / 86400000);

  if (diffDays === 0) return { label: 'D-Day', isPast: false, isToday: true };
  if (diffDays < 0) return { label: `D+${Math.abs(diffDays)}`, isPast: true, isToday: false };
  return { label: `D-${diffDays}`, isPast: false, isToday: false };
}

export const HomeroomDashboard: React.FC<HomeroomDashboardProps> = ({
  schoolName,
  schoolYear,
  semester,
  teacherType,
  grade,
  classNm,
  specialistSubject,
  specialistGrades,
  weeklyTimetable,
  todayWeekday,
  onUpdateWeeklyCell,
  activePeriod,
  onSelectActivePeriod,
  students,
  onCycleAttendance,
  onAddStudents,
  onDeleteStudent,
  studentNotes,
  onAddStudentNote,
  onToggleNoteResolved,
  onDeleteNote,
  events,
  onAddEvent,
  onAddEventsBatch,
  onDeleteEvent,
  calendarShareStatus,
  boardPosts,
  boardMemberCount,
  currentUserUid,
  onCreateBoardPost,
  onUpdateBoardPost,
  onTogglePinBoardPost,
  onDeleteBoardPost,
  onSignInGoogle,
  tasks,
  onToggleTask,
  onAddTask,
  onUpdateTaskDueDate,
  onDeleteTask,
  meal,
  weeklyMeals,
  mealsRefreshing,
  onRefreshMeals,
  hasSchoolConfigured,
  onOpenNeisModal,
  portals,
  onUpdatePortals,
  onResetPortals,
  privacyBlur,
  onTogglePrivacyBlur,
  onOpenTool,
  visibleWidgets,
  onOpenSettings,
  dailySchedule,
  dailyScheduleNotes,
  now,
  onUpdateDailySchedule,
  onUpdateDailyScheduleNotes,
  onResetDailySchedule,
  clockPrefs,
  onUpdateClockPrefs,
  onToggleClockOnly,
  layoutColumns,
  columnCount,
  layoutEditMode,
  onChangeColumnCount,
  onChangeLayoutColumns,
  onResetLayout,
  onExitLayoutEditMode,
  focusWidgetIds,
}) => {
  const [scheduleViewMode, setScheduleViewMode] = useState<'sheet' | 'shared'>('sheet');
  const schoolPrefix = schoolName && schoolName !== '학교를 선택하세요' ? `${schoolName} · ` : '';
  const profileSubtitle =
    teacherType === 'homeroom'
      ? `${schoolPrefix}${grade}학년 ${classNm}반 (${schoolYear}-${semester}학기)`
      : `${schoolPrefix}${specialistSubject} 전담 (${specialistGrades})`;

  // Compact weekly timetable cell selection & inline edit state
  const [selectedCellCoord, setSelectedCellCoord] = useState<{ dayIdx: WeekdayIndex; period: number }>({
    dayIdx: todayWeekday,
    period: activePeriod,
  });
  const [isEditingCell, setIsEditingCell] = useState(false);
  const [editSubject, setEditSubject] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editNote, setEditNote] = useState('');

  // Attendance roster toggle & add form
  const [showRoster, setShowRoster] = useState(false);
  const [newStudentNames, setNewStudentNames] = useState('');
  const [newStudentAllergies, setNewStudentAllergies] = useState('');
  const [noteFilter, setNoteFilter] = useState<'전체' | StudentNoteCategory>('전체');
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [newNoteStudent, setNewNoteStudent] = useState(students[0]?.name ?? '');
  const [newNoteCat, setNewNoteCat] = useState<StudentNoteCategory>('하교변경');
  const [newNoteContent, setNewNoteContent] = useState('');

  // Event form
  const [showEventForm, setShowEventForm] = useState(false);
  const [newEvtTitle, setNewEvtTitle] = useState('');
  const [newEvtDate, setNewEvtDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newEvtCat, setNewEvtCat] = useState<CalendarEvent['category']>('학교행사');

  // Task quick add
  const localTodayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(now.getDate()).padStart(2, '0')}`;
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDate, setNewTaskDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  });
  const [editingTaskDateId, setEditingTaskDateId] = useState<string | null>(null);

  // Today's meal card inline visibility customization (persisted in localStorage)
  const [isEditingMealCard, setIsEditingMealCard] = useState(false);
  const [mealCardOptions, setMealCardOptions] = useState<{
    showDishes: boolean;
    showAllergyStudents: boolean;
    showAllergenTable: boolean;
  }>(() => {
    try {
      const saved = localStorage.getItem('gyosiltalk.mealCardOptions.v1');
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<{
          showDishes: boolean;
          showAllergyStudents: boolean;
          showAllergenTable: boolean;
        }>;
        const next = {
          showDishes: parsed.showDishes ?? true,
          showAllergyStudents: parsed.showAllergyStudents ?? true,
          showAllergenTable: parsed.showAllergenTable ?? true,
        };
        if (next.showDishes || next.showAllergyStudents || next.showAllergenTable) {
          return next;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return { showDishes: true, showAllergyStudents: true, showAllergenTable: true };
  });

  const updateMealCardOptions = (
    next: { showDishes: boolean; showAllergyStudents: boolean; showAllergenTable: boolean }
  ) => {
    if (!next.showDishes && !next.showAllergyStudents && !next.showAllergenTable) return;
    setMealCardOptions(next);
    try {
      localStorage.setItem('gyosiltalk.mealCardOptions.v1', JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  // Attendance summary counts
  const attendanceCounts = useMemo(() => {
    const counts: Record<AttendanceStatus, number> = { 출석: 0, 결석: 0, 지각: 0, 조퇴: 0 };
    students.forEach((s) => {
      counts[s.attendance] += 1;
    });
    return counts;
  }, [students]);

  // Cross-match today's meal allergens with our class students' allergies
  const mealAllergyMatches = useMemo(() => {
    const matches: Array<{ student: Student; allergens: number[]; dishes: string[] }> = [];
    students.forEach((student) => {
      if (!student.allergies.length) return;
      const matchedCodes = new Set<number>();
      const matchedDishes = new Set<string>();
      meal.dishes.forEach((dish) => {
        dish.allergens.forEach((code) => {
          if (student.allergies.includes(code)) {
            matchedCodes.add(code);
            matchedDishes.add(dish.name);
          }
        });
      });
      if (matchedCodes.size > 0) {
        matches.push({
          student,
          allergens: Array.from(matchedCodes),
          dishes: Array.from(matchedDishes),
        });
      }
    });
    return matches;
  }, [students, meal]);

  const todayAllergenCodes = useMemo(() => {
    const set = new Set<number>();
    meal.dishes.forEach((dish) => {
      dish.allergens.forEach((code) => set.add(code));
    });
    return set;
  }, [meal.dishes]);

  const allergenEntries = useMemo(
    () =>
      Object.entries(ALLERGEN_MAP)
        .map(([k, label]) => ({ code: Number(k), label }))
        .sort((a, b) => a.code - b.code),
    []
  );

  const filteredNotes = useMemo(() => {
    if (noteFilter === '전체') return studentNotes;
    return studentNotes.filter((n) => n.category === noteFilter);
  }, [studentNotes, noteFilter]);

  const homeroomEvents = useMemo(() => {
    return [...events]
      .filter((e) => e.category !== '외부방문' && e.category !== '특별실')
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [events]);

  const homeroomTasks = useMemo(() => {
    return tasks.filter((t) => t.type === '개인업무' || t.department === '교무기획부' || t.department === '담임업무');
  }, [tasks]);

  const selectedCell: TimetablePeriod =
    weeklyTimetable[selectedCellCoord.dayIdx]?.find((p) => p.period === selectedCellCoord.period) ??
    weeklyTimetable[todayWeekday]?.[0] ?? {
      period: selectedCellCoord.period,
      startTime: '09:00',
      endTime: '09:40',
      subject: '',
    };

  const handleSelectCell = (dayIdx: WeekdayIndex, period: number) => {
    setSelectedCellCoord({ dayIdx, period });
    setIsEditingCell(false);
    if (dayIdx === todayWeekday) {
      onSelectActivePeriod(period);
    }
  };

  const startEditSelectedCell = (p: TimetablePeriod) => {
    setIsEditingCell(true);
    setEditSubject(p.subject);
    setEditRoom(p.room ?? '');
    setEditNote(p.note ?? '');
  };

  const saveEditSelectedCell = (p: TimetablePeriod) => {
    const trimmed = editSubject.trim();
    const changed = Boolean(p.subject && trimmed !== p.subject);
    onUpdateWeeklyCell(selectedCellCoord.dayIdx, p.period, {
      subject: trimmed,
      originalSubject: changed ? p.originalSubject || p.subject : p.originalSubject,
      room: editRoom.trim() || undefined,
      note: editNote.trim() || undefined,
    });
    setIsEditingCell(false);
  };

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteContent.trim()) return;
    const chosenName = newNoteStudent.trim() || students[0]?.name || '학생';
    const found = students.find((s) => s.name === chosenName);
    onAddStudentNote({
      studentName: chosenName,
      studentNumber: found?.number ?? 0,
      category: newNoteCat,
      content: newNoteContent.trim(),
      timeLabel: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false }),
    });
    setNewNoteContent('');
    setShowNoteForm(false);
  };

  const handleSubmitStudents = (e: React.FormEvent) => {
    e.preventDefault();
    const names = newStudentNames
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (names.length === 0) return;
    const parsedAllergies = newStudentAllergies
      .split(/[,\s.]+/)
      .map((n) => parseInt(n, 10))
      .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 19);
    onAddStudents(
      names.map((name) => ({
        name,
        allergies: names.length === 1 ? parsedAllergies : [],
      }))
    );
    setNewStudentNames('');
    setNewStudentAllergies('');
  };

  const handleSubmitEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEvtTitle.trim()) return;
    onAddEvent({
      title: newEvtTitle.trim(),
      date: newEvtDate,
      category: newEvtCat,
      location: teacherType === 'homeroom' ? `${grade}-${classNm} 교실` : `${specialistSubject} 전담실`,
    });
    setNewEvtTitle('');
    setShowEventForm(false);
  };

  const handleSubmitTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    onAddTask(
      newTaskTitle.trim(),
      teacherType === 'homeroom' ? '담임업무' : `${specialistSubject} 전담`,
      newTaskDate || localTodayIso
    );
    setNewTaskTitle('');
  };

  const { pads: stickyPads } = useStickyMemoPads();

  const visibleMap: Record<HomeroomWidgetId, boolean> = useMemo(() => {
    const base: Record<string, boolean> =
      focusWidgetIds !== undefined
        ? (() => {
            const set = new Set(focusWidgetIds);
            return {
              clock: set.has('clock'),
              stickyMemo: set.has('stickyMemo'),
              timetable: set.has('timetable'),
              dailySchedule: set.has('dailySchedule'),
              miniTools: set.has('miniTools'),
              todaySchedule: set.has('todaySchedule'),
              schedule: set.has('schedule'),
              board: set.has('board'),
              meal: set.has('meal'),
              weeklyMeal: set.has('weeklyMeal'),
              attendanceNotes: set.has('attendanceNotes'),
              tasks: set.has('tasks'),
              portals: set.has('portals'),
            };
          })()
        : {
            clock: visibleWidgets.clock,
            stickyMemo: visibleWidgets.stickyMemo,
            timetable: visibleWidgets.timetable,
            dailySchedule: visibleWidgets.dailySchedule,
            miniTools: visibleWidgets.miniTools,
            todaySchedule: visibleWidgets.todaySchedule,
            schedule: visibleWidgets.schedule,
            board: visibleWidgets.board,
            meal: visibleWidgets.meal,
            weeklyMeal: visibleWidgets.weeklyMeal,
            attendanceNotes: visibleWidgets.attendanceNotes,
            tasks: visibleWidgets.tasks,
            portals: visibleWidgets.portals,
          };

    for (const pad of stickyPads) {
      base[pad.padId] = Boolean(base.stickyMemo);
    }
    return base as Record<HomeroomWidgetId, boolean>;
  }, [visibleWidgets, focusWidgetIds, stickyPads]);

  const dynamicLabels = useMemo(() => {
    const labels: Record<string, string> = { ...HOMEROOM_WIDGET_LABELS };
    stickyPads.forEach((pad, idx) => {
      labels[pad.padId] =
        stickyPads.length > 1 ? `포스트잇 메모 #${idx + 1}` : '포스트잇 메모장';
    });
    return labels as Record<HomeroomWidgetId, string>;
  }, [stickyPads]);

  const hasAnyVisible = Object.values(visibleMap).some(Boolean);

  const effectiveColCount: DashboardColumnCount = columnCount;

  const normalizedCols = useMemo(() => {
    const laneCount = Math.max(1, columnCount);
    const result: HomeroomWidgetId[][] = Array.from({ length: laneCount }, () => []);
    const seen = new Set<string>();
    const activePadIdSet = new Set(stickyPads.map((p) => p.padId));

    if (Array.isArray(layoutColumns)) {
      for (let i = 0; i < layoutColumns.length; i++) {
        const col = layoutColumns[i];
        if (!Array.isArray(col)) continue;
        const targetIdx = Math.min(i, laneCount - 1);
        for (const item of col) {
          if (isStickyMemoWidgetId(String(item)) && !activePadIdSet.has(String(item))) {
            continue;
          }
          if (!seen.has(String(item))) {
            seen.add(String(item));
            result[targetIdx].push(item);
          }
        }
      }
    }
    const baseFallbackPool = focusWidgetIds ?? DEFAULT_HOMEROOM_LAYOUT.flat();
    const expandedFallbackPool: HomeroomWidgetId[] = [];
    for (const item of baseFallbackPool) {
      if (item === 'stickyMemo') {
        for (const pad of stickyPads) {
          expandedFallbackPool.push(pad.padId as HomeroomWidgetId);
        }
      } else {
        expandedFallbackPool.push(item);
      }
    }
    for (const item of expandedFallbackPool) {
      if (!seen.has(String(item))) {
        seen.add(String(item));
        let shortestIdx = 0;
        for (let i = 1; i < laneCount; i++) {
          if (result[i].length < result[shortestIdx].length) {
            shortestIdx = i;
          }
        }
        result[shortestIdx].push(item);
      }
    }
    return result;
  }, [focusWidgetIds, layoutColumns, columnCount, stickyPads]);

  const lanes: DashboardLaneConfig[] = useMemo(() => {
    const laneNamesByCount: Record<DashboardColumnCount, string[]> = {
      1: ['전체 열'],
      2: ['왼쪽 열', '오른쪽 열'],
      3: ['왼쪽 열', '가운데 열', '오른쪽 열'],
      4: ['1열', '2열', '3열', '4열'],
    };
    const equalSpanByCount: Record<DashboardColumnCount, string> = {
      1: 'lg:col-span-12',
      2: 'lg:col-span-6',
      3: 'lg:col-span-4',
      4: 'lg:col-span-3',
    };
    const laneNames = laneNamesByCount[effectiveColCount];
    if (layoutEditMode) {
      return laneNames.map((label, i) => ({
        id: `hr-lane-${i}`,
        label,
        spanClass: equalSpanByCount[effectiveColCount],
      }));
    }

    const visiblePerCol = normalizedCols.map((col) => col.filter((id) => visibleMap[id]));
    const activeIndices = visiblePerCol
      .map((arr, idx) => (arr.length > 0 ? idx : -1))
      .filter((idx) => idx !== -1);

    const spans: Record<number, string> = {};
    for (let i = 0; i < effectiveColCount; i++) {
      spans[i] = equalSpanByCount[effectiveColCount];
    }

    if (activeIndices.length === 1) {
      spans[activeIndices[0]] = 'lg:col-span-12';
    } else if (activeIndices.length === 2) {
      const [a, b] = activeIndices;
      const aHasWide = visiblePerCol[a].some((id) => id === 'schedule' || id === 'board' || id === 'meal' || id === 'weeklyMeal');
      const bHasWide = visiblePerCol[b].some((id) => id === 'schedule' || id === 'board' || id === 'meal' || id === 'weeklyMeal');
      if (aHasWide && !bHasWide && !focusWidgetIds) {
        spans[a] = 'lg:col-span-7';
        spans[b] = 'lg:col-span-5';
      } else if (bHasWide && !aHasWide && !focusWidgetIds) {
        spans[a] = 'lg:col-span-5';
        spans[b] = 'lg:col-span-7';
      } else {
        spans[a] = 'lg:col-span-6';
        spans[b] = 'lg:col-span-6';
      }
    } else if (activeIndices.length === 3) {
      const score = (ids: HomeroomWidgetId[]) => {
        let maxW = 1;
        for (const id of ids) {
          if (id === 'schedule' || id === 'board' || id === 'meal' || id === 'weeklyMeal') maxW = Math.max(maxW, 3);
          else if (id === 'attendanceNotes') maxW = Math.max(maxW, 2);
        }
        return maxW;
      };
      const ranked = activeIndices
        .map((idx) => ({ idx, w: score(visiblePerCol[idx]) }))
        .sort((x, y) => y.w - x.w || x.idx - y.idx);

      if (ranked[0].w > ranked[2].w) {
        spans[ranked[0].idx] = 'lg:col-span-5';
        spans[ranked[1].idx] = 'lg:col-span-4';
        spans[ranked[2].idx] = 'lg:col-span-3';
      } else {
        for (const idx of activeIndices) {
          spans[idx] = 'lg:col-span-4';
        }
      }
    } else if (activeIndices.length === 4) {
      for (const idx of activeIndices) {
        spans[idx] = 'lg:col-span-3';
      }
    }

    return laneNames.map((label, i) => ({
      id: `hr-lane-${i}`,
      label,
      spanClass: spans[i],
    }));
  }, [effectiveColCount, focusWidgetIds, layoutEditMode, normalizedCols, visibleMap]);

  if (!hasAnyVisible) {
    return (
      <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          표시 중인 대시보드 위젯이 없습니다.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          대시보드 설정의 &apos;대시보드 위젯 선택&apos;에서 원하는 위젯을 켜 주세요.
        </p>
        <button
          type="button"
          onClick={onOpenSettings}
          className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800"
        >
          대시보드 설정 열기
        </button>
      </div>
    );
  }

  const renderWidget = (widgetId: HomeroomWidgetId): React.ReactNode => {
    switch (widgetId) {
      case 'clock':
        return (
          <ClockCard
            now={now}
            prefs={clockPrefs}
            onUpdatePrefs={onUpdateClockPrefs}
            onToggleClockOnly={onToggleClockOnly}
          />
        );

      case 'stickyMemo':
        return <StickyMemoWidgetCard padId="stickyMemo" />;

      case 'timetable':
        return (
            <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-800">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                주간 시간표
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {profileSubtitle}
              </p>
            </div>
          </div>

          {/* 5일 × 6교시 미니 격자 시간표 */}
          <div className="mt-2.5">
            <table className="w-full table-fixed border-collapse text-center">
              <thead>
                <tr>
                  <th className="w-6 pb-1.5 text-[10px] font-mono font-medium text-slate-400 dark:text-slate-500">
                    교시
                  </th>
                  {WEEKDAY_META.map((d) => {
                    const isTodayCol = d.idx === todayWeekday;
                    return (
                      <th key={d.idx} className="pb-1.5 px-0.5 font-semibold">
                        <span
                          className={`inline-flex items-center justify-center w-full py-0.5 rounded-md text-xs font-bold leading-tight ${d.headerClass} ${
                            isTodayCol
                              ? 'ring-2 ring-offset-1 ring-slate-900/35 dark:ring-white/50 dark:ring-offset-slate-900'
                              : 'opacity-90'
                          }`}
                        >
                          {d.label}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {[1, 2, 3, 4, 5, 6].map((periodNum) => (
                  <tr
                    key={periodNum}
                    className="border-t border-slate-200/90 dark:border-slate-700/80"
                  >
                    <td className="py-1.5 pr-1 font-mono tabular-nums text-xs font-bold text-slate-700 dark:text-slate-300">
                      {periodNum}
                    </td>
                    {WEEKDAY_META.map((d) => {
                      const cell = weeklyTimetable[d.idx]?.find((p) => p.period === periodNum);
                      const isTodayCol = d.idx === todayWeekday;
                      const isCurrent = isTodayCol && periodNum === activePeriod;
                      const isSelected =
                        selectedCellCoord.dayIdx === d.idx &&
                        selectedCellCoord.period === periodNum;
                      const isPastToday = isTodayCol && periodNum < activePeriod;
                      const subjectText = cell?.subject?.trim() || '';

                      return (
                        <td
                          key={d.idx}
                          className={`p-0 border-l border-slate-200/90 dark:border-slate-700/80 ${
                            isTodayCol && !isCurrent
                              ? 'bg-slate-50/75 dark:bg-slate-800/35'
                              : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectCell(d.idx, periodNum)}
                            title={
                              subjectText
                                ? `${d.label} ${periodNum}교시 ${subjectText}${cell?.note ? ` · ${cell.note}` : ''}`
                                : `${d.label} ${periodNum}교시 (클릭하여 과목 입력)`
                            }
                            className={`relative w-full h-7 px-0.5 flex items-center justify-center text-[11px] leading-none transition-colors ${
                              isCurrent
                                ? 'bg-teal-100/95 dark:bg-teal-900/65 text-teal-900 dark:text-teal-100 font-bold ring-1 ring-inset ring-teal-600/60'
                                : isSelected
                                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold ring-1 ring-inset ring-slate-400 dark:ring-slate-500'
                                : isPastToday
                                ? 'text-slate-400 dark:text-slate-500 font-medium hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                                : 'text-slate-800 dark:text-slate-200 font-semibold hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <span className="truncate max-w-full">
                              {subjectText}
                            </span>
                            {(cell?.originalSubject || cell?.isSpecialist) && subjectText && (
                              <span
                                aria-hidden="true"
                                className={`absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full ${
                                  cell.originalSubject
                                    ? 'bg-amber-500'
                                    : 'bg-teal-600 dark:bg-teal-400'
                                }`}
                              />
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 선택된 교시 상세 정보 및 빠른 수정 바 */}
          <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800">
            {isEditingCell ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  <span>
                    {WEEKDAY_META[selectedCellCoord.dayIdx].label}요일 {selectedCell.period}교시 수정
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsEditingCell(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={editSubject}
                    onChange={(e) => setEditSubject(e.target.value)}
                    placeholder="과목 (비우면 공강)"
                    className="px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    value={editRoom}
                    onChange={(e) => setEditRoom(e.target.value)}
                    placeholder="교실/장소"
                    className="px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <input
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="수업 메모 (준비물·전담 등)"
                  className="w-full px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsEditingCell(false)}
                    className="px-2 py-1 text-[11px] rounded-md text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    onClick={() => saveEditSelectedCell(selectedCell)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-teal-700 text-white hover:bg-teal-800"
                  >
                    저장
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-xs">
                    <span className="font-mono tabular-nums font-semibold text-teal-800 dark:text-teal-300">
                      {WEEKDAY_META[selectedCellCoord.dayIdx].label} {selectedCell.period}교시
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {selectedCell.subject || '수업 없음'}
                    </span>
                    {selectedCell.originalSubject && (
                      <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                        변경({selectedCell.originalSubject}→)
                      </span>
                    )}
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      {selectedCell.startTime}–{selectedCell.endTime}
                    </span>
                  </div>
                  {(selectedCell.isSpecialist || selectedCell.room || selectedCell.note) && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {[
                        selectedCell.isSpecialist ? selectedCell.specialistName || '전담' : null,
                        selectedCell.room,
                        selectedCell.note,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => startEditSelectedCell(selectedCell)}
                  title="선택 교시 교과 변경 / 메모 수정"
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
        );

      case 'dailySchedule':
        return (
            <DailyScheduleCard
              items={dailySchedule}
              notes={dailyScheduleNotes}
              now={now}
              onUpdateItems={onUpdateDailySchedule}
              onUpdateNotes={onUpdateDailyScheduleNotes}
              onResetDefault={onResetDailySchedule}
            />
        );

      case 'miniTools':
        return (
        <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="pb-3 border-b border-slate-200/80 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              수업 보조 미니 도구
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              교실 TV·전자칠판 원클릭 팝업
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button
              type="button"
              onClick={() => onOpenTool('timer')}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-teal-600/50 hover:bg-teal-50/60 dark:hover:bg-teal-950/40 text-left transition-colors"
            >
              <Timer className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  수업 타이머
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  종소리 알림
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenTool('picker')}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-teal-600/50 hover:bg-teal-50/60 dark:hover:bg-teal-950/40 text-left transition-colors"
            >
              <Shuffle className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  발표 뽑기
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {students.length > 0 ? `${students.length}명 명단 연동` : '명단 등록 필요'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenTool('seating')}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-teal-600/50 hover:bg-teal-50/60 dark:hover:bg-teal-950/40 text-left transition-colors"
            >
              <Grid2x2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  자리 배치
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  랜덤·교환
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenTool('traffic_vote')}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-teal-600/50 hover:bg-teal-50/60 dark:hover:bg-teal-950/40 text-left transition-colors"
            >
              <Volume2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  신호등 · 투표
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  소음·즉석투표
                </div>
              </div>
            </button>
          </div>
          <button
            type="button"
            onClick={() => onOpenTool('notice')}
            className="mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            학급 알림장 작성 및 복사
          </button>
        </div>
        );

      case 'todaySchedule':
        return (
          <TodayScheduleWidgetCard
            now={now}
            events={events}
            tasks={homeroomTasks}
            onAddEvent={onAddEvent}
            onDeleteEvent={onDeleteEvent}
            onToggleTask={onToggleTask}
          />
        );

      case 'schedule':
        return (
        <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  오늘 · 이번 주 학사일정 및 D-Day
                </h2>
                {calendarShareStatus === 'live' && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <Users className="w-2.5 h-2.5" />
                    학교 실시간 공유
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {calendarShareStatus === 'live'
                  ? `${schoolName} 접속 교직원 전체와 실시간 공유 중`
                  : calendarShareStatus === 'login-needed'
                  ? '클라우드 로그인 시 같은 학교 교직원과 실시간 공유됩니다'
                  : '학교 선택 및 로그인 시 같은 학교 교직원과 학사일정이 공유됩니다'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('sheet')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap transition-colors ${
                    scheduleViewMode === 'sheet'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  시트 일정
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('shared')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap transition-colors ${
                    scheduleViewMode === 'shared'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  공유 D-Day ({homeroomEvents.length})
                </button>
              </div>
              {scheduleViewMode === 'shared' && (
                <button
                  type="button"
                  onClick={() => setShowEventForm((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  일정 추가
                </button>
              )}
            </div>
          </div>

          {scheduleViewMode === 'sheet' ? (
            <SheetSchedulePanel
              now={now}
              existingEvents={events}
              onImportEventsToCalendar={(items) => {
                if (onAddEventsBatch) {
                  onAddEventsBatch(items);
                } else {
                  items.forEach((ev) => onAddEvent(ev));
                }
              }}
            />
          ) : (
            <>
              {showEventForm && (
                <form
                  onSubmit={handleSubmitEvent}
                  className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                >
                  <input
                    value={newEvtTitle}
                    onChange={(e) => setNewEvtTitle(e.target.value)}
                    placeholder="행사·회의·연수 제목 입력"
                    className="w-full px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={newEvtDate}
                      onChange={(e) => setNewEvtDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <select
                      value={newEvtCat}
                      onChange={(e) => setNewEvtCat(e.target.value as CalendarEvent['category'])}
                      className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="학교행사">학교행사</option>
                      <option value="학년회의">학년회의</option>
                      <option value="공개수업">공개수업</option>
                      <option value="연수">연수</option>
                    </select>
                    <button
                      type="submit"
                      className="ml-auto px-3 py-1.5 text-xs font-medium rounded-md bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap"
                    >
                      등록
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 mt-2">
                {homeroomEvents.length === 0 ? (
                  <div className="py-7 text-center text-xs text-slate-400">
                    <p>등록된 공유 학사일정이 없습니다.</p>
                    <p className="mt-1 text-[11px]">
                      상단 &apos;시트 일정&apos;에서 일괄 반영하거나 &apos;일정 추가&apos;를 이용해 주세요.
                    </p>
                  </div>
                ) : (
                homeroomEvents.map((evt) => {
                  const dday = getDDayInfo(evt.date);
                  return (
                    <div
                      key={evt.id}
                      className={`py-3 flex items-center justify-between gap-4 transition-opacity ${
                        dday.isPast ? 'opacity-45' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium text-slate-900 dark:text-slate-100 truncate ${
                            dday.isPast ? 'line-through' : ''
                          }`}
                        >
                          {evt.title}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-mono tabular-nums">{evt.date}</span>
                          {evt.time && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{evt.time}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{evt.category}</span>
                          {evt.location && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{evt.location}</span>
                            </>
                          )}
                          {evt.createdByName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate text-teal-700/80 dark:text-teal-400/80">
                                {evt.createdByName}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div
                          className={`font-mono tabular-nums text-xs font-semibold ${
                            dday.isToday
                              ? 'text-teal-700 dark:text-teal-300'
                              : dday.isPast
                              ? 'text-slate-400 dark:text-slate-500'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {dday.label}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteEvent(evt.id)}
                          title="일정 삭제"
                          className="p-1 text-slate-300 dark:text-slate-600 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
                )}
              </div>
            </>
          )}
        </div>
        );

      case 'meal': {
        const { showDishes, showAllergyStudents, showAllergenTable } = mealCardOptions;
        const mealCardTitle =
          !showDishes && showAllergyStudents && !showAllergenTable
            ? '우리 반 급식 알레르기 주의 학생'
            : showDishes && !showAllergyStudents && !showAllergenTable
            ? '오늘의 식단'
            : '오늘의 식단 · 알레르기 안내';
        const isPresetAll = showDishes && showAllergyStudents && showAllergenTable;
        const isPresetStudentsOnly = !showDishes && showAllergyStudents && !showAllergenTable;
        const isPresetDishesOnly = showDishes && !showAllergyStudents && !showAllergenTable;

        return (
        <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-800">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {mealCardTitle}
              </h2>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {meal.source === 'neis-live' && meal.dishes.length > 0 ? (
                  <>
                    <span className="truncate">{meal.schoolName}</span>
                    {meal.calories && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums shrink-0">{meal.calories}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="shrink-0">NEIS 실시간</span>
                  </>
                ) : (
                  <span>학교 NEIS 동기화 후 오늘의 급식 식단이 표시됩니다</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsEditingMealCard((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg border whitespace-nowrap transition-colors ${
                  isEditingMealCard
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {isEditingMealCard ? <Check className="w-3 h-3" /> : <Edit3 className="w-3 h-3" />}
                {isEditingMealCard ? '완료' : '수정'}
              </button>

              {hasSchoolConfigured ? (
                <button
                  type="button"
                  disabled={mealsRefreshing}
                  onClick={onRefreshMeals}
                  title="NEIS 급식 식단 새로고침"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${mealsRefreshing ? 'animate-spin' : ''}`} />
                  새로고침
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenNeisModal}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3" />
                  NEIS 연동
                </button>
              )}
            </div>
          </div>

          {/* 표시 항목 수정 바 (식단 / 주의 학생 / 알레르기 표 선택) */}
          {isEditingMealCard && (
            <div className="mt-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  표시 항목 선택
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateMealCardOptions({
                        showDishes: true,
                        showAllergyStudents: true,
                        showAllergenTable: true,
                      })
                    }
                    className={`px-2 py-0.5 text-[10px] font-medium rounded border transition-colors ${
                      isPresetAll
                        ? 'border-teal-600 bg-teal-700 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    전체 보기
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateMealCardOptions({
                        showDishes: false,
                        showAllergyStudents: true,
                        showAllergenTable: false,
                      })
                    }
                    className={`px-2 py-0.5 text-[10px] font-medium rounded border transition-colors ${
                      isPresetStudentsOnly
                        ? 'border-teal-600 bg-teal-700 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    주의 학생만
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateMealCardOptions({
                        showDishes: true,
                        showAllergyStudents: false,
                        showAllergenTable: false,
                      })
                    }
                    className={`px-2 py-0.5 text-[10px] font-medium rounded border transition-colors ${
                      isPresetDishesOnly
                        ? 'border-teal-600 bg-teal-700 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    식단만
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { key: 'showDishes' as const, label: '오늘의 식단' },
                  { key: 'showAllergyStudents' as const, label: '알레르기 주의 학생' },
                  { key: 'showAllergenTable' as const, label: '알레르기 표시 표' },
                ].map((opt) => {
                  const checked = mealCardOptions[opt.key];
                  const activeCount =
                    Number(showDishes) + Number(showAllergyStudents) + Number(showAllergenTable);
                  const disabled = checked && activeCount <= 1;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        updateMealCardOptions({
                          ...mealCardOptions,
                          [opt.key]: !checked,
                        })
                      }
                      className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-md border text-[11px] font-medium transition-colors disabled:opacity-50 ${
                        checked
                          ? 'border-teal-600/80 bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-900/40 text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-3 h-3 shrink-0" />
                      ) : (
                        <Square className="w-3 h-3 shrink-0" />
                      )}
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 오늘의 식단 목록 (컴팩트) */}
          {showDishes && (
            meal.dishes.length === 0 ? (
              <div className="py-5 text-center text-xs text-slate-400">
                <p>불러온 오늘의 급식 식단이 없습니다.</p>
                <p className="mt-1 text-[11px]">
                  {hasSchoolConfigured
                    ? '주말·휴업일이거나 아직 식단이 등록되지 않았습니다.'
                    : 'NEIS 연동 또는 대시보드 설정에서 학교를 선택해 동기화해 주세요.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 mt-2.5">
                {meal.dishes.map((dish, idx) => (
                  <div
                    key={`${dish.name}-${idx}`}
                    className="flex items-baseline justify-between gap-1.5 py-1 border-b border-slate-100 dark:border-slate-800/70 min-w-0"
                  >
                    <span
                      className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate leading-snug"
                      title={dish.name}
                    >
                      {dish.name}
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                      {dish.allergens.length > 0 ? dish.allergens.join('.') : '-'}
                    </span>
                  </div>
                ))}
              </div>
            )
          )}

          {/* 우리 반 알레르기 해당 학생 주의 알림 */}
          {showAllergyStudents && (
            <div
              className={
                showDishes
                  ? 'mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800'
                  : 'mt-2.5'
              }
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>우리 반 급식 알레르기 주의 학생 ({mealAllergyMatches.length}명)</span>
                </div>
                {privacyBlur && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    화면 보호 중
                  </span>
                )}
              </div>

              {mealAllergyMatches.length === 0 ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  오늘 식단에 해당하는 알레르기 보유 학생이 없습니다.
                </p>
              ) : (
                <div
                  className={`space-y-1.5 transition-all duration-200 ${
                    privacyBlur ? 'blur-sm select-none pointer-events-none' : ''
                  }`}
                >
                  {mealAllergyMatches.map(({ student, allergens, dishes }) => (
                    <div
                      key={student.number}
                      className="flex items-start justify-between gap-2 text-xs py-1 px-2 rounded-lg bg-red-50/70 dark:bg-red-950/30 border border-red-200/70 dark:border-red-900/50"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {student.number}번 {student.name}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 mx-1">·</span>
                        <span className="text-red-700 dark:text-red-300 font-medium">
                          {allergens.map((c) => `${ALLERGEN_MAP[c]}(${c})`).join(', ')}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[140px] shrink-0">
                        {dishes.join(', ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 알레르기 유발 식품 번호표 (1~19번 · 컴팩트 1줄 7개) */}
          {showAllergenTable && (
            <div
              className={
                showDishes || showAllergyStudents
                  ? 'mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800'
                  : 'mt-2.5'
              }
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  알레르기 유발 식품 표시 표 (1~19번)
                </span>
                {todayAllergenCodes.size > 0 && (
                  <span className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">
                    오늘 식단 포함 강조
                  </span>
                )}
              </div>
              <div className="rounded-md border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="grid grid-cols-7 bg-slate-200/80 dark:bg-slate-800 gap-px text-[10px] leading-tight">
                  {allergenEntries.map(({ code, label }) => {
                    const inTodayMeal = todayAllergenCodes.has(code);
                    return (
                      <div
                        key={code}
                        title={`${code}. ${label}`}
                        className={`px-1 py-1 flex items-center gap-0.5 min-w-0 ${
                          inTodayMeal
                            ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 font-semibold'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <span
                          className={`font-mono tabular-nums text-[9px] shrink-0 ${
                            inTodayMeal
                              ? 'text-amber-700 dark:text-amber-300 font-bold'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {code}.
                        </span>
                        <span className="truncate">{label}</span>
                      </div>
                    );
                  })}
                  {/* 20~21번 빈 칸 (7열 × 3행 마감) */}
                  <div className="bg-slate-50/70 dark:bg-slate-900/60" />
                  <div className="bg-slate-50/70 dark:bg-slate-900/60" />
                </div>
              </div>
            </div>
          )}
        </div>
        );
      }

      case 'weeklyMeal':
        return (
          <WeeklyMealCard
            schoolName={schoolName}
            weeklyMeals={weeklyMeals}
            now={now}
            mealsRefreshing={mealsRefreshing}
            hasSchoolConfigured={hasSchoolConfigured}
            onRefreshMeals={onRefreshMeals}
            onOpenNeisModal={onOpenNeisModal}
          />
        );

      case 'attendanceNotes':
        return (
        <div className="relative bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4 overflow-hidden">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                출결 및 학생 특이사항
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                재적 {students.length}명 · 화면 보호 모드 잠금 영역
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowRoster((v) => !v)}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {showRoster ? '메모 보기' : '출결 체크'}
              </button>
              <button
                type="button"
                onClick={() => setShowNoteForm((v) => !v)}
                title="학생 특이사항 추가"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Sensitive content area subject to privacy blur */}
          <div
            className={`transition-all duration-200 ${
              privacyBlur ? 'blur-md select-none pointer-events-none opacity-45' : ''
            }`}
          >
            {/* 4-item numeric attendance summary */}
            <div className="grid grid-cols-4 divide-x divide-slate-200 dark:divide-slate-800 py-3 border-b border-slate-100 dark:border-slate-800/80 text-center">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">출석</div>
                <div className="text-base font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {attendanceCounts.출석}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">결석</div>
                <div className="text-base font-mono tabular-nums font-semibold text-red-700 dark:text-red-400 mt-0.5">
                  {attendanceCounts.결석}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">지각</div>
                <div className="text-base font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                  {attendanceCounts.지각}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">조퇴</div>
                <div className="text-base font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                  {attendanceCounts.조퇴}
                </div>
              </div>
            </div>

            {showNoteForm && !showRoster && (
              <form
                onSubmit={handleSubmitNote}
                className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
              >
                <div className="flex items-center gap-2">
                  {students.length > 0 ? (
                    <select
                      value={newNoteStudent || students[0]?.name || ''}
                      onChange={(e) => setNewNoteStudent(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {students.map((s) => (
                        <option key={s.number} value={s.name}>
                          {s.number}번 {s.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={newNoteStudent}
                      onChange={(e) => setNewNoteStudent(e.target.value)}
                      placeholder="학생 이름 입력"
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  )}
                  <select
                    value={newNoteCat}
                    onChange={(e) => setNewNoteCat(e.target.value as StudentNoteCategory)}
                    className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="하교변경">하교변경</option>
                    <option value="보건·투약">보건·투약</option>
                    <option value="알레르기">알레르기</option>
                    <option value="출결·상담">출결·상담</option>
                  </select>
                </div>
                <input
                  value={newNoteContent}
                  onChange={(e) => setNewNoteContent(e.target.value)}
                  placeholder="투약 의뢰, 하교 변경, 보건실 방문 메모 입력"
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowNoteForm(false)}
                    className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 text-xs font-medium rounded-md bg-teal-700 text-white hover:bg-teal-800"
                  >
                    저장
                  </button>
                </div>
              </form>
            )}

            {showRoster ? (
              <div className="mt-3 space-y-2.5">
                <form
                  onSubmit={handleSubmitStudents}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      value={newStudentNames}
                      onChange={(e) => setNewStudentNames(e.target.value)}
                      placeholder="학생 이름 (쉼표로 일괄 등록 가능)"
                      className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 text-xs font-medium rounded bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
                    >
                      등록
                    </button>
                  </div>
                  <input
                    value={newStudentAllergies}
                    onChange={(e) => setNewStudentAllergies(e.target.value)}
                    placeholder="단일 등록 시 알레르기 번호 선택 입력 (예: 2, 4)"
                    className="w-full px-2 py-1 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                  />
                </form>

                {students.length === 0 ? (
                  <p className="py-5 text-center text-xs text-slate-400">
                    등록된 학생이 없습니다. 위 입력창에 우리 반 학생 이름을 등록해 주세요.
                  </p>
                ) : (
                  <>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      클릭하여 출석 → 결석 → 지각 → 조퇴 전환 · ×로 명단 삭제
                    </p>
                    <div className="grid grid-cols-3 gap-1.5 max-h-56 overflow-y-auto widget-scroll pr-1">
                      {students.map((s) => (
                        <div
                          key={s.number}
                          className={`relative rounded-md border transition-colors ${
                            s.attendance === '출석'
                              ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200'
                              : s.attendance === '결석'
                              ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300'
                              : s.attendance === '지각'
                              ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                              : 'border-slate-400 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onCycleAttendance(s.number)}
                            className="w-full px-2 py-1.5 text-left"
                          >
                            <div className="text-xs font-medium truncate pr-3">
                              <span className="font-mono text-[10px] mr-1 opacity-70">{s.number}</span>
                              {s.name}
                            </div>
                            <div className="text-[10px] font-medium mt-0.5">{s.attendance}</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteStudent(s.number)}
                            title={`${s.name} 삭제`}
                            className="absolute top-1 right-1 p-0.5 text-slate-300 hover:text-red-600 dark:text-slate-600 dark:hover:text-red-400"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                {/* Category Filter Tabs */}
                <div className="flex items-center gap-1 mt-3 pb-2 overflow-x-auto">
                  {(['전체', '하교변경', '보건·투약', '알레르기', '출결·상담'] as const).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setNoteFilter(cat)}
                        className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors ${
                          noteFilter === cat
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {cat}
                      </button>
                    )
                  )}
                </div>

                {/* Notes List */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-60 overflow-y-auto widget-scroll pr-1">
                  {filteredNotes.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      해당 분류의 당일 특이사항이 없습니다.
                    </p>
                  ) : (
                    filteredNotes.map((note) => (
                      <div
                        key={note.id}
                        className={`py-2.5 flex items-start gap-2.5 ${
                          note.resolved ? 'opacity-45' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleNoteResolved(note.id)}
                          className="mt-0.5 text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 shrink-0"
                          title="확인 완료 표시"
                        >
                          {note.resolved ? (
                            <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {note.studentNumber > 0 ? `${note.studentNumber}번 ` : ''}
                              {note.studentName}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span
                              className={`font-medium ${
                                note.category === '알레르기' || note.category === '보건·투약'
                                  ? 'text-red-700 dark:text-red-400'
                                  : note.category === '하교변경'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {note.category}
                            </span>
                            {note.timeLabel && (
                              <>
                                <span className="text-slate-400">·</span>
                                <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                                  {note.timeLabel}
                                </span>
                              </>
                            )}
                          </div>
                          <p
                            className={`text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed ${
                              note.resolved ? 'line-through' : ''
                            }`}
                          >
                            {note.content}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          title="메모 삭제"
                          className="p-1 text-slate-300 dark:text-slate-600 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>

          {/* Privacy Blur Shield Overlay */}
          {privacyBlur && (
            <div className="absolute inset-x-0 bottom-0 top-[62px] flex flex-col items-center justify-center p-6 text-center bg-white/40 dark:bg-slate-950/50 backdrop-blur-[2px]">
              <div className="w-10 h-10 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center mb-2.5">
                <Lock className="w-4 h-4" />
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                학생 민감정보 보호 중
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-[230px]">
                교실 TV·전자칠판 미러링 시 출결, 투약, 알레르기 및 하교 메모를 안전하게 가립니다.
              </p>
              <button
                type="button"
                onClick={onTogglePrivacyBlur}
                className="mt-3 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity"
              >
                잠금 해제
              </button>
            </div>
          )}
        </div>
        );

      case 'tasks':
        return (
        <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-200/80 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              담임 할 일 · 마감 체크리스트
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {homeroomTasks.filter((t) => !t.completed).length}건 남음
            </span>
          </div>

          <form onSubmit={handleSubmitTask} className="mt-3 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <input
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="새 업무 또는 제출 마감 입력 후 Enter"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                추가
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                <Calendar className="w-3 h-3" />
                <span>마감일</span>
              </label>
              <input
                type="date"
                value={newTaskDate}
                onChange={(e) => setNewTaskDate(e.target.value)}
                aria-label="할 일 마감 날짜"
                className="px-2 py-1 text-[11px] font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-600"
              />
              {newTaskDate !== localTodayIso && (
                <button
                  type="button"
                  onClick={() => setNewTaskDate(localTodayIso)}
                  className="px-1.5 py-0.5 text-[10px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  오늘
                </button>
              )}
            </div>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 mt-2">
            {homeroomTasks.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-400">
                등록된 할 일이 없습니다.
              </p>
            ) : (
            homeroomTasks.map((task) => {
              const dday = getDDayInfo(task.dueDate);
              const isEditingDate = editingTaskDateId === task.id;
              return (
                <div
                  key={task.id}
                  className={`py-2 flex items-start gap-2 ${task.completed ? 'opacity-45' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className="mt-0.5 text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 shrink-0"
                  >
                    {task.completed ? (
                      <CheckSquare className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs font-medium text-slate-800 dark:text-slate-200 leading-snug ${
                        task.completed ? 'line-through' : ''
                      }`}
                    >
                      {task.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      <span>{task.department}</span>
                      <span>·</span>
                      {isEditingDate && onUpdateTaskDueDate ? (
                        <input
                          type="date"
                          value={task.dueDate}
                          autoFocus
                          onChange={(e) => {
                            if (e.target.value) {
                              onUpdateTaskDueDate(task.id, e.target.value);
                            }
                            setEditingTaskDateId(null);
                          }}
                          onBlur={() => setEditingTaskDateId(null)}
                          className="px-1.5 py-0.5 text-[11px] font-mono rounded border border-teal-500 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (onUpdateTaskDueDate) setEditingTaskDateId(task.id);
                          }}
                          title={onUpdateTaskDueDate ? '클릭하여 마감 날짜 변경' : undefined}
                          className={`inline-flex items-center gap-1 font-mono tabular-nums rounded px-1 -mx-1 transition-colors ${
                            onUpdateTaskDueDate
                              ? 'hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                              : 'cursor-default'
                          } ${
                            !task.completed && (dday.isToday || dday.isPast)
                              ? 'text-red-700 dark:text-red-400 font-semibold'
                              : ''
                          }`}
                        >
                          <span>
                            {task.dueDate}
                            {dday.isToday
                              ? ` (${task.dueTime ? `오늘 ${task.dueTime}` : '오늘'})`
                              : dday.label
                              ? ` (${dday.label})`
                              : ''}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    className="p-1 text-slate-300 dark:text-slate-600 hover:text-red-600 shrink-0"
                    title="삭제"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
            )}
          </div>
        </div>
        );

      case 'board':
        return (
          <SchoolBoardCard
            schoolName={schoolName}
            shareStatus={calendarShareStatus}
            memberCount={boardMemberCount}
            currentUserUid={currentUserUid}
            posts={boardPosts}
            onCreatePost={onCreateBoardPost}
            onUpdatePost={onUpdateBoardPost}
            onTogglePinPost={onTogglePinBoardPost}
            onDeletePost={onDeleteBoardPost}
            onOpenSettings={onOpenSettings}
            onSignInGoogle={onSignInGoogle}
          />
        );

      case 'portals':
        return (
          <QuickPortalsCard
            portals={portals}
            onUpdatePortals={onUpdatePortals}
            onResetPortals={onResetPortals}
          />
        );

      default:
        if (isStickyMemoWidgetId(String(widgetId))) {
          return <StickyMemoWidgetCard padId={String(widgetId)} />;
        }
        return null;
    }
  };

  return (
    <DashboardLayoutBoard<HomeroomWidgetId>
      columns={normalizedCols}
      defaultColumns={normalizedCols}
      lanes={lanes}
      visibleMap={visibleMap}
      labels={dynamicLabels}
      editMode={layoutEditMode}
      columnCount={effectiveColCount}
      onChangeColumnCount={onChangeColumnCount}
      onChangeColumns={onChangeLayoutColumns}
      onResetLayout={onResetLayout}
      onExitEditMode={onExitLayoutEditMode}
      renderWidget={(id) => renderWidget(id)}
    />
  );
};
