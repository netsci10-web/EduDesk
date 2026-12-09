import React, { useEffect, useMemo, useState } from 'react';
import {
  Phone,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_ADMIN_LAYOUT } from '../data/initialData';
import { evaluateAirGrade } from '../services/environmentApi';
import {
  formatHHMM,
  formatIsoDate,
  getWorkSyncDailySummary,
  subscribeWorkSyncUpdates,
  type WorkSyncDailySummary,
  type WorkSyncEvent,
} from '../services/workSyncStorage';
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
import { SchoolWideTimetableCard } from './SchoolWideTimetableCard';
import { SheetSchedulePanel } from './SheetSchedulePanel';
import {
  isStickyMemoWidgetId,
  StickyMemoWidgetCard,
  useStickyMemoPads,
} from './StickyMemoWidgetCard';
import { TodayScheduleWidgetCard } from './TodayScheduleWidgetCard';
import { WeeklyMealCard } from './WeeklyMealCard';
import { WorkSyncAttendancePanel } from './WorkSyncAttendancePanel';

function getLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortKoreanDate(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  return `${m}.${d}(${days[dt.getDay()]})`;
}
import type {
  AdminTask,
  AdminWidgetId,
  CalendarEvent,
  ClockPreferences,
  DailyScheduleItem,
  DashboardVisibility,
  DocStatus,
  NeisConfig,
  PortalLink,
  SafetyCheckItem,
  SchoolBoardCategory,
  SchoolBoardPost,
  SpecialRoomBooking,
  StaffLeaveRecord,
  VisitorSchedule,
  WeatherAirInfo,
  WeeklyMealDay,
} from '../types/widget';

const ADMIN_WIDGET_LABELS: Record<AdminWidgetId, string> = {
  adminKpi: '핵심 현황 요약 (4대 지표)',
  clock: '시계',
  stickyMemo: '포스트잇 메모장',
  dailySchedule: '일과 운영표',
  adminTimetable: '전교 당일 시간표 모음 (NEIS)',
  board: '교직원 공유 게시판',
  todaySchedule: '오늘의 일정',
  adminSchedule: '통합 학교 일정 · 방문객',
  weeklyMeal: '금주의 식단',
  adminStaff: '교직원 복무 · 보결 배정',
  adminDocs: '공문 · 행정 마감 트래커',
  adminOps: '특별실 · 안전 · 업무 포털',
};

interface AdminDashboardProps {
  schoolName: string;
  schoolPhone?: string;
  neisConfig: NeisConfig;
  schoolYear: string;
  semester: '1' | '2';
  activePeriod?: number;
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
  staffLeaves: StaffLeaveRecord[];
  onAssignSubstitute: (leaveId: string, substituteName: string) => void;
  onAddStaffLeave: (rec: Omit<StaffLeaveRecord, 'id'>) => void;
  onDeleteStaffLeave: (id: string) => void;
  tasks: AdminTask[];
  onCycleDocStatus: (taskId: string) => void;
  onAddAdminDoc: (title: string, department: string, assignee: string, dueDate: string) => void;
  onDeleteTask: (id: string) => void;
  roomBookings: SpecialRoomBooking[];
  onUpdateBookingStatus: (bookingId: string, status: SpecialRoomBooking['status']) => void;
  onAddRoomBooking: (rec: Omit<SpecialRoomBooking, 'id' | 'status'>) => void;
  onDeleteRoomBooking: (id: string) => void;
  visitors: VisitorSchedule[];
  onToggleVisitorCheckIn: (visitorId: string) => void;
  onAddVisitor: (rec: Omit<VisitorSchedule, 'id' | 'checkedIn'>) => void;
  onDeleteVisitor: (id: string) => void;
  safetyItems: SafetyCheckItem[];
  onToggleSafetyItem: (id: string) => void;
  onAddSafetyItem: (rec: Omit<SafetyCheckItem, 'id'>) => void;
  onDeleteSafetyItem: (id: string) => void;
  weather: WeatherAirInfo | null;
  weeklyMeals: WeeklyMealDay[];
  mealsRefreshing: boolean;
  hasSchoolConfigured: boolean;
  onRefreshMeals: () => void;
  onOpenNeisModal: () => void;
  portals: PortalLink[];
  onUpdatePortals: (next: PortalLink[]) => void;
  onResetPortals: () => void;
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
  layoutColumns: AdminWidgetId[][];
  columnCount: DashboardColumnCount;
  layoutEditMode: boolean;
  onChangeColumnCount: (next: DashboardColumnCount) => void;
  onChangeLayoutColumns: (next: AdminWidgetId[][]) => void;
  onResetLayout: () => void;
  onExitLayoutEditMode: () => void;
  focusWidgetIds?: AdminWidgetId[];
}

function getDDayText(dateStr: string): { label: string; isPast: boolean; isToday: boolean } {
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const [y, m, d] = dateStr.split('-').map(Number);
  const targetMidnight = new Date(y, (m || 1) - 1, d || 1).getTime();
  const diff = Math.round((targetMidnight - todayMidnight) / 86400000);
  if (diff === 0) return { label: 'D-Day', isPast: false, isToday: true };
  if (diff < 0) return { label: `D+${Math.abs(diff)}`, isPast: true, isToday: false };
  return { label: `D-${diff}`, isPast: false, isToday: false };
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  schoolName,
  schoolPhone,
  neisConfig,
  schoolYear,
  semester,
  activePeriod,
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
  staffLeaves,
  onAssignSubstitute,
  onAddStaffLeave,
  onDeleteStaffLeave,
  tasks,
  onCycleDocStatus,
  onAddAdminDoc,
  onDeleteTask,
  roomBookings,
  onUpdateBookingStatus,
  onAddRoomBooking,
  onDeleteRoomBooking,
  visitors,
  onToggleVisitorCheckIn,
  onAddVisitor,
  onDeleteVisitor,
  safetyItems,
  onToggleSafetyItem,
  onAddSafetyItem,
  onDeleteSafetyItem,
  weather,
  weeklyMeals,
  mealsRefreshing,
  hasSchoolConfigured,
  onRefreshMeals,
  onOpenNeisModal,
  portals,
  onUpdatePortals,
  onResetPortals,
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
  const [adminScheduleMode, setAdminScheduleMode] = useState<'sheet' | 'shared'>('sheet');
  const [scheduleFilter, setScheduleFilter] = useState<'전체' | '학사·회의' | '외부방문' | '특별실'>('전체');
  const [showAdminEvtForm, setShowAdminEvtForm] = useState(false);
  const [adminEvtTitle, setAdminEvtTitle] = useState('');
  const [adminEvtDate, setAdminEvtDate] = useState(() => getLocalIsoDate(new Date()));
  const [adminEvtCat, setAdminEvtCat] = useState<CalendarEvent['category']>('학교행사');

  // Doc form
  const [showDocForm, setShowDocForm] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docDept, setDocDept] = useState('교무기획부');
  const [docAssignee, setDocAssignee] = useState('');
  const [docDue, setDocDue] = useState(() => getLocalIsoDate(new Date()));

  // Staff leave form + WorkSync Pro panel toggle + inline substitute assignment input map
  const [staffPanelMode, setStaffPanelMode] = useState<'worksync' | 'substitute'>('worksync');
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [leaveDateFilter, setLeaveDateFilter] = useState<'전체' | '오늘' | '예정'>('전체');
  const [leaveDate, setLeaveDate] = useState(() => getLocalIsoDate(new Date()));
  const [leaveEndDate, setLeaveEndDate] = useState('');
  const [leaveName, setLeaveName] = useState('');
  const [leaveRole, setLeaveRole] = useState('');
  const [leaveType, setLeaveType] = useState<StaffLeaveRecord['leaveType']>('출장');
  const [leaveTime, setLeaveTime] = useState('09:00–16:30');
  const [leaveReason, setLeaveReason] = useState('');
  const [leavePeriods, setLeavePeriods] = useState('');
  const [subDrafts, setSubDrafts] = useState<Record<string, string>>({});

  // Visitor form
  const [showVisitorForm, setShowVisitorForm] = useState(false);
  const [visName, setVisName] = useState('');
  const [visOrg, setVisOrg] = useState('');
  const [visTime, setVisTime] = useState('10:00');
  const [visLoc, setVisLoc] = useState('');

  // Room booking form
  const [showRoomForm, setShowRoomForm] = useState(false);
  const [rmName, setRmName] = useState('');
  const [rmReq, setRmReq] = useState('');
  const [rmSlot, setRmSlot] = useState('');
  const [rmPurpose, setRmPurpose] = useState('');

  // Safety item form
  const [showSafetyForm, setShowSafetyForm] = useState(false);
  const [sfArea, setSfArea] = useState('');
  const [sfNote, setSfNote] = useState('');

  const [showManualModal, setShowManualModal] = useState(false);
  const [showEmergencyContacts, setShowEmergencyContacts] = useState(false);

  const todayIso = useMemo(() => getLocalIsoDate(now), [now]);
  const [workSyncToday, setWorkSyncToday] = useState<WorkSyncDailySummary>(() =>
    getWorkSyncDailySummary(new Date())
  );

  useEffect(() => {
    const refresh = () => setWorkSyncToday(getWorkSyncDailySummary(new Date()));
    refresh();
    return subscribeWorkSyncUpdates(refresh);
  }, [todayIso]);

  const filteredStaffLeaves = useMemo(() => {
    const sorted = [...staffLeaves].sort((a, b) => {
      const da = a.date || todayIso;
      const db = b.date || todayIso;
      return da.localeCompare(db);
    });
    if (leaveDateFilter === '전체') return sorted;
    if (leaveDateFilter === '오늘') {
      return sorted.filter((l) => {
        const start = l.date || todayIso;
        const end = l.endDate || start;
        return start <= todayIso && end >= todayIso;
      });
    }
    return sorted.filter((l) => {
      const start = l.date || todayIso;
      const end = l.endDate || start;
      return end >= todayIso;
    });
  }, [staffLeaves, leaveDateFilter, todayIso]);

  const leaveCounts = useMemo(() => {
    let trip = 0;
    let annual = 0;
    let sick = 0;
    let unassignedSubs = 0;
    let assignedSubs = 0;
    staffLeaves.forEach((l) => {
      if (l.leaveType === '출장') trip++;
      if (l.leaveType === '연가') annual++;
      if (l.leaveType === '병가') sick++;
      if (l.needsSubstitute) {
        if (l.substituteTeacher) assignedSubs++;
        else unassignedSubs++;
      }
    });
    const useWs = workSyncToday.activeEvents.length > 0;
    return {
      total: useWs ? workSyncToday.activeEvents.length : staffLeaves.length,
      trip: useWs ? workSyncToday.tripCount : trip,
      annual: useWs ? workSyncToday.annualCount : annual,
      sick: useWs ? workSyncToday.sickCount : sick,
      unassignedSubs,
      assignedSubs,
    };
  }, [staffLeaves, workSyncToday]);

  const handleSyncWorkSyncEventToSub = (ev: WorkSyncEvent) => {
    const s = new Date(ev.start);
    const e = new Date(ev.end);
    const startIso = formatIsoDate(s);
    const endIso = formatIsoDate(e);
    const mappedType: StaffLeaveRecord['leaveType'] =
      ev.type === '출장'
        ? '출장'
        : ev.type === '연가'
        ? '연가'
        : ev.type === '병가'
        ? '병가'
        : '공가';
    onAddStaffLeave({
      date: startIso,
      endDate: endIso > startIso ? endIso : undefined,
      staffName: ev.name,
      roleTitle: ev.position || '교직원',
      leaveType: mappedType,
      timeRange: `${formatHHMM(s) || '09:00'}–${formatHHMM(e) || '17:00'}`,
      reason: ev.tripPlace ? `[${ev.tripPlace}] ${ev.details}` : ev.details || ev.originalStatus,
      needsSubstitute: true,
      substitutePeriods: '보결 시간 지정 필요',
      substituteTeacher: null,
    });
  };

  const airEval = useMemo(() => {
    if (!weather) return null;
    return evaluateAirGrade(weather.pm10, weather.pm25);
  }, [weather]);

  const filteredEvents = useMemo(() => {
    const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));
    if (scheduleFilter === '전체') return sorted;
    if (scheduleFilter === '외부방문') return sorted.filter((e) => e.category === '외부방문');
    if (scheduleFilter === '특별실') return sorted.filter((e) => e.category === '특별실');
    return sorted.filter((e) => e.category !== '외부방문' && e.category !== '특별실');
  }, [events, scheduleFilter]);

  const officialDocs = useMemo(
    () => tasks.filter((t) => t.type === '공문·보고'),
    [tasks]
  );

  const deptProgress = useMemo(() => {
    const map = new Map<string, { total: number; sum: number }>();
    officialDocs.forEach((d) => {
      const pct = d.status === '결재완료' ? 100 : d.progressPct ?? (d.status === '검토중' ? 70 : 30);
      const cur = map.get(d.department) ?? { total: 0, sum: 0 };
      map.set(d.department, { total: cur.total + 1, sum: cur.sum + pct });
    });
    return Array.from(map.entries()).map(([dept, val]) => ({
      dept,
      pct: Math.round(val.sum / val.total),
    }));
  }, [officialDocs]);

  const pendingBookings = roomBookings.filter((b) => b.status === '대기').length;

  const handleAddDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim()) return;
    onAddAdminDoc(docTitle.trim(), docDept, docAssignee.trim() || '담당자', docDue);
    setDocTitle('');
    setDocAssignee('');
    setShowDocForm(false);
  };

  const handleSubmitLeave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveName.trim()) return;
    const normalizedStart = leaveDate || todayIso;
    const normalizedEnd =
      leaveEndDate && leaveEndDate > normalizedStart ? leaveEndDate : undefined;
    onAddStaffLeave({
      date: normalizedStart,
      endDate: normalizedEnd,
      staffName: leaveName.trim(),
      roleTitle: leaveRole.trim() || '교직원',
      leaveType,
      timeRange: leaveTime.trim() || '종일',
      reason: leaveReason.trim() || '-',
      needsSubstitute: Boolean(leavePeriods.trim()),
      substitutePeriods: leavePeriods.trim() || '해당 없음',
      substituteTeacher: null,
    });
    setLeaveName('');
    setLeaveRole('');
    setLeaveReason('');
    setLeavePeriods('');
    setLeaveEndDate('');
    setShowLeaveForm(false);
  };

  const handleSubmitVisitor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!visName.trim()) return;
    onAddVisitor({
      name: visName.trim(),
      organization: visOrg.trim() || '-',
      purpose: '',
      time: visTime.trim() || '-',
      location: visLoc.trim() || '교무실',
    });
    setVisName('');
    setVisOrg('');
    setVisLoc('');
    setShowVisitorForm(false);
  };

  const handleSubmitRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rmName.trim()) return;
    onAddRoomBooking({
      roomName: rmName.trim(),
      requester: rmReq.trim() || '신청자',
      timeSlot: rmSlot.trim() || '오늘',
      purpose: rmPurpose.trim() || '-',
    });
    setRmName('');
    setRmReq('');
    setRmSlot('');
    setRmPurpose('');
    setShowRoomForm(false);
  };

  const handleSubmitSafety = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sfArea.trim()) return;
    onAddSafetyItem({
      area: sfArea.trim(),
      status: '양호',
      lastChecked: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false }),
      note: sfNote.trim() || '-',
    });
    setSfArea('');
    setSfNote('');
    setShowSafetyForm(false);
  };

  const docStatusStyle = (status: DocStatus) => {
    if (status === '결재완료') return 'text-emerald-700 dark:text-emerald-400';
    if (status === '검토중') return 'text-amber-700 dark:text-amber-400';
    return 'text-red-700 dark:text-red-400';
  };

  const { pads: stickyPads } = useStickyMemoPads();

  const visibleMap: Record<AdminWidgetId, boolean> = useMemo(() => {
    const base: Record<string, boolean> =
      focusWidgetIds !== undefined
        ? (() => {
            const set = new Set(focusWidgetIds);
            return {
              adminKpi: set.has('adminKpi'),
              clock: set.has('clock'),
              stickyMemo: set.has('stickyMemo'),
              dailySchedule: set.has('dailySchedule'),
              adminTimetable: set.has('adminTimetable'),
              board: set.has('board'),
              todaySchedule: set.has('todaySchedule'),
              adminSchedule: set.has('adminSchedule'),
              weeklyMeal: set.has('weeklyMeal'),
              adminStaff: set.has('adminStaff'),
              adminDocs: set.has('adminDocs'),
              adminOps: set.has('adminOps'),
            };
          })()
        : {
            adminKpi: visibleWidgets.adminKpi,
            clock: visibleWidgets.clock,
            stickyMemo: visibleWidgets.stickyMemo,
            dailySchedule: visibleWidgets.dailySchedule,
            adminTimetable: visibleWidgets.adminTimetable,
            board: visibleWidgets.board,
            todaySchedule: visibleWidgets.todaySchedule,
            adminSchedule: visibleWidgets.adminSchedule,
            weeklyMeal: visibleWidgets.weeklyMeal,
            adminStaff: visibleWidgets.adminStaff,
            adminDocs: visibleWidgets.adminDocs,
            adminOps: visibleWidgets.adminOps,
          };

    for (const pad of stickyPads) {
      base[pad.padId] = Boolean(base.stickyMemo);
    }
    return base as Record<AdminWidgetId, boolean>;
  }, [visibleWidgets, focusWidgetIds, stickyPads]);

  const dynamicLabels = useMemo(() => {
    const labels: Record<string, string> = { ...ADMIN_WIDGET_LABELS };
    stickyPads.forEach((pad, idx) => {
      labels[pad.padId] =
        stickyPads.length > 1 ? `포스트잇 메모 #${idx + 1}` : '포스트잇 메모장';
    });
    return labels as Record<AdminWidgetId, string>;
  }, [stickyPads]);

  const hasAnyVisible = Object.values(visibleMap).some(Boolean);

  const effectiveBottomCount: DashboardColumnCount = columnCount;

  const normalizedCols = useMemo(() => {
    const laneCount = 1 + Math.max(1, columnCount);
    const result: AdminWidgetId[][] = Array.from({ length: laneCount }, () => []);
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
    const baseFallbackPool = focusWidgetIds ?? DEFAULT_ADMIN_LAYOUT.flat();
    const expandedFallbackPool: AdminWidgetId[] = [];
    for (const item of baseFallbackPool) {
      if (item === 'stickyMemo') {
        for (const pad of stickyPads) {
          expandedFallbackPool.push(pad.padId as AdminWidgetId);
        }
      } else {
        expandedFallbackPool.push(item);
      }
    }
    for (const item of expandedFallbackPool) {
      if (!seen.has(String(item))) {
        seen.add(String(item));
        if (item === 'adminKpi' && (!Array.isArray(layoutColumns) || layoutColumns.length === 0)) {
          result[0].push(item);
        } else {
          let shortestIdx = 1;
          for (let i = 2; i < laneCount; i++) {
            if (result[i].length < result[shortestIdx].length) {
              shortestIdx = i;
            }
          }
          result[shortestIdx].push(item);
        }
      }
    }
    return result;
  }, [focusWidgetIds, layoutColumns, columnCount, stickyPads]);

  const lanes: DashboardLaneConfig[] = useMemo(() => {
    const bottomNamesByCount: Record<DashboardColumnCount, string[]> = {
      1: ['본문 전체 열'],
      2: ['왼쪽 열', '오른쪽 열'],
      3: ['왼쪽 열', '가운데 열', '오른쪽 열'],
      4: ['1열', '2열', '3열', '4열'],
    };
    const spanByCount: Record<number, string> = {
      1: 'lg:col-span-12',
      2: 'lg:col-span-6',
      3: 'lg:col-span-4',
      4: 'lg:col-span-3',
    };
    const bottomNames = bottomNamesByCount[effectiveBottomCount];
    const topLane: DashboardLaneConfig = {
      id: 'admin-lane-top',
      label: '상단 전체 열',
      spanClass: 'lg:col-span-12',
      isFullRow: true,
    };

    if (layoutEditMode) {
      return [
        topLane,
        ...bottomNames.map((label, i) => ({
          id: `admin-lane-${i + 1}`,
          label,
          spanClass: spanByCount[effectiveBottomCount],
        })),
      ];
    }

    const activeBottomCount = bottomNames.filter((_, i) =>
      normalizedCols[i + 1]?.some((id) => visibleMap[id])
    ).length;
    const effectiveSpan = spanByCount[Math.max(1, activeBottomCount)] ?? 'lg:col-span-4';

    return [
      topLane,
      ...bottomNames.map((label, i) => ({
        id: `admin-lane-${i + 1}`,
        label,
        spanClass: effectiveSpan,
      })),
    ];
  }, [effectiveBottomCount, focusWidgetIds, layoutEditMode, normalizedCols, visibleMap]);

  if (!hasAnyVisible) {
    return (
      <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          표시 중인 관리자 대시보드 위젯이 없습니다.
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

  const renderWidget = (widgetId: AdminWidgetId, laneIdx: number): React.ReactNode => {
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

      case 'adminKpi':
        return (
        <section
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            laneIdx === 0 ? 'lg:grid-cols-4 gap-4' : 'gap-3'
          }`}
        >
          <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">당일 등록 복무 현황</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {leaveCounts.total}명
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">복무 등록</span>
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              출장 {leaveCounts.trip} · 연가 {leaveCounts.annual} · 병가 {leaveCounts.sick}
            </div>
          </div>

          <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">보결 · 수업 대체 배정</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span
                className={`text-2xl font-mono tabular-nums font-semibold ${
                  leaveCounts.unassignedSubs > 0
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {leaveCounts.unassignedSubs > 0
                  ? `미배정 ${leaveCounts.unassignedSubs}건`
                  : leaveCounts.assignedSubs > 0
                  ? '배정 완료'
                  : '보결 없음'}
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-300">
              확정 {leaveCounts.assignedSubs}건 · 특별실 승인 대기 {pendingBookings}건
            </div>
          </div>

          <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">기상 · 미세먼지 안전 단계</span>
              <button
                type="button"
                onClick={() => setShowManualModal(true)}
                className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
              >
                대응 매뉴얼
              </button>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              {weather && airEval ? (
                <span
                  className={`text-xl font-semibold ${
                    airEval.outdoorStatus === 'indoor'
                      ? 'text-red-700 dark:text-red-400'
                      : airEval.outdoorStatus === 'caution'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {airEval.outdoorStatus === 'indoor'
                    ? '경보 · 실내 전환'
                    : airEval.outdoorStatus === 'caution'
                    ? '주의 · 정상 수업'
                    : '정상 · 야외 가능'}
                </span>
              ) : (
                <span className="text-base font-medium text-slate-400">실시간 기상 대기 중</span>
              )}
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              {weather
                ? `${weather.temperature}°C · PM10 ${weather.pm10} · PM2.5 ${weather.pm25}`
                : 'Open-Meteo 실시간 측정 연결'}
            </div>
          </div>

          <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">오늘의 방문객 · 외부 강사</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {visitors.length}건
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                입실 확인 {visitors.filter((v) => v.checkedIn).length}건
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-300 truncate">
              {visitors.length === 0
                ? '등록된 외부 방문객 없음'
                : `다음: ${visitors.find((v) => !v.checkedIn)?.name ?? '전원 방문 완료'}`}
            </div>
          </div>
        </section>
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

      case 'adminTimetable':
        return (
          <SchoolWideTimetableCard
            neisConfig={neisConfig}
            schoolYear={schoolYear}
            semester={semester}
            now={now}
            activePeriod={activePeriod}
            hasSchoolConfigured={hasSchoolConfigured}
            onOpenNeisModal={onOpenNeisModal}
          />
        );

      case 'todaySchedule':
        return (
          <TodayScheduleWidgetCard
            now={now}
            events={events}
            tasks={tasks}
            onAddEvent={onAddEvent}
            onDeleteEvent={onDeleteEvent}
          />
        );

      case 'adminSchedule':
        return (
            <section className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      학교 전체 일정 · 외부 방문 · 특별실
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
                      ? `${schoolName} 접속 교직원 전체와 학사일정 실시간 공유 중`
                      : 'NEIS 학사일정 및 당일 외부 출입 관리'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setAdminScheduleMode('sheet')}
                      className={`px-2 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap transition-colors ${
                        adminScheduleMode === 'sheet'
                          ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      시트 일정
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminScheduleMode('shared')}
                      className={`px-2 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap transition-colors ${
                        adminScheduleMode === 'shared'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      공유 일정 ({events.length})
                    </button>
                  </div>
                  {adminScheduleMode === 'shared' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowAdminEvtForm((v) => !v)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" />
                        일정 추가
                      </button>
                      <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                        {(['전체', '학사·회의', '외부방문', '특별실'] as const).map((tab) => (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setScheduleFilter(tab)}
                            className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors ${
                              scheduleFilter === tab
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            {tab}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {adminScheduleMode === 'sheet' ? (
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
                  {showAdminEvtForm && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!adminEvtTitle.trim()) return;
                        onAddEvent({
                          title: adminEvtTitle.trim(),
                          date: adminEvtDate,
                          category: adminEvtCat,
                        });
                        setAdminEvtTitle('');
                        setShowAdminEvtForm(false);
                      }}
                      className="mt-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                    >
                      <input
                        value={adminEvtTitle}
                        onChange={(e) => setAdminEvtTitle(e.target.value)}
                        placeholder="공유할 학교 학사일정 제목 입력"
                        className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="date"
                          value={adminEvtDate}
                          onChange={(e) => setAdminEvtDate(e.target.value)}
                          className="px-2 py-1 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                        <select
                          value={adminEvtCat}
                          onChange={(e) => setAdminEvtCat(e.target.value as CalendarEvent['category'])}
                          className="px-2 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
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
                          className="ml-auto px-3 py-1 text-xs font-medium rounded-md bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap"
                        >
                          등록
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80 mt-2">
                    {filteredEvents.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-400">
                        등록된 공유 일정이 없습니다. 상단 &apos;시트 일정&apos;에서 일괄 반영하거나 일정을 추가해 주세요.
                      </p>
                    ) : (
                      filteredEvents.map((evt) => {
                        const d = getDDayText(evt.date);
                        return (
                          <div
                            key={evt.id}
                            className={`py-2.5 flex items-center justify-between gap-3 ${
                              d.isPast ? 'opacity-45' : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <p
                                className={`text-sm font-medium text-slate-900 dark:text-slate-100 truncate ${
                                  d.isPast ? 'line-through' : ''
                                }`}
                              >
                                {evt.title}
                              </p>
                              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                <span className="font-mono tabular-nums">{evt.date}</span>
                                {evt.time && (
                                  <>
                                    <span>·</span>
                                    <span className="font-mono tabular-nums">{evt.time}</span>
                                  </>
                                )}
                                <span>·</span>
                                <span>{evt.category}</span>
                                {evt.location && (
                                  <>
                                    <span>·</span>
                                    <span className="truncate">{evt.location}</span>
                                  </>
                                )}
                                {evt.createdByName && (
                                  <>
                                    <span>·</span>
                                    <span className="truncate text-teal-700/80 dark:text-teal-400/80">
                                      {evt.createdByName}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`font-mono tabular-nums text-xs font-semibold ${
                                  d.isToday
                                    ? 'text-teal-700 dark:text-teal-300'
                                    : d.isPast
                                    ? 'text-slate-400'
                                    : 'text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {d.label}
                              </span>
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

              {/* 외부 방문객 출입 확인 스트립 */}
              <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    당일 외부 방문객 · 강사 출입 체크
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowVisitorForm((v) => !v)}
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Plus className="w-3 h-3" />
                    추가
                  </button>
                </div>

                {showVisitorForm && (
                  <form
                    onSubmit={handleSubmitVisitor}
                    className="mb-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
                  >
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        value={visName}
                        onChange={(e) => setVisName(e.target.value)}
                        placeholder="방문자명"
                        className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <input
                        value={visOrg}
                        onChange={(e) => setVisOrg(e.target.value)}
                        placeholder="소속 기관"
                        className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        value={visTime}
                        onChange={(e) => setVisTime(e.target.value)}
                        placeholder="시간 (예: 10:30)"
                        className="w-24 px-2 py-1 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <input
                        value={visLoc}
                        onChange={(e) => setVisLoc(e.target.value)}
                        placeholder="방문 장소"
                        className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1 text-xs font-medium rounded bg-teal-700 text-white hover:bg-teal-800"
                      >
                        등록
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-1.5">
                  {visitors.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-400">
                      등록된 외부 방문객이 없습니다.
                    </p>
                  ) : (
                    visitors.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">{v.name}</span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-slate-600 dark:text-slate-300">{v.organization}</span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {v.time} ({v.location})
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleVisitorCheckIn(v.id)}
                            className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors ${
                              v.checkedIn
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-teal-600'
                            }`}
                          >
                            {v.checkedIn ? '입실 완료' : '입실 체크'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteVisitor(v.id)}
                            className="p-1 text-slate-300 hover:text-red-600"
                            title="삭제"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
        );

      case 'adminStaff':
        return (
            <section className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    교직원 복무 · 출결 및 보결 배정 현황
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {staffPanelMode === 'worksync'
                      ? 'WorkSync Pro (NEIS 복무·출장 파일 연동 · 달력 · 기관현황 · 연간통계 · 방학복무)'
                      : '일자별 출장·연가·병가 간편 등록 및 보결 교사 배정'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setStaffPanelMode('worksync')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        staffPanelMode === 'worksync'
                          ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      기관 복무관리 (NEIS)
                    </button>
                    <button
                      type="button"
                      onClick={() => setStaffPanelMode('substitute')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        staffPanelMode === 'substitute'
                          ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      보결 배정 ({staffLeaves.length})
                    </button>
                  </div>
                  {staffPanelMode === 'substitute' && (
                    <>
                      <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                        {(['전체', '오늘', '예정'] as const).map((tab) => (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setLeaveDateFilter(tab)}
                            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                              leaveDateFilter === tab
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            {tab}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowLeaveForm((v) => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        복무 등록
                      </button>
                    </>
                  )}
                </div>
              </div>

              {staffPanelMode === 'worksync' ? (
                <div className="mt-3">
                  <WorkSyncAttendancePanel
                    schoolName={schoolName}
                    now={now}
                    onSyncEventToSubstitute={handleSyncWorkSyncEventToSub}
                  />
                </div>
              ) : (
                <>
              {showLeaveForm && (
                <form
                  onSubmit={handleSubmitLeave}
                  className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                >
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      value={leaveName}
                      onChange={(e) => setLeaveName(e.target.value)}
                      placeholder="성명"
                      className="px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <input
                      value={leaveRole}
                      onChange={(e) => setLeaveRole(e.target.value)}
                      placeholder="담당 (예: 4-1 담임)"
                      className="px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <select
                      value={leaveType}
                      onChange={(e) => setLeaveType(e.target.value as StaffLeaveRecord['leaveType'])}
                      className="px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="출장">출장</option>
                      <option value="연가">연가</option>
                      <option value="병가">병가</option>
                      <option value="공가">공가</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        시작 날짜
                      </span>
                      <input
                        type="date"
                        value={leaveDate}
                        onChange={(e) => setLeaveDate(e.target.value)}
                        className="px-2 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        종료 날짜 (당일이면 비움)
                      </span>
                      <input
                        type="date"
                        min={leaveDate}
                        value={leaveEndDate}
                        onChange={(e) => setLeaveEndDate(e.target.value)}
                        className="px-2 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        시간
                      </span>
                      <input
                        value={leaveTime}
                        onChange={(e) => setLeaveTime(e.target.value)}
                        placeholder="예: 09:00–16:30"
                        className="px-2 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <input
                      value={leaveReason}
                      onChange={(e) => setLeaveReason(e.target.value)}
                      placeholder="사유 (예: 교육지원청 협의회 참석)"
                      className="px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex items-center gap-1.5">
                      <input
                        value={leavePeriods}
                        onChange={(e) => setLeavePeriods(e.target.value)}
                        placeholder="보결 필요 시수 (비우면 보결 없음)"
                        className="flex-1 min-w-0 px-2 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-medium rounded bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap"
                      >
                        등록
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 mt-2">
                {filteredStaffLeaves.length === 0 ? (
                  <p className="py-7 text-center text-xs text-slate-400">
                    {staffLeaves.length === 0
                      ? '등록된 교직원 복무 내역이 없습니다.'
                      : '선택한 날짜 조건에 해당하는 복무 내역이 없습니다.'}
                  </p>
                ) : (
                  filteredStaffLeaves.map((rec) => {
                    const isUnassigned = rec.needsSubstitute && !rec.substituteTeacher;
                    const draftSub = subDrafts[rec.id] ?? '';
                    const recStart = rec.date || todayIso;
                    const recEnd = rec.endDate && rec.endDate > recStart ? rec.endDate : '';
                    const isTodayLeave = recStart <= todayIso && (recEnd || recStart) >= todayIso;
                    const dateBadgeText = recEnd
                      ? `${formatShortKoreanDate(recStart)}~${formatShortKoreanDate(recEnd)}`
                      : formatShortKoreanDate(recStart);
                    return (
                      <div
                        key={rec.id}
                        className={`py-3 ${
                          isUnassigned
                            ? 'bg-red-50/50 dark:bg-red-950/25 -mx-2 px-2 rounded-lg my-1'
                            : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center flex-wrap gap-1.5 text-sm">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {rec.staffName}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {rec.roleTitle}
                              </span>
                              <span className="text-slate-400 text-xs">·</span>
                              <span
                                className={`text-xs font-semibold ${
                                  rec.leaveType === '병가'
                                    ? 'text-red-700 dark:text-red-400'
                                    : rec.leaveType === '출장'
                                    ? 'text-teal-700 dark:text-teal-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {rec.leaveType}
                              </span>
                              {dateBadgeText && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums font-semibold ${
                                    isTodayLeave
                                      ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {dateBadgeText}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                {rec.timeRange}
                              </span>
                              <span className="mx-1.5 text-slate-400">·</span>
                              <span>{rec.reason}</span>
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                              대체 대상:{' '}
                              <span className="text-slate-800 dark:text-slate-200 font-medium">
                                {rec.substitutePeriods}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {isUnassigned ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  if (!draftSub.trim()) return;
                                  onAssignSubstitute(rec.id, draftSub.trim());
                                  setSubDrafts((prev) => ({ ...prev, [rec.id]: '' }));
                                }}
                                className="flex items-center gap-1"
                              >
                                <input
                                  value={draftSub}
                                  onChange={(e) =>
                                    setSubDrafts((prev) => ({ ...prev, [rec.id]: e.target.value }))
                                  }
                                  placeholder="보결 교사명"
                                  className="w-24 px-2 py-1 text-xs rounded border border-red-300 dark:border-red-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                />
                                <button
                                  type="submit"
                                  className="px-2 py-1 text-xs font-medium rounded bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap"
                                >
                                  배정
                                </button>
                              </form>
                            ) : rec.substituteTeacher ? (
                              <div className="text-right">
                                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                                  배정 완료
                                </div>
                                <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                                  {rec.substituteTeacher}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">보결 없음</span>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteStaffLeave(rec.id)}
                              className="p-1 text-slate-300 hover:text-red-600"
                              title="삭제"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
                </>
              )}
            </section>
        );

      case 'adminDocs':
        return (
            <section className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    공문 및 행정 마감 트래커
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    부서별 취합 진행률 및 결재 상태 원클릭 전환
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDocForm((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  공문 추가
                </button>
              </div>

              {deptProgress.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-b border-slate-100 dark:border-slate-800/80">
                  {deptProgress.map((item) => (
                    <div key={item.dept}>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-slate-600 dark:text-slate-300 truncate">{item.dept}</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {item.pct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-teal-700 dark:bg-teal-500 rounded-full transition-all duration-300"
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {showDocForm && (
                <form
                  onSubmit={handleAddDoc}
                  className="mt-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
                >
                  <input
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="공문 제목 또는 보고서명"
                    className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={docDept}
                      onChange={(e) => setDocDept(e.target.value)}
                      className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      <option value="교무기획부">교무기획부</option>
                      <option value="연구부">연구부</option>
                      <option value="방과후부">방과후부</option>
                      <option value="행정실">행정실</option>
                    </select>
                    <input
                      value={docAssignee}
                      onChange={(e) => setDocAssignee(e.target.value)}
                      placeholder="담당자명"
                      className="px-2 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="date"
                      value={docDue}
                      onChange={(e) => setDocDue(e.target.value)}
                      className="px-2 py-1.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowDocForm(false)}
                      className="px-2.5 py-1 text-xs text-slate-500"
                    >
                      취소
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1 text-xs font-medium rounded-md bg-teal-700 text-white hover:bg-teal-800"
                    >
                      등록
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 mt-2">
                {officialDocs.length === 0 ? (
                  <p className="py-7 text-center text-xs text-slate-400">
                    등록된 공문·보고 항목이 없습니다.
                  </p>
                ) : (
                  officialDocs.map((doc) => {
                    const d = getDDayText(doc.dueDate);
                    return (
                      <div
                        key={doc.id}
                        className={`py-2.5 flex items-center justify-between gap-2 ${
                          doc.status === '결재완료' ? 'opacity-55' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {doc.title}
                          </p>
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            <span>{doc.department}</span>
                            <span>·</span>
                            <span>{doc.assignee}</span>
                            <span>·</span>
                            <span
                              className={`font-mono tabular-nums ${
                                d.isToday && doc.status !== '결재완료'
                                  ? 'text-red-700 dark:text-red-400 font-semibold'
                                  : ''
                              }`}
                            >
                              {d.isToday ? `오늘 ${doc.dueTime || '16:00'}` : doc.dueDate}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onCycleDocStatus(doc.id)}
                            title="클릭하여 처리 상태 전환 (접수 → 검토중 → 결재완료)"
                            className={`px-2.5 py-1 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap ${docStatusStyle(
                              doc.status
                            )}`}
                          >
                            {doc.status}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTask(doc.id)}
                            className="p-1 text-slate-300 hover:text-red-600"
                            title="삭제"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
        );

      case 'adminOps':
        return (
            <section className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    특별실 승인 · 안전 점검 · 업무 포털
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    학교 운영 결재 및 행정 포털 바로가기
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEmergencyContacts((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5" />
                  학교 연락처
                </button>
              </div>

              {showEmergencyContacts && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {schoolName && schoolName !== '학교를 선택하세요' ? schoolName : '학교 미선택'}
                  </div>
                  <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {schoolPhone && schoolPhone !== '-'
                      ? `대표전화: ${schoolPhone}`
                      : '대시보드 설정에서 학교를 선택하면 NEIS 등록 학교 전화번호가 표시됩니다.'}
                  </div>
                </div>
              )}

              {/* 특별실 예약 승인 관리기 */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    특별실 예약 승인 요청
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowRoomForm((v) => !v)}
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Plus className="w-3 h-3" />
                    추가
                  </button>
                </div>

                {showRoomForm && (
                  <form
                    onSubmit={handleSubmitRoom}
                    className="mb-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
                  >
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        value={rmName}
                        onChange={(e) => setRmName(e.target.value)}
                        placeholder="특별실명 (예: 과학실)"
                        className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <input
                        value={rmSlot}
                        onChange={(e) => setRmSlot(e.target.value)}
                        placeholder="사용 일시 (예: 오늘 3교시)"
                        className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        value={rmReq}
                        onChange={(e) => setRmReq(e.target.value)}
                        placeholder="신청자"
                        className="w-24 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <input
                        value={rmPurpose}
                        onChange={(e) => setRmPurpose(e.target.value)}
                        placeholder="사용 목적"
                        className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1 text-xs font-medium rounded bg-teal-700 text-white hover:bg-teal-800"
                      >
                        등록
                      </button>
                    </div>
                  </form>
                )}

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {roomBookings.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-400">
                      등록된 특별실 예약 요청이 없습니다.
                    </p>
                  ) : (
                    roomBookings.map((b) => (
                      <div key={b.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {b.roomName} · {b.timeSlot}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {b.requester} · {b.purpose}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {b.status === '대기' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onUpdateBookingStatus(b.id, '승인')}
                                className="px-2 py-1 text-[11px] font-medium rounded-md bg-teal-700 text-white hover:bg-teal-800"
                              >
                                승인
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateBookingStatus(b.id, '반려')}
                                className="px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                반려
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onUpdateBookingStatus(b.id, '대기')}
                              className={`text-xs font-semibold ${
                                b.status === '승인'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-red-700 dark:text-red-400'
                              }`}
                              title="클릭하여 대기 상태로 되돌리기"
                            >
                              {b.status}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteRoomBooking(b.id)}
                            className="p-1 text-slate-300 hover:text-red-600"
                            title="삭제"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* 시설 안전 점검 알림 */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    시설 안전 점검 현황
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSafetyForm((v) => !v)}
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Plus className="w-3 h-3" />
                    추가
                  </button>
                </div>

                {showSafetyForm && (
                  <form
                    onSubmit={handleSubmitSafety}
                    className="mb-2 flex items-center gap-1.5"
                  >
                    <input
                      value={sfArea}
                      onChange={(e) => setSfArea(e.target.value)}
                      placeholder="점검 구역/항목"
                      className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <input
                      value={sfNote}
                      onChange={(e) => setSfNote(e.target.value)}
                      placeholder="메모"
                      className="w-28 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 text-xs font-medium rounded bg-teal-700 text-white hover:bg-teal-800 shrink-0"
                    >
                      등록
                    </button>
                  </form>
                )}

                <div className="space-y-1.5">
                  {safetyItems.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-400">
                      등록된 안전 점검 항목이 없습니다.
                    </p>
                  ) : (
                    safetyItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 text-xs py-1"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-slate-800 dark:text-slate-200">{item.area}</span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-slate-500 dark:text-slate-400">{item.note}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleSafetyItem(item.id)}
                            className={`text-xs font-semibold whitespace-nowrap ${
                              item.status === '양호'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {item.status}
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSafetyItem(item.id)}
                            className="p-1 text-slate-300 hover:text-red-600"
                            title="삭제"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* 행정 핵심 포털 빠른 실행 (편집·추가 지원) */}
              <QuickPortalsCard
                embedded
                portals={portals}
                onUpdatePortals={onUpdatePortals}
                onResetPortals={onResetPortals}
              />
            </section>
        );

      default:
        if (isStickyMemoWidgetId(String(widgetId))) {
          return <StickyMemoWidgetCard padId={String(widgetId)} />;
        }
        return null;
    }
  };

  return (
    <div className="space-y-5">
      <DashboardLayoutBoard<AdminWidgetId>
        columns={normalizedCols}
        defaultColumns={normalizedCols}
        lanes={lanes}
        visibleMap={visibleMap}
        labels={dynamicLabels}
        editMode={layoutEditMode}
        columnCount={effectiveBottomCount}
        onChangeColumnCount={onChangeColumnCount}
        onChangeColumns={onChangeLayoutColumns}
        onResetLayout={onResetLayout}
        onExitEditMode={onExitLayoutEditMode}
        renderWidget={(id, laneIdx) => renderWidget(id, laneIdx)}
      />

      {/* 기상·미세먼지 단계별 대응 매뉴얼 모달 */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                교육부 고농도 미세먼지 단계별 학교 대응 매뉴얼
              </h3>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 mt-2 text-xs">
              <div className="py-3">
                <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                  1단계 정상 (PM10 ≤ 80 · PM2.5 ≤ 35)
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-1">
                  정상 야외 체육 및 현장체험학습 실시. 호흡기 질환 민감군 학생 상시 관찰.
                </p>
              </div>
              <div className="py-3">
                <div className="font-semibold text-amber-700 dark:text-amber-400">
                  2단계 나쁨 · 예비주의보 (PM10 81~150 · PM2.5 36~75)
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-1">
                  실외 체육·바깥놀이 자제 및 다목적 강당·교실 실내 수업 전환 권고. 창문 폐쇄 및 교실 공기청정기 강풍 가동.
                </p>
              </div>
              <div className="py-3">
                <div className="font-semibold text-red-700 dark:text-red-400">
                  3단계 매우나쁨 · 경보 (PM10 ≥ 151 · PM2.5 ≥ 76)
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-1">
                  실외 수업 전면 금지, 등하교 시간 조정 또는 단축수업·휴업 검토. 학부모 긴급 안내 발송.
                </p>
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
