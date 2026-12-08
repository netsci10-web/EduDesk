import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudSun,
  Download,
  Edit3,
  Lock,
  LogIn,
  Maximize2,
  Minus,
  PanelLeft,
  PanelRight,
  Pin,
  PinOff,
  RefreshCw,
  SlidersHorizontal,
  Timer,
  Unlock,
  X,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminPasscodeModal } from './components/AdminPasscodeModal';
import { ElectronAuthScreen } from './components/ElectronAuthScreen';
import { ClassroomMiniToolsModal } from './components/ClassroomMiniToolsModal';
import { ClockCard } from './components/ClockCard';
import {
  redistributeLayoutColumns,
  type DashboardColumnCount,
} from './components/DashboardLayoutBoard';
import { HomeroomDashboard } from './components/HomeroomDashboard';
import { NeisConnectModal } from './components/NeisConnectModal';
import { TauriBlueprintModal } from './components/TauriBlueprintModal';
import { WidgetSettingsPanel } from './components/WidgetSettingsPanel';
import { useFirebaseAuth } from './contexts/FirebaseContext';
import { getAdminPasscodeStatus } from './services/adminAuth';
import {
  buildAssignmentMeta,
  buildSchoolId,
  createSchoolBoardPostInCloud,
  deleteSchoolBoardPostFromCloud,
  deleteSchoolCalendarEventFromCloud,
  deleteStudentFromCloud,
  deleteStudentNoteFromCloud,
  deleteTaskFromCloud,
  loadTeacherWorkspaceFromCloud,
  saveCalendarEventToCloud,
  saveSchoolCalendarEventsBatchToCloud,
  saveSchoolCalendarEventToCloud,
  saveStudentNoteToCloud,
  saveStudentToCloud,
  saveTaskToCloud,
  saveTeacherConfigToCloud,
  saveTimetableSlotToCloud,
  saveWeeklyTimetableToCloud,
  subscribeSchoolBoardPosts,
  subscribeSchoolCalendarEvents,
  subscribeSchoolMembers,
  syncSchoolMemberAssignmentToCloud,
  syncUserAssignmentProfileToCloud,
  togglePinSchoolBoardPostInCloud,
  updateSchoolBoardPostInCloud,
  uploadCurrentWorkspaceToCloud,
} from './services/firestoreSync';
import {
  buildSpecialistWeeklyTimetable,
  DEFAULT_ADMIN_LAYOUT,
  DEFAULT_CLOCK_PREFERENCES,
  DEFAULT_DAILY_SCHEDULE,
  DEFAULT_DAILY_SCHEDULE_NOTES,
  DEFAULT_DASHBOARD_VISIBILITY,
  DEFAULT_HOMEROOM_LAYOUT,
  DEFAULT_SETTINGS,
  EMPTY_MEAL,
  INITIAL_ADMIN_TASKS,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_PORTALS,
  INITIAL_ROOM_BOOKINGS,
  INITIAL_SAFETY_ITEMS,
  INITIAL_STAFF_LEAVES,
  INITIAL_STUDENTS,
  INITIAL_STUDENT_NOTES,
  INITIAL_VISITORS,
  INITIAL_WEEKLY_TIMETABLE,
  KOREAN_REGIONS,
} from './data/initialData';
import {
  evaluateAirGrade,
  fetchLiveWeatherAndAir,
  fetchNeisTodayMeal,
  fetchNeisWeekMeals,
} from './services/environmentApi';
import type {
  AdminTask,
  AdminWidgetId,
  AttendanceStatus,
  CalendarEvent,
  ClockPreferences,
  DailyScheduleItem,
  DocStatus,
  HomeroomWidgetId,
  MealInfo,
  MiniToolType,
  NeisConfig,
  PortalLink,
  SafetyCheckItem,
  SchoolBoardCategory,
  SchoolBoardPost,
  SchoolMemberAssignment,
  SpecialRoomBooking,
  StaffLeaveRecord,
  Student,
  StudentNote,
  TimetablePeriod,
  VisitorSchedule,
  WeatherAirInfo,
  WeekdayIndex,
  WeeklyMealDay,
  WeeklyTimetable,
  WidgetSettings,
} from './types/widget';

const WALLPAPER_URL = '/src/assets/images/classroom_desktop_bg_1796645734110.jpg';

function usePersistentState<T>(key: string, initialValue: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? (JSON.parse(saved) as T) : initialValue;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Storage quota or private mode
    }
  }, [key, state]);

  return [state, setState];
}

function formatKoreanDate(d: Date): string {
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${days[d.getDay()]})`;
}

function parseHHMMToSec(hhmm?: string): number | null {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 3600 + m * 60;
}

export default function App() {
  const isElectronAuthWindow =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('electronAuth') === '1';

  if (isElectronAuthWindow) {
    return <ElectronAuthScreen />;
  }

  return <DashboardShell />;
}

function DashboardShell() {
  const [settings, setSettings] = usePersistentState<WidgetSettings>('gyosiltalk_settings_v4', DEFAULT_SETTINGS);
  const [weeklyTimetable, setWeeklyTimetable] = usePersistentState<WeeklyTimetable>(
    'gyosiltalk_weekly_timetable_real_v1',
    INITIAL_WEEKLY_TIMETABLE
  );
  const [specialistWeeklyTimetable, setSpecialistWeeklyTimetable] =
    usePersistentState<WeeklyTimetable>(
      'gyosiltalk_specialist_weekly_real_v1',
      buildSpecialistWeeklyTimetable(DEFAULT_SETTINGS.specialistSubject)
    );
  const [dailySchedule, setDailySchedule] = usePersistentState<DailyScheduleItem[]>(
    'gyosiltalk_daily_schedule_v2',
    DEFAULT_DAILY_SCHEDULE
  );
  const [dailyScheduleNotes, setDailyScheduleNotes] = usePersistentState<string[]>(
    'gyosiltalk_daily_schedule_notes_v1',
    DEFAULT_DAILY_SCHEDULE_NOTES
  );
  const [students, setStudents] = usePersistentState<Student[]>('gyosiltalk_students_real_v1', INITIAL_STUDENTS);
  const [studentNotes, setStudentNotes] = usePersistentState<StudentNote[]>('gyosiltalk_notes_real_v1', INITIAL_STUDENT_NOTES);
  const [events, setEvents] = usePersistentState<CalendarEvent[]>('gyosiltalk_events_real_v1', INITIAL_CALENDAR_EVENTS);
  const [tasks, setTasks] = usePersistentState<AdminTask[]>('gyosiltalk_tasks_real_v1', INITIAL_ADMIN_TASKS);
  const [staffLeaves, setStaffLeaves] = usePersistentState<StaffLeaveRecord[]>('gyosiltalk_leaves_real_v1', INITIAL_STAFF_LEAVES);
  const [roomBookings, setRoomBookings] = usePersistentState<SpecialRoomBooking[]>('gyosiltalk_rooms_real_v1', INITIAL_ROOM_BOOKINGS);
  const [visitors, setVisitors] = usePersistentState<VisitorSchedule[]>('gyosiltalk_visitors_real_v1', INITIAL_VISITORS);
  const [safetyItems, setSafetyItems] = usePersistentState<SafetyCheckItem[]>('gyosiltalk_safety_real_v1', INITIAL_SAFETY_ITEMS);
  const [meal, setMeal] = usePersistentState<MealInfo>('gyosiltalk_meal_real_v1', EMPTY_MEAL);
  const [weeklyMeals, setWeeklyMeals] = usePersistentState<WeeklyMealDay[]>(
    'gyosiltalk_weekly_meals_v1',
    []
  );
  const [mealsRefreshing, setMealsRefreshing] = useState(false);
  const [neisConfig, setNeisConfig] = usePersistentState<NeisConfig>('gyosiltalk_neis_real_v1', {
    officeCode: 'S10',
    schoolCode: '',
    schoolName: '학교를 선택하세요',
  });

  const [portals, setPortals] = usePersistentState<PortalLink[]>(
    'gyosiltalk_portals_v1',
    INITIAL_PORTALS
  );
  const [clockPrefs, setClockPrefs] = usePersistentState<ClockPreferences>(
    'gyosiltalk_clock_prefs_v1',
    DEFAULT_CLOCK_PREFERENCES
  );
  const updateClockPrefs = useCallback(
    (patch: Partial<ClockPreferences>) => {
      setClockPrefs((prev) => ({ ...DEFAULT_CLOCK_PREFERENCES, ...prev, ...patch }));
    },
    [setClockPrefs]
  );
  const [homeroomLayout, setHomeroomLayout] = usePersistentState<HomeroomWidgetId[][]>(
    'gyosiltalk_homeroom_layout_v1',
    DEFAULT_HOMEROOM_LAYOUT
  );
  const [homeroomColCount, setHomeroomColCount] = usePersistentState<DashboardColumnCount>(
    'gyosiltalk_homeroom_cols_v1',
    3
  );
  const [adminLayout, setAdminLayout] = usePersistentState<AdminWidgetId[][]>(
    'gyosiltalk_admin_layout_v1',
    DEFAULT_ADMIN_LAYOUT
  );
  const [adminColCount, setAdminColCount] = usePersistentState<DashboardColumnCount>(
    'gyosiltalk_admin_cols_v1',
    3
  );
  const [layoutEditMode, setLayoutEditMode] = useState(false);
  const [clockOnlyMode, setClockOnlyMode] = useState(false);

  const toggleClockOnlyMode = useCallback(() => {
    setLayoutEditMode(false);
    setClockOnlyMode((prev) => {
      const next = !prev;
      setShortcutToast(
        next
          ? '시계만 보기 모드 · 시계를 다시 더블클릭하면 전체 위젯이 펼쳐집니다'
          : '전체 대시보드 펼침'
      );
      return next;
    });
  }, []);

  const handleChangeHomeroomColCount = useCallback(
    (nextCount: DashboardColumnCount) => {
      setHomeroomColCount(nextCount);
      setHomeroomLayout((prev) =>
        redistributeLayoutColumns(prev, DEFAULT_HOMEROOM_LAYOUT, nextCount, false)
      );
    },
    [setHomeroomColCount, setHomeroomLayout]
  );

  const handleChangeAdminColCount = useCallback(
    (nextCount: DashboardColumnCount) => {
      setAdminColCount(nextCount);
      setAdminLayout((prev) =>
        redistributeLayoutColumns(prev, DEFAULT_ADMIN_LAYOUT, nextCount, true)
      );
    },
    [setAdminColCount, setAdminLayout]
  );

  // Widget docking, smooth horizontal slide, edge proximity auto-reveal, tray & modals
  const [widgetExpanded, setWidgetExpanded] = useState(true);
  const [electronSlideState, setElectronSlideState] = useState<'shown' | 'offscreen'>('shown');
  const slideTimerRef = useRef<number | null>(null);
  const [revealedEdge, setRevealedEdge] = useState<'left' | 'right' | null>(null);
  const [showWindowControls, setShowWindowControls] = useState(false);
  const [showTrayMenu, setShowTrayMenu] = useState(false);
  const [showBlueprintModal, setShowBlueprintModal] = useState(false);
  const [showNeisModal, setShowNeisModal] = useState(false);
  const [activeTool, setActiveTool] = useState<MiniToolType>(null);
  const [wallpaperFailed, setWallpaperFailed] = useState(false);
  const [adminSessionUnlocked, setAdminSessionUnlocked] = useState(false);
  const [adminPasscodeInitialized, setAdminPasscodeInitialized] = useState(
    () => getAdminPasscodeStatus().initialized
  );
  const [adminModalMode, setAdminModalMode] = useState<'unlock' | 'change' | null>(null);

  // Firebase Auth & Cloud Sync state
  const {
    user: cloudUser,
    authReady,
    profileReady,
    authLoading: cloudAuthLoading,
    authError: cloudAuthError,
    signInWithGoogle,
    signOutUser,
  } = useFirebaseAuth();
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudSyncMessage, setCloudSyncMessage] = useState<string | null>(null);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [cloudReadySchoolId, setCloudReadySchoolId] = useState<string | null>(null);
  const [schoolMembers, setSchoolMembers] = useState<SchoolMemberAssignment[]>([]);
  const [schoolBoardPosts, setSchoolBoardPosts] = useState<SchoolBoardPost[]>([]);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const hydratedUidRef = useRef<string | null>(null);
  const lastSavedConfigSigRef = useRef<string>('');

  const currentSchoolId = useMemo(
    () => buildSchoolId(neisConfig.officeCode, neisConfig.schoolCode),
    [neisConfig.officeCode, neisConfig.schoolCode]
  );

  const calendarShareStatus: 'live' | 'login-needed' | 'school-needed' = useMemo(() => {
    if (!currentSchoolId) return 'school-needed';
    if (!cloudUser || !profileReady) return 'login-needed';
    return cloudReadySchoolId === currentSchoolId ? 'live' : 'login-needed';
  }, [currentSchoolId, cloudUser, profileReady, cloudReadySchoolId]);

  // Live clock & weather
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState<WeatherAirInfo | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [shortcutToast, setShortcutToast] = useState<string | null>(null);

  const controlsRef = useRef<HTMLDivElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);

  // 1. Live 1-second real system clock
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // 2. Sync Light / Dark / System Theme onto <html class="dark">
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark =
        settings.themeMode === 'dark' || (settings.themeMode === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', isDark);
    };
    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [settings.themeMode]);

  // 2b. Native Electron desktop shell: transparent frame, real monitor-edge docking & opacity
  const isElectron = typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron);
  const activeColumnCount = settings.role === 'homeroom' ? homeroomColCount : adminColCount;
  const tabDisplayMode = settings.tabDisplayMode ?? 'hover';

  useEffect(() => {
    if (!isElectron) return;
    document.documentElement.classList.add('electron-shell');
    return () => document.documentElement.classList.remove('electron-shell');
  }, [isElectron]);

  useEffect(() => {
    if (!isElectron) return;
    const mode = !widgetExpanded ? 'tab' : clockOnlyMode ? 'clock' : 'expanded';
    void window.electronAPI?.setDockState?.({
      mode,
      side: settings.dockSide,
      tabDisplayMode,
      columnCount: activeColumnCount,
      alwaysOnTop: settings.alwaysOnTop,
      opacity: settings.opacity,
    });
  }, [
    isElectron,
    widgetExpanded,
    clockOnlyMode,
    settings.dockSide,
    tabDisplayMode,
    activeColumnCount,
    settings.alwaysOnTop,
    settings.opacity,
  ]);

  useEffect(() => {
    if (!isElectron) return;
    void window.electronAPI?.setOpacity?.(settings.opacity);
  }, [isElectron, settings.opacity]);

  const expandFromTab = useCallback(async () => {
    if (slideTimerRef.current) {
      window.clearTimeout(slideTimerRef.current);
      slideTimerRef.current = null;
    }
    if (!isElectron) {
      setWidgetExpanded(true);
      return;
    }
    setElectronSlideState('offscreen');
    setWidgetExpanded(true);
    try {
      await window.electronAPI?.setDockState?.({
        mode: clockOnlyMode ? 'clock' : 'expanded',
        side: settings.dockSide,
        tabDisplayMode,
        columnCount: activeColumnCount,
        alwaysOnTop: settings.alwaysOnTop,
        opacity: settings.opacity,
      });
    } catch {
      // Ignore transient IPC timing error
    }
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setElectronSlideState('shown');
      });
    });
  }, [
    isElectron,
    clockOnlyMode,
    settings.dockSide,
    tabDisplayMode,
    activeColumnCount,
    settings.alwaysOnTop,
    settings.opacity,
  ]);

  const collapseToTab = useCallback(() => {
    if (slideTimerRef.current) {
      window.clearTimeout(slideTimerRef.current);
      slideTimerRef.current = null;
    }
    if (!isElectron) {
      setWidgetExpanded(false);
      return;
    }
    setElectronSlideState('offscreen');
    slideTimerRef.current = window.setTimeout(() => {
      slideTimerRef.current = null;
      setWidgetExpanded(false);
      setElectronSlideState('shown');
    }, 220);
  }, [isElectron]);

  useEffect(() => {
    return () => {
      if (slideTimerRef.current) {
        window.clearTimeout(slideTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isElectron || !window.electronAPI?.onToggleDock) return;
    const unsubToggle = window.electronAPI.onToggleDock(() => {
      if (widgetExpanded) {
        collapseToTab();
      } else {
        void expandFromTab();
      }
    });
    const unsubPin = window.electronAPI.onAlwaysOnTopChanged?.((enabled) => {
      setSettings((prev) => ({ ...prev, alwaysOnTop: enabled }));
    });
    return () => {
      unsubToggle();
      unsubPin?.();
    };
  }, [isElectron, widgetExpanded, collapseToTab, expandFromTab, setSettings]);

  // 3. Global Shortcut simulation (Alt + Space or Ctrl + Shift + T)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isAltSpace = e.altKey && e.code === 'Space';
      const isCtrlShiftT = e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 't';
      if (
        (settings.shortcut === 'Alt + Space' && isAltSpace) ||
        (settings.shortcut === 'Ctrl + Shift + T' && isCtrlShiftT)
      ) {
        e.preventDefault();
        if (widgetExpanded) {
          setShortcutToast(
            `전역 단축키(${settings.shortcut}) · ${settings.dockSide === 'left' ? '왼쪽' : '오른쪽'} 사이드바 접기`
          );
          collapseToTab();
        } else {
          setShortcutToast(`전역 단축키(${settings.shortcut}) · 위젯 펼침`);
          void expandFromTab();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [settings.shortcut, settings.dockSide, widgetExpanded, collapseToTab, expandFromTab]);

  useEffect(() => {
    if (!shortcutToast) return;
    const t = window.setTimeout(() => setShortcutToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [shortcutToast]);

  useEffect(() => {
    if (cloudAuthError) {
      setShortcutToast(cloudAuthError);
    }
  }, [cloudAuthError]);

  // 3b. Auto-reveal docking tab only when mouse approaches left or right screen edge
  useEffect(() => {
    if (widgetExpanded) {
      setRevealedEdge(null);
      return;
    }

    const TRIGGER_PX = 28;
    const HIDE_PX = 96;

    const handleMouseMove = (e: MouseEvent) => {
      const fromLeft = e.clientX;
      const fromRight = window.innerWidth - e.clientX;

      setRevealedEdge((current) => {
        if (fromLeft <= TRIGGER_PX) return 'left';
        if (fromRight <= TRIGGER_PX) return 'right';
        if (current === 'left' && fromLeft > HIDE_PX) return null;
        if (current === 'right' && fromRight > HIDE_PX) return null;
        return current;
      });
    };

    const handleMouseLeave = () => {
      setRevealedEdge(null);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [widgetExpanded]);

  // 4. Close popovers on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (controlsRef.current && !controlsRef.current.contains(e.target as Node)) {
        setShowWindowControls(false);
      }
      if (trayRef.current && !trayRef.current.contains(e.target as Node)) {
        setShowTrayMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 5. Fetch live weather & PM10/PM2.5 from Open-Meteo
  const refreshWeather = useCallback(() => {
    setWeatherLoading(true);
    fetchLiveWeatherAndAir(settings.regionId)
      .then((info) => setWeather(info))
      .finally(() => setWeatherLoading(false));
  }, [settings.regionId]);

  useEffect(() => {
    let active = true;
    setWeatherLoading(true);
    fetchLiveWeatherAndAir(settings.regionId)
      .then((info) => {
        if (active) setWeather(info);
      })
      .finally(() => {
        if (active) setWeatherLoading(false);
      });
    return () => {
      active = false;
    };
  }, [settings.regionId]);

  // 5b. Load today + weekly NEIS meals whenever a valid school code is configured
  const refreshMeals = useCallback(async () => {
    if (!neisConfig.officeCode.trim() || !neisConfig.schoolCode.trim()) return;
    setMealsRefreshing(true);
    try {
      const [todayRes, weekRes] = await Promise.all([
        fetchNeisTodayMeal(neisConfig),
        fetchNeisWeekMeals(neisConfig),
      ]);
      if (todayRes) setMeal(todayRes);
      if (weekRes.length > 0) setWeeklyMeals(weekRes);
    } catch {
      // Keep existing cached meals on transient network failure
    } finally {
      setMealsRefreshing(false);
    }
  }, [neisConfig, setMeal, setWeeklyMeals]);

  useEffect(() => {
    if (!neisConfig.officeCode.trim() || !neisConfig.schoolCode.trim()) return;
    void refreshMeals();
  }, [neisConfig.officeCode, neisConfig.schoolCode, refreshMeals]);

  const airEval = useMemo(() => {
    if (!weather) return null;
    return evaluateAirGrade(weather.pm10, weather.pm25);
  }, [weather]);

  const todayWeekday: WeekdayIndex = useMemo(() => {
    const raw = now.getDay();
    return (raw >= 1 && raw <= 5 ? raw - 1 : 0) as WeekdayIndex;
  }, [now]);

  const activeWeeklyTimetable =
    settings.teacherType === 'specialist' ? specialistWeeklyTimetable : weeklyTimetable;

  // Real-time daily schedule status from actual clock & dailySchedule
  const liveScheduleStatus = useMemo(() => {
    const day = now.getDay();
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    if (day === 0 || day === 6) {
      return { label: '주말 · 휴업일', remainingSec: null as number | null, periodNumber: null as number | null };
    }
    const slots = dailySchedule.filter((it) => it.kind === 'slot');
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const s = parseHHMMToSec(slot.startTime);
      const e = parseHHMMToSec(slot.endTime);
      if (s === null || e === null) continue;
      if (nowSec >= s && nowSec < e) {
        const subject = slot.periodNumber
          ? activeWeeklyTimetable[todayWeekday]?.find((p) => p.period === slot.periodNumber)?.subject?.trim()
          : '';
        return {
          label: subject ? `${slot.label} ${subject}` : slot.label,
          remainingSec: e - nowSec,
          periodNumber: slot.periodNumber ?? null,
        };
      }
      if (i + 1 < slots.length) {
        const nextS = parseHHMMToSec(slots[i + 1].startTime);
        if (nextS !== null && nowSec >= e && nowSec < nextS) {
          return {
            label: `쉬는시간 (다음: ${slots[i + 1].label})`,
            remainingSec: nextS - nowSec,
            periodNumber: slots[i + 1].periodNumber ?? null,
          };
        }
      }
    }
    return { label: '일과 외 시간', remainingSec: null as number | null, periodNumber: null as number | null };
  }, [now, dailySchedule, activeWeeklyTimetable, todayWeekday]);

  const currentPeriodObj = useMemo(() => {
    const todayList = activeWeeklyTimetable[todayWeekday] ?? activeWeeklyTimetable[0];
    const targetPeriod = liveScheduleStatus.periodNumber ?? settings.simulatedPeriod;
    return todayList.find((p) => p.period === targetPeriod) ?? todayList[0];
  }, [activeWeeklyTimetable, todayWeekday, liveScheduleStatus.periodNumber, settings.simulatedPeriod]);

  const visibleWidgets = useMemo(
    () => ({ ...DEFAULT_DASHBOARD_VISIBILITY, ...settings.visibleWidgets }),
    [settings.visibleWidgets]
  );

  // Apply privacyBlurDefault and ensure new settings keys exist for persisted localStorage
  useEffect(() => {
    setSettings((prev) => ({
      ...DEFAULT_SETTINGS,
      ...prev,
      privacyBlur: prev.privacyBlurDefault ?? true,
      neisSynced: prev.neisSynced ?? false,
      visibleWidgets: { ...DEFAULT_DASHBOARD_VISIBILITY, ...prev.visibleWidgets },
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const configSignature = useMemo(
    () =>
      JSON.stringify({
        role: settings.role,
        teacherType: settings.teacherType,
        schoolYear: settings.schoolYear,
        semester: settings.semester,
        gyeongnamRegion: settings.gyeongnamRegion,
        grade: settings.grade,
        classNm: settings.classNm,
        specialistSubject: settings.specialistSubject,
        specialistGrades: settings.specialistGrades,
        dockSide: settings.dockSide,
        alwaysOnTop: settings.alwaysOnTop,
        opacity: settings.opacity,
        vibrancyBlur: settings.vibrancyBlur,
        themeMode: settings.themeMode,
        shortcut: settings.shortcut,
        privacyBlurDefault: settings.privacyBlurDefault,
        regionId: settings.regionId,
        neisSynced: settings.neisSynced,
        neisSyncedAt: settings.neisSyncedAt ?? '',
        visibleWidgets,
        neisConfig,
      }),
    [settings, visibleWidgets, neisConfig]
  );

  const syncAssignmentLinkToCloud = useCallback(
    async (
      uid: string,
      displayName: string | null,
      targetSettings: WidgetSettings,
      targetNeis: NeisConfig
    ) => {
      await syncUserAssignmentProfileToCloud(uid, targetSettings, targetNeis);
      const targetSchoolId = buildSchoolId(targetNeis.officeCode, targetNeis.schoolCode);
      if (targetSchoolId) {
        await syncSchoolMemberAssignmentToCloud(
          targetSchoolId,
          uid,
          displayName || '교사',
          targetSettings,
          targetNeis
        );
      }
      setLastCloudSyncAt(
        new Date().toLocaleTimeString('ko-KR', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      );
    },
    []
  );

  // Hydrate workspace from Firestore once after Google login + master profile readiness
  useEffect(() => {
    const uid = cloudUser?.uid;
    if (!authReady || !profileReady || !uid) {
      if (!uid) {
        hydratedUidRef.current = null;
        lastSavedConfigSigRef.current = '';
        setCloudReadySchoolId(null);
        setSchoolMembers([]);
        setSchoolBoardPosts([]);
        setLastCloudSyncAt(null);
      }
      return;
    }
    if (hydratedUidRef.current === uid) return;

    let active = true;
    setCloudSyncing(true);
    setCloudSyncError(null);
    loadTeacherWorkspaceFromCloud(uid)
      .then((cloud) => {
        if (!active) return;
        hydratedUidRef.current = uid;
        if (cloud.hasConfig) {
          const mergedSettings: WidgetSettings = cloud.settingsPatch
            ? {
                ...settings,
                ...cloud.settingsPatch,
                visibleWidgets: {
                  ...DEFAULT_DASHBOARD_VISIBILITY,
                  ...cloud.settingsPatch.visibleWidgets,
                },
              }
            : settings;
          const mergedNeis: NeisConfig = cloud.neisConfig ?? neisConfig;

          if (cloud.settingsPatch) {
            setSettings(mergedSettings);
          }
          if (cloud.neisConfig) setNeisConfig(cloud.neisConfig);
          const hydratedSchoolId = buildSchoolId(mergedNeis.officeCode, mergedNeis.schoolCode);
          setCloudReadySchoolId(hydratedSchoolId);
          if (cloud.weeklyTimetable) setWeeklyTimetable(cloud.weeklyTimetable);
          if (cloud.specialistWeeklyTimetable) {
            setSpecialistWeeklyTimetable(cloud.specialistWeeklyTimetable);
          }
          if (cloud.studentNotes) setStudentNotes(cloud.studentNotes);
          if (cloud.students) setStudents(cloud.students);
          if (cloud.events && !hydratedSchoolId) setEvents(cloud.events);
          if (cloud.tasks) setTasks(cloud.tasks);
          setCloudSyncMessage('클라우드에서 내 교실 데이터를 불러왔습니다.');
          void syncAssignmentLinkToCloud(
            uid,
            cloudUser.displayName,
            mergedSettings,
            mergedNeis
          ).catch(() => {});
        } else {
          // First-time sign-in: keep local workspace ready and save initial config + assignment link
          void saveTeacherConfigToCloud(uid, settings, neisConfig)
            .then(async () => {
              if (!active) return;
              lastSavedConfigSigRef.current = configSignature;
              setCloudReadySchoolId(buildSchoolId(neisConfig.officeCode, neisConfig.schoolCode));
              await syncAssignmentLinkToCloud(uid, cloudUser.displayName, settings, neisConfig);
              if (active) {
                setCloudSyncMessage('Firebase 계정이 담당 반·전담 정보와 연동되었습니다.');
              }
            })
            .catch((err) => {
              if (active) {
                setCloudSyncError(err instanceof Error ? err.message : '초기 설정 저장 실패');
              }
            });
        }
      })
      .catch((err) => {
        if (active) {
          setCloudSyncError(err instanceof Error ? err.message : '클라우드 불러오기 실패');
        }
      })
      .finally(() => {
        if (active) setCloudSyncing(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, profileReady, cloudUser?.uid]);

  // Debounced config persistence (>= 1.2s, or immediate when connected school changes)
  useEffect(() => {
    const uid = cloudUser?.uid;
    if (!authReady || !profileReady || !uid || hydratedUidRef.current !== uid) return;
    const schoolChanged = currentSchoolId !== cloudReadySchoolId;
    if (!schoolChanged && lastSavedConfigSigRef.current === configSignature) return;

    const delayMs = schoolChanged ? 150 : 1200;
    const timer = window.setTimeout(() => {
      saveTeacherConfigToCloud(uid, settings, neisConfig)
        .then(async () => {
          lastSavedConfigSigRef.current = configSignature;
          setCloudReadySchoolId(currentSchoolId);
          await syncAssignmentLinkToCloud(uid, cloudUser.displayName, settings, neisConfig);
        })
        .catch((err) => {
          setCloudSyncError(err instanceof Error ? err.message : '설정 저장 실패');
        });
    }, delayMs);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, profileReady, cloudUser?.uid, configSignature, currentSchoolId, cloudReadySchoolId]);

  // Real-time school-wide shared academic calendar, staff directory & bulletin board subscriptions
  useEffect(() => {
    if (!authReady || !profileReady || !cloudUser?.uid) return;
    if (!currentSchoolId || cloudReadySchoolId !== currentSchoolId) {
      setSchoolMembers([]);
      setSchoolBoardPosts([]);
      return;
    }

    const unsubCalendar = subscribeSchoolCalendarEvents(currentSchoolId, (sharedEvents) => {
      setEvents(sharedEvents);
    });
    const unsubMembers = subscribeSchoolMembers(currentSchoolId, (members) => {
      setSchoolMembers(members);
    });
    const unsubBoard = subscribeSchoolBoardPosts(currentSchoolId, (posts) => {
      setSchoolBoardPosts(posts);
    });
    return () => {
      unsubCalendar();
      unsubMembers();
      unsubBoard();
    };
  }, [authReady, profileReady, cloudUser?.uid, currentSchoolId, cloudReadySchoolId, setEvents]);

  const handleBackupToCloud = async () => {
    if (!cloudUser || !profileReady) return;
    setCloudSyncing(true);
    setCloudSyncError(null);
    setCloudSyncMessage(null);
    try {
      await uploadCurrentWorkspaceToCloud(cloudUser.uid, {
        settings,
        neisConfig,
        weeklyTimetable,
        specialistWeeklyTimetable,
        students,
        studentNotes,
        events,
        tasks,
      });
      lastSavedConfigSigRef.current = configSignature;
      setCloudReadySchoolId(currentSchoolId);
      await syncAssignmentLinkToCloud(cloudUser.uid, cloudUser.displayName, settings, neisConfig);
      if (currentSchoolId && events.length > 0) {
        await saveSchoolCalendarEventsBatchToCloud(
          currentSchoolId,
          cloudUser.uid,
          cloudUser.displayName || '교직원',
          events
        );
      }
      setCloudSyncMessage('로그인 정보·담당 학반/전담 및 대시보드 데이터를 클라우드에 백업했습니다.');
    } catch (err) {
      setCloudSyncError(err instanceof Error ? err.message : '클라우드 백업에 실패했습니다.');
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleRestoreFromCloud = async () => {
    if (!cloudUser || !profileReady) return;
    setCloudSyncing(true);
    setCloudSyncError(null);
    setCloudSyncMessage(null);
    try {
      const cloud = await loadTeacherWorkspaceFromCloud(cloudUser.uid);
      if (!cloud.hasConfig) {
        setCloudSyncMessage('클라우드에 저장된 백업이 아직 없습니다. 먼저 백업해 주세요.');
        return;
      }
      if (cloud.settingsPatch) {
        setSettings((prev) => ({
          ...prev,
          ...cloud.settingsPatch,
          visibleWidgets: {
            ...DEFAULT_DASHBOARD_VISIBILITY,
            ...cloud.settingsPatch?.visibleWidgets,
          },
        }));
      }
      if (cloud.neisConfig) setNeisConfig(cloud.neisConfig);
      if (cloud.weeklyTimetable) setWeeklyTimetable(cloud.weeklyTimetable);
      if (cloud.specialistWeeklyTimetable) {
        setSpecialistWeeklyTimetable(cloud.specialistWeeklyTimetable);
      }
      if (cloud.studentNotes) setStudentNotes(cloud.studentNotes);
      if (cloud.students) setStudents(cloud.students);
      if (cloud.events) setEvents(cloud.events);
      if (cloud.tasks) setTasks(cloud.tasks);
      setCloudSyncMessage('클라우드에서 최신 데이터를 불러왔습니다.');
    } catch (err) {
      setCloudSyncError(err instanceof Error ? err.message : '클라우드 불러오기에 실패했습니다.');
    } finally {
      setCloudSyncing(false);
    }
  };

  // Handlers
  const updateSettings = useCallback(
    (patch: Partial<WidgetSettings>) =>
      setSettings((prev) => ({ ...prev, ...patch })),
    [setSettings]
  );

  const requestSwitchToAdmin = useCallback(() => {
    const status = getAdminPasscodeStatus();
    setAdminPasscodeInitialized(status.initialized);
    if (adminSessionUnlocked && status.initialized) {
      updateSettings({ role: 'admin' });
      return;
    }
    setAdminModalMode('unlock');
  }, [adminSessionUnlocked, updateSettings]);

  const switchToHomeroom = useCallback(() => {
    setAdminSessionUnlocked(false);
    updateSettings({ role: 'homeroom' });
  }, [updateSettings]);

  const handleSpecialistSubjectChange = (subject: string) => {
    updateSettings({ specialistSubject: subject });
    if (subject.trim()) {
      const built = buildSpecialistWeeklyTimetable(subject.trim());
      setSpecialistWeeklyTimetable(built);
      if (cloudUser && profileReady) {
        void saveWeeklyTimetableToCloud(cloudUser.uid, 'specialist', built).catch(() => {});
      }
    }
  };

  const handleUpdateWeeklyCell = (
    dayIdx: WeekdayIndex,
    periodNum: number,
    patch: Partial<TimetablePeriod>
  ) => {
    const mode = settings.teacherType === 'specialist' ? 'specialist' : 'homeroom';
    const currentGrid = mode === 'specialist' ? specialistWeeklyTimetable : weeklyTimetable;
    const prevSlot = currentGrid[dayIdx]?.find((p) => p.period === periodNum);
    const updatedSlot: TimetablePeriod | null = prevSlot ? { ...prevSlot, ...patch } : null;

    const updater = (prev: WeeklyTimetable): WeeklyTimetable => ({
      ...prev,
      [dayIdx]: prev[dayIdx].map((p) => (p.period === periodNum ? { ...p, ...patch } : p)),
    });
    if (mode === 'specialist') {
      setSpecialistWeeklyTimetable(updater);
    } else {
      setWeeklyTimetable(updater);
    }

    if (cloudUser && profileReady && updatedSlot) {
      void saveTimetableSlotToCloud(cloudUser.uid, mode, dayIdx, updatedSlot).catch(() => {});
    }
  };

  const handleCycleAttendance = (studentNumber: number) => {
    const order: AttendanceStatus[] = ['출석', '결석', '지각', '조퇴'];
    let updatedStudent: Student | null = null;
    setStudents((prev) =>
      prev.map((s) => {
        if (s.number !== studentNumber) return s;
        const next = order[(order.indexOf(s.attendance) + 1) % order.length];
        updatedStudent = { ...s, attendance: next };
        return updatedStudent;
      })
    );
    if (cloudUser && profileReady && updatedStudent) {
      void saveStudentToCloud(cloudUser.uid, updatedStudent).catch(() => {});
    }
  };

  const handleAddStudents = (entries: Array<{ name: string; allergies: number[] }>) => {
    const createdList: Student[] = [];
    setStudents((prev) => {
      let nextNum = prev.reduce((max, s) => Math.max(max, s.number), 0) + 1;
      const added = entries.map((entry) => {
        const item: Student = {
          number: nextNum++,
          name: entry.name,
          attendance: '출석',
          allergies: entry.allergies,
        };
        createdList.push(item);
        return item;
      });
      return [...prev, ...added];
    });
    if (cloudUser && profileReady) {
      createdList.forEach((st) => {
        void saveStudentToCloud(cloudUser.uid, st).catch(() => {});
      });
    }
  };

  const handleDeleteStudent = (studentNumber: number) => {
    setStudents((prev) => prev.filter((s) => s.number !== studentNumber));
    if (cloudUser && profileReady) {
      void deleteStudentFromCloud(cloudUser.uid, studentNumber).catch(() => {});
    }
  };

  const handleAddStudentNote = (note: Omit<StudentNote, 'id' | 'resolved'>) => {
    const created: StudentNote = { ...note, id: `note-${Date.now()}`, resolved: false };
    setStudentNotes((prev) => [created, ...prev]);
    if (cloudUser && profileReady) {
      void saveStudentNoteToCloud(cloudUser.uid, created).catch(() => {});
    }
  };

  const handleToggleNoteResolved = (id: string) => {
    let updatedNote: StudentNote | null = null;
    setStudentNotes((prev) =>
      prev.map((n) => {
        if (n.id !== id) return n;
        updatedNote = { ...n, resolved: !n.resolved };
        return updatedNote;
      })
    );
    if (cloudUser && profileReady && updatedNote) {
      void saveStudentNoteToCloud(cloudUser.uid, updatedNote).catch(() => {});
    }
  };

  const handleDeleteNote = (id: string) => {
    setStudentNotes((prev) => prev.filter((n) => n.id !== id));
    if (cloudUser && profileReady) {
      void deleteStudentNoteFromCloud(cloudUser.uid, id).catch(() => {});
    }
  };

  const handleAddEvent = (evt: Omit<CalendarEvent, 'id'>) => {
    const authorName = cloudUser?.displayName || '교직원';
    const created: CalendarEvent = {
      ...evt,
      id: `evt-${Date.now()}`,
      createdByName: cloudUser ? authorName : undefined,
      source: 'manual',
    };
    setEvents((prev) => [...prev, created]);
    if (cloudUser && profileReady) {
      if (currentSchoolId) {
        const ensureAndSave = async () => {
          if (cloudReadySchoolId !== currentSchoolId) {
            await saveTeacherConfigToCloud(cloudUser.uid, settings, neisConfig);
            setCloudReadySchoolId(currentSchoolId);
          }
          await saveSchoolCalendarEventToCloud(currentSchoolId, cloudUser.uid, authorName, created);
        };
        void ensureAndSave().catch(() => {});
      } else {
        void saveCalendarEventToCloud(cloudUser.uid, created).catch(() => {});
      }
    }
  };

  const handleDeleteEvent = (id: string) => {
    setEvents((prev) => prev.filter((e) => e.id !== id));
    if (cloudUser && profileReady && currentSchoolId && cloudReadySchoolId === currentSchoolId) {
      void deleteSchoolCalendarEventFromCloud(currentSchoolId, id).catch(() => {});
    }
  };

  const handleCreateBoardPost = async (draft: {
    category: SchoolBoardCategory;
    title: string;
    content: string;
    pinned: boolean;
  }) => {
    if (!cloudUser || !profileReady || !currentSchoolId) return;
    if (cloudReadySchoolId !== currentSchoolId) {
      await saveTeacherConfigToCloud(cloudUser.uid, settings, neisConfig);
      setCloudReadySchoolId(currentSchoolId);
    }
    const { assignmentLabel } = buildAssignmentMeta(settings);
    await createSchoolBoardPostInCloud(
      currentSchoolId,
      cloudUser.uid,
      cloudUser.displayName || '교직원',
      assignmentLabel,
      draft
    );
  };

  const handleUpdateBoardPost = async (
    postId: string,
    patch: {
      category: SchoolBoardCategory;
      title: string;
      content: string;
      pinned: boolean;
    }
  ) => {
    if (!cloudUser || !profileReady || !currentSchoolId) return;
    await updateSchoolBoardPostInCloud(currentSchoolId, postId, patch);
  };

  const handleTogglePinBoardPost = async (postId: string, nextPinned: boolean) => {
    if (!cloudUser || !profileReady || !currentSchoolId) return;
    await togglePinSchoolBoardPostInCloud(currentSchoolId, postId, nextPinned);
  };

  const handleDeleteBoardPost = async (postId: string) => {
    if (!cloudUser || !profileReady || !currentSchoolId) return;
    await deleteSchoolBoardPostFromCloud(currentSchoolId, postId);
  };

  const handleToggleTask = (id: string) => {
    let updatedTask: AdminTask | null = null;
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        updatedTask = {
          ...t,
          completed: !t.completed,
          status: !t.completed ? '결재완료' : '접수',
        };
        return updatedTask;
      })
    );
    if (cloudUser && profileReady && updatedTask) {
      void saveTaskToCloud(cloudUser.uid, updatedTask).catch(() => {});
    }
  };

  const handleAddTask = (title: string, department: string, dueDate: string) => {
    const created: AdminTask = {
      id: `task-${Date.now()}`,
      title,
      department,
      assignee: cloudUser?.displayName || '담임교사',
      type: '개인업무',
      dueDate,
      completed: false,
      status: '접수',
      priority: '보통',
    };
    setTasks((prev) => [created, ...prev]);
    if (cloudUser && profileReady) {
      void saveTaskToCloud(cloudUser.uid, created).catch(() => {});
    }
  };

  const handleAddAdminDoc = (title: string, department: string, assignee: string, dueDate: string) => {
    const created: AdminTask = {
      id: `doc-${Date.now()}`,
      title,
      department,
      assignee,
      type: '공문·보고',
      dueDate,
      dueTime: '16:00',
      completed: false,
      status: '접수',
      priority: '보통',
      progressPct: 25,
    };
    setTasks((prev) => [created, ...prev]);
    if (cloudUser && profileReady) {
      void saveTaskToCloud(cloudUser.uid, created).catch(() => {});
    }
  };

  const handleDeleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (cloudUser && profileReady) {
      void deleteTaskFromCloud(cloudUser.uid, id).catch(() => {});
    }
  };

  const handleCycleDocStatus = (taskId: string) => {
    const order: DocStatus[] = ['접수', '검토중', '결재완료'];
    let updatedTask: AdminTask | null = null;
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const next = order[(order.indexOf(t.status) + 1) % order.length];
        updatedTask = {
          ...t,
          status: next,
          completed: next === '결재완료',
          progressPct: next === '결재완료' ? 100 : next === '검토중' ? 75 : 30,
        };
        return updatedTask;
      })
    );
    if (cloudUser && profileReady && updatedTask) {
      void saveTaskToCloud(cloudUser.uid, updatedTask).catch(() => {});
    }
  };

  const handleAssignSubstitute = (leaveId: string, substituteName: string) => {
    setStaffLeaves((prev) =>
      prev.map((l) => (l.id === leaveId ? { ...l, substituteTeacher: substituteName } : l))
    );
  };

  const handleAddStaffLeave = (rec: Omit<StaffLeaveRecord, 'id'>) => {
    setStaffLeaves((prev) => [{ ...rec, id: `lv-${Date.now()}` }, ...prev]);
  };

  const handleDeleteStaffLeave = (id: string) => {
    setStaffLeaves((prev) => prev.filter((l) => l.id !== id));
  };

  const handleUpdateBookingStatus = (bookingId: string, status: SpecialRoomBooking['status']) => {
    setRoomBookings((prev) =>
      prev.map((b) => (b.id === bookingId ? { ...b, status } : b))
    );
  };

  const handleAddRoomBooking = (rec: Omit<SpecialRoomBooking, 'id' | 'status'>) => {
    setRoomBookings((prev) => [{ ...rec, id: `rm-${Date.now()}`, status: '대기' }, ...prev]);
  };

  const handleDeleteRoomBooking = (id: string) => {
    setRoomBookings((prev) => prev.filter((b) => b.id !== id));
  };

  const handleToggleVisitorCheckIn = (visitorId: string) => {
    setVisitors((prev) =>
      prev.map((v) => (v.id === visitorId ? { ...v, checkedIn: !v.checkedIn } : v))
    );
  };

  const handleAddVisitor = (rec: Omit<VisitorSchedule, 'id' | 'checkedIn'>) => {
    setVisitors((prev) => [{ ...rec, id: `vis-${Date.now()}`, checkedIn: false }, ...prev]);
  };

  const handleDeleteVisitor = (id: string) => {
    setVisitors((prev) => prev.filter((v) => v.id !== id));
  };

  const handleToggleSafetyItem = (id: string) => {
    setSafetyItems((prev) =>
      prev.map((s) =>
        s.id === id ? { ...s, status: s.status === '양호' ? '점검필요' : '양호' } : s
      )
    );
  };

  const handleAddSafetyItem = (rec: Omit<SafetyCheckItem, 'id'>) => {
    setSafetyItems((prev) => [{ ...rec, id: `sf-${Date.now()}` }, ...prev]);
  };

  const handleDeleteSafetyItem = (id: string) => {
    setSafetyItems((prev) => prev.filter((s) => s.id !== id));
  };

  const remainingFormatted =
    liveScheduleStatus.remainingSec !== null
      ? `${String(Math.floor(liveScheduleStatus.remainingSec / 60)).padStart(2, '0')}:${String(
          liveScheduleStatus.remainingSec % 60
        ).padStart(2, '0')}`
      : null;

  const timeClock = now.toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  // When running as real Windows Electron app and collapsed: render ONLY the 40x168 monitor-edge tab anchored to dockSide
  if (isElectron && !widgetExpanded) {
    return (
      <div
        className={`w-screen h-screen bg-transparent flex items-center ${
          settings.dockSide === 'left' ? 'justify-start' : 'justify-end'
        }`}
      >
        <button
          type="button"
          onClick={() => void expandFromTab()}
          title={`에듀데스크 위젯 펼치기 (${settings.shortcut})`}
          aria-label="에듀데스크 위젯 펼치기"
          className={`w-[40px] h-[168px] flex flex-col items-center justify-center gap-2 bg-teal-700 hover:bg-teal-600 text-white shadow-lg transition-colors cursor-pointer select-none ${
            settings.dockSide === 'left'
              ? 'rounded-r-2xl border-y border-r border-teal-500/50'
              : 'rounded-l-2xl border-y border-l border-teal-500/50'
          }`}
        >
          {settings.dockSide === 'left' ? (
            <ChevronRight className="w-4 h-4 shrink-0" />
          ) : (
            <ChevronLeft className="w-4 h-4 shrink-0" />
          )}
          <span className="text-xs font-semibold tracking-wider writing-vertical">
            에듀데스크
          </span>
          <span className="text-[10px] font-mono tabular-nums opacity-90">
            {timeClock}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      className={
        isElectron
          ? 'relative h-screen w-screen overflow-hidden flex flex-col bg-transparent'
          : 'relative min-h-screen w-full overflow-x-hidden flex flex-col bg-slate-200 dark:bg-slate-950'
      }
    >
      {/* SIMULATED CLASSROOM PC DESKTOP WALLPAPER (Web preview only — omitted inside real Electron desktop window) */}
      {!isElectron && (
      <div className="fixed inset-0 z-0 pointer-events-none">
        {!wallpaperFailed ? (
          <img
            src={WALLPAPER_URL}
            alt="교실 컴퓨터 바탕화면"
            referrerPolicy="no-referrer"
            onError={() => setWallpaperFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-200 via-slate-100 to-teal-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-800" />
        )}
        <div className="absolute inset-0 bg-slate-900/15 dark:bg-slate-950/65" />
      </div>
      )}

      {/* COLLAPSED DESKTOP HELPER OVERLAY (Web preview only) */}
      {!isElectron && !widgetExpanded && (
        <div className="fixed inset-x-4 bottom-20 z-10 flex justify-center pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-lg text-xs text-slate-600 dark:text-slate-300">
            <span>
              화면 왼쪽·오른쪽 끝에 마우스를 대거나{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                {settings.shortcut}
              </kbd>
              로 위젯을 열 수 있습니다.
            </span>
            <button
              type="button"
              onClick={() => setWidgetExpanded(true)}
              className="px-3 py-1 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800 whitespace-nowrap"
            >
              위젯 열기
            </button>
          </div>
        </div>
      )}

      {/* EDGE-DOCKING TABS (Web preview only — honors 'always' vs 'hover' setting) */}
      {!isElectron && !widgetExpanded && (
        <>
          {/* Left Edge Tab */}
          <div className="fixed top-0 bottom-12 left-0 z-40 flex items-center pointer-events-none">
            <button
              type="button"
              onClick={() => {
                updateSettings({ dockSide: 'left' });
                setWidgetExpanded(true);
                setRevealedEdge(null);
              }}
              aria-label="왼쪽 끝에서 에듀데스크 위젯 열기"
              className={`group flex flex-col items-center justify-center gap-2 py-5 px-2.5 bg-teal-700 hover:bg-teal-800 text-white shadow-xl rounded-r-2xl transition-all duration-300 ease-out ${
                (tabDisplayMode === 'always' && settings.dockSide === 'left') ||
                revealedEdge === 'left'
                  ? 'translate-x-0 opacity-100 pointer-events-auto'
                  : '-translate-x-full opacity-0 pointer-events-none'
              }`}
            >
              <ChevronRight className="w-4 h-4" />
              <span className="text-xs font-semibold tracking-wider writing-vertical">
                에듀데스크 · {settings.role === 'homeroom' ? liveScheduleStatus.label : '교무관리'}
              </span>
              <span className="text-[10px] font-mono tabular-nums opacity-90">{timeClock}</span>
            </button>
          </div>

          {/* Right Edge Tab */}
          <div className="fixed top-0 bottom-12 right-0 z-40 flex items-center pointer-events-none">
            <button
              type="button"
              onClick={() => {
                updateSettings({ dockSide: 'right' });
                setWidgetExpanded(true);
                setRevealedEdge(null);
              }}
              aria-label="오른쪽 끝에서 에듀데스크 위젯 열기"
              className={`group flex flex-col items-center justify-center gap-2 py-5 px-2.5 bg-teal-700 hover:bg-teal-800 text-white shadow-xl rounded-l-2xl transition-all duration-300 ease-out ${
                (tabDisplayMode === 'always' && settings.dockSide === 'right') ||
                revealedEdge === 'right'
                  ? 'translate-x-0 opacity-100 pointer-events-auto'
                  : 'translate-x-full opacity-0 pointer-events-none'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="text-xs font-semibold tracking-wider writing-vertical">
                에듀데스크 · {settings.role === 'homeroom' ? liveScheduleStatus.label : '교무관리'}
              </span>
              <span className="text-[10px] font-mono tabular-nums opacity-90">{timeClock}</span>
            </button>
          </div>
        </>
      )}

      {/* MAIN WIDGET PANEL (Real monitor-edge docked window in Electron with horizontal slide; slide-in preview in web) */}
      <main
        className={
          isElectron
            ? `relative z-20 flex-1 min-h-0 w-full flex flex-col p-0 transition-[transform,opacity] duration-[220ms] ease-out ${
                electronSlideState === 'shown'
                  ? 'translate-x-0 opacity-100'
                  : settings.dockSide === 'left'
                  ? '-translate-x-full opacity-0'
                  : 'translate-x-full opacity-0'
              }`
            : `relative z-20 flex-1 w-full mx-auto px-3 sm:px-5 pt-3 pb-16 transition-all duration-300 ease-in-out ${
                clockOnlyMode ? 'max-w-[340px]' : 'max-w-[1440px]'
              } ${
                widgetExpanded
                  ? 'opacity-100 translate-x-0 pointer-events-auto'
                  : settings.dockSide === 'left'
                  ? 'opacity-0 -translate-x-full pointer-events-none'
                  : 'opacity-0 translate-x-full pointer-events-none'
              }`
        }
      >
        <div
          style={isElectron ? undefined : { opacity: settings.opacity }}
          className={`flex flex-col overflow-hidden transition-colors border border-slate-300/85 dark:border-slate-700/85 shadow-2xl ${
            isElectron
              ? `flex-1 min-h-0 ${
                  clockOnlyMode
                    ? 'rounded-2xl'
                    : settings.dockSide === 'left'
                    ? 'rounded-r-2xl border-l-0'
                    : 'rounded-l-2xl border-r-0'
                }`
              : 'rounded-2xl'
          } ${
            settings.vibrancyBlur
              ? 'bg-slate-50/92 dark:bg-slate-950/90 backdrop-blur-xl'
              : 'bg-slate-50 dark:bg-slate-950'
          }`}
        >
          {!clockOnlyMode && (
          <>
          {/* WIDGET TOP HEADER BAR (Draggable title region in Electron + single-row controls) */}
          <header
            className={`flex items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 overflow-x-auto shrink-0 ${
              isElectron ? 'electron-drag' : ''
            }`}
          >
            {/* Left Zone: Brand Wordmark + Active Configured Profile */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
                에듀데스크
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <button
                type="button"
                onClick={() => setShowWindowControls(true)}
                title="대시보드 설정에서 역할·학반·전담 과목 변경"
                className="text-xs font-semibold text-teal-800 dark:text-teal-300 hover:underline whitespace-nowrap shrink-0"
              >
                {settings.role === 'admin'
                  ? adminSessionUnlocked && adminPasscodeInitialized
                    ? '교무·관리자용'
                    : '교무·관리자용 (잠금)'
                  : settings.teacherType === 'specialist'
                  ? `${settings.specialistSubject} 전담 (${settings.specialistGrades})`
                  : `${settings.grade}학년 ${settings.classNm}반 담임`}
              </button>
            </div>

            {/* Right Zone: Privacy Lock, Layout Edit Icon, Cloud Auth, Distinct Settings, Dock Controls, Tray, Quit, Collapse */}
            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
              {settings.role === 'homeroom' && (
                <button
                  type="button"
                  onClick={() => updateSettings({ privacyBlur: !settings.privacyBlur })}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 transition-colors ${
                    settings.privacyBlur
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {settings.privacyBlur ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5" />
                  )}
                  {settings.privacyBlur ? '화면 보호 켜짐' : '화면 보호'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setLayoutEditMode((v) => !v)}
                title={layoutEditMode ? '대시보드 배치 편집 완료' : '대시보드 위젯 배치 편집 (드래그 이동)'}
                aria-label={layoutEditMode ? '배치 편집 완료' : '배치 편집'}
                className={`p-1.5 rounded-lg border shrink-0 transition-colors ${
                  layoutEditMode
                    ? 'border-teal-600 bg-teal-600 text-white hover:bg-teal-700 shadow-xs'
                    : 'border-teal-200 dark:border-teal-700/80 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 hover:bg-teal-100/80 dark:hover:bg-teal-950/70'
                }`}
              >
                {layoutEditMode ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Edit3 className="w-3.5 h-3.5" />
                )}
              </button>

              {cloudUser ? (
                <button
                  type="button"
                  onClick={() => setShowWindowControls(true)}
                  title={`${cloudUser.email ?? 'Google 계정'} · Firebase 동기화 연결됨`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/60 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="max-w-[72px] truncate">
                    {cloudUser.displayName || '동기화됨'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={cloudAuthLoading}
                  onClick={() => void signInWithGoogle()}
                  title="Google 로그인으로 Firebase 클라우드 동기화"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  로그인
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowWindowControls(true)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 transition-colors ${
                  showWindowControls
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs dark:border-indigo-400 dark:bg-indigo-500'
                    : 'border-indigo-300 dark:border-indigo-500/60 bg-indigo-50 dark:bg-indigo-950/75 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/80'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                대시보드 설정
              </button>

              {!isElectron && (
                <button
                  type="button"
                  onClick={() => setShowBlueprintModal(true)}
                  title="Windows 실행파일(.exe) 만들기 및 데스크톱 실행"
                  className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Windows .exe
                </button>
              )}

              {isElectron && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({
                        dockSide: settings.dockSide === 'left' ? 'right' : 'left',
                      })
                    }
                    title={
                      settings.dockSide === 'left'
                        ? '모니터 오른쪽 가장자리로 이동'
                        : '모니터 왼쪽 가장자리로 이동'
                    }
                    aria-label={
                      settings.dockSide === 'left'
                        ? '모니터 오른쪽 가장자리로 이동'
                        : '모니터 왼쪽 가장자리로 이동'
                    }
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
                  >
                    {settings.dockSide === 'left' ? (
                      <PanelRight className="w-3.5 h-3.5" />
                    ) : (
                      <PanelLeft className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ alwaysOnTop: !settings.alwaysOnTop })}
                    title={
                      settings.alwaysOnTop
                        ? '항상 위 고정 켜짐 (클릭하여 해제)'
                        : '항상 위 고정 켜기'
                    }
                    aria-label={settings.alwaysOnTop ? '항상 위 고정 해제' : '항상 위 고정 켜기'}
                    className={`p-1.5 rounded-lg border shrink-0 transition-colors ${
                      settings.alwaysOnTop
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {settings.alwaysOnTop ? (
                      <Pin className="w-3.5 h-3.5" />
                    ) : (
                      <PinOff className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void window.electronAPI?.hideToTray?.()}
                    title="시스템 트레이로 숨기기"
                    aria-label="시스템 트레이로 숨기기"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void window.electronAPI?.quitApp?.()}
                    title="프로그램 완전 종료"
                    aria-label="프로그램 종료"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 shrink-0 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={collapseToTab}
                title={`${settings.dockSide === 'left' ? '왼쪽' : '오른쪽'} 가장자리 탭으로 접기 (${settings.shortcut})`}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 whitespace-nowrap shrink-0 transition-colors"
              >
                {settings.dockSide === 'left' ? (
                  <>
                    <ChevronLeft className="w-3.5 h-3.5" />
                    사이드바 접기
                  </>
                ) : (
                  <>
                    사이드바 접기
                    <ChevronRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </header>

          {/* LIVE STATUS BAR: Date, Period Countdown, Weather, Fine Dust & Outdoor Advisory */}
          {visibleWidgets.statusBar && (
          <div className="px-4 sm:px-5 py-2 bg-slate-100/80 dark:bg-slate-900/70 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-700 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {formatKoreanDate(now)}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap">
                <strong className="text-teal-700 dark:text-teal-400">
                  {liveScheduleStatus.label}
                </strong>
                {remainingFormatted ? ` · ${remainingFormatted} 남음` : ` · ${timeClock}`}
              </span>
              {neisConfig.schoolName && neisConfig.schoolName !== '학교를 선택하세요' && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    {neisConfig.schoolName}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-700 dark:text-slate-300">
              <div className="flex items-center gap-1 whitespace-nowrap">
                <CloudSun className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                <select
                  aria-label="지역 선택"
                  value={settings.regionId}
                  onChange={(e) => updateSettings({ regionId: e.target.value })}
                  className="bg-transparent text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
                >
                  {KOREAN_REGIONS.map((r) => (
                    <option key={r.id} value={r.id} className="bg-white dark:bg-slate-900">
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              {weather && airEval ? (
                <>
                  <span className="font-mono tabular-nums whitespace-nowrap">
                    {weather.temperature}°C {weather.weatherLabel} · PM10 {weather.pm10} ({airEval.pm10Grade}) · PM2.5 {weather.pm25}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span
                    className={`font-semibold whitespace-nowrap ${
                      airEval.outdoorStatus === 'indoor'
                        ? 'text-red-700 dark:text-red-400'
                        : airEval.outdoorStatus === 'caution'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {airEval.outdoorText}
                  </span>
                </>
              ) : weatherLoading ? (
                <span className="text-slate-400">실시간 기상 불러오는 중…</span>
              ) : (
                <button
                  type="button"
                  onClick={refreshWeather}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-teal-700 dark:hover:text-teal-400"
                >
                  <RefreshCw className="w-3 h-3" />
                  기상 정보 다시 불러오기
                </button>
              )}
            </div>
          </div>
          )}
          </>
          )}

          {/* MAIN ROLE-SWITCHABLE DASHBOARD CONTENT OR COMPACT CLOCK-ONLY VIEW */}
          {clockOnlyMode ? (
            <div className="p-2 flex flex-col gap-1.5">
              {isElectron && (
                <div className="electron-drag flex items-center justify-between px-2 py-1 rounded-lg bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="truncate">드래그 이동 · 시계 더블클릭 복원</span>
                  <button
                    type="button"
                    onClick={toggleClockOnlyMode}
                    title="전체 대시보드 펼치기"
                    className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    <Maximize2 className="w-3 h-3" />
                  </button>
                </div>
              )}
              <div className="electron-no-drag">
                <ClockCard
                  now={now}
                  prefs={clockPrefs}
                  onUpdatePrefs={updateClockPrefs}
                  clockOnlyMode
                  onToggleClockOnly={toggleClockOnlyMode}
                />
              </div>
            </div>
          ) : (
          <div className={isElectron ? 'p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto widget-scroll' : 'p-4 sm:p-5'}>
            {settings.role === 'homeroom' ? (
              <HomeroomDashboard
                schoolName={neisConfig.schoolName}
                schoolYear={settings.schoolYear}
                semester={settings.semester}
                teacherType={settings.teacherType}
                grade={settings.grade}
                classNm={settings.classNm}
                specialistSubject={settings.specialistSubject}
                specialistGrades={settings.specialistGrades}
                weeklyTimetable={activeWeeklyTimetable}
                todayWeekday={todayWeekday}
                onUpdateWeeklyCell={handleUpdateWeeklyCell}
                activePeriod={liveScheduleStatus.periodNumber ?? settings.simulatedPeriod}
                onSelectActivePeriod={(p) => updateSettings({ simulatedPeriod: p })}
                students={students}
                onCycleAttendance={handleCycleAttendance}
                onAddStudents={handleAddStudents}
                onDeleteStudent={handleDeleteStudent}
                studentNotes={studentNotes}
                onAddStudentNote={handleAddStudentNote}
                onToggleNoteResolved={handleToggleNoteResolved}
                onDeleteNote={handleDeleteNote}
                events={events}
                onAddEvent={handleAddEvent}
                onDeleteEvent={handleDeleteEvent}
                calendarShareStatus={calendarShareStatus}
                boardPosts={schoolBoardPosts}
                boardMemberCount={schoolMembers.length}
                currentUserUid={cloudUser?.uid}
                onCreateBoardPost={handleCreateBoardPost}
                onUpdateBoardPost={handleUpdateBoardPost}
                onTogglePinBoardPost={handleTogglePinBoardPost}
                onDeleteBoardPost={handleDeleteBoardPost}
                onSignInGoogle={() => void signInWithGoogle()}
                tasks={tasks}
                onToggleTask={handleToggleTask}
                onAddTask={handleAddTask}
                onDeleteTask={handleDeleteTask}
                meal={meal}
                weeklyMeals={weeklyMeals}
                mealsRefreshing={mealsRefreshing}
                onRefreshMeals={() => void refreshMeals()}
                hasSchoolConfigured={Boolean(neisConfig.officeCode.trim() && neisConfig.schoolCode.trim())}
                onOpenNeisModal={() => setShowNeisModal(true)}
                portals={portals}
                onUpdatePortals={setPortals}
                onResetPortals={() => setPortals(INITIAL_PORTALS)}
                privacyBlur={settings.privacyBlur}
                onTogglePrivacyBlur={() => updateSettings({ privacyBlur: !settings.privacyBlur })}
                onOpenTool={(tool) => setActiveTool(tool)}
                visibleWidgets={visibleWidgets}
                onOpenSettings={() => setShowWindowControls(true)}
                dailySchedule={dailySchedule}
                dailyScheduleNotes={dailyScheduleNotes}
                now={now}
                onUpdateDailySchedule={setDailySchedule}
                onUpdateDailyScheduleNotes={setDailyScheduleNotes}
                onResetDailySchedule={() => {
                  setDailySchedule(DEFAULT_DAILY_SCHEDULE);
                  setDailyScheduleNotes(DEFAULT_DAILY_SCHEDULE_NOTES);
                }}
                clockPrefs={clockPrefs}
                onUpdateClockPrefs={updateClockPrefs}
                onToggleClockOnly={toggleClockOnlyMode}
                layoutColumns={homeroomLayout}
                columnCount={homeroomColCount}
                layoutEditMode={layoutEditMode}
                onChangeColumnCount={handleChangeHomeroomColCount}
                onChangeLayoutColumns={setHomeroomLayout}
                onResetLayout={() => {
                  setHomeroomColCount(3);
                  setHomeroomLayout(DEFAULT_HOMEROOM_LAYOUT);
                }}
                onExitLayoutEditMode={() => setLayoutEditMode(false)}
              />
            ) : !adminSessionUnlocked || !adminPasscodeInitialized ? (
              <div className="min-h-[340px] flex items-center justify-center py-10">
                <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-6 text-center space-y-4">
                  <div className="mx-auto w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      교무·관리자용 잠금 보호 중
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      교무·관리자 대시보드는 암호 인증 후 접속할 수 있습니다.
                      {!adminPasscodeInitialized && ' (최초 접속 시 새 암호 변경이 필요합니다.)'}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 pt-1">
                    <button
                      type="button"
                      onClick={requestSwitchToAdmin}
                      className="w-full py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors"
                    >
                      암호 입력하여 접속
                    </button>
                    <button
                      type="button"
                      onClick={switchToHomeroom}
                      className="w-full py-2 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      담임·교과교사용으로 전환
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <AdminDashboard
                schoolName={neisConfig.schoolName}
                schoolPhone={neisConfig.phone}
                events={events}
                onAddEvent={handleAddEvent}
                onDeleteEvent={handleDeleteEvent}
                calendarShareStatus={calendarShareStatus}
                boardPosts={schoolBoardPosts}
                boardMemberCount={schoolMembers.length}
                currentUserUid={cloudUser?.uid}
                onCreateBoardPost={handleCreateBoardPost}
                onUpdateBoardPost={handleUpdateBoardPost}
                onTogglePinBoardPost={handleTogglePinBoardPost}
                onDeleteBoardPost={handleDeleteBoardPost}
                onSignInGoogle={() => void signInWithGoogle()}
                staffLeaves={staffLeaves}
                onAssignSubstitute={handleAssignSubstitute}
                onAddStaffLeave={handleAddStaffLeave}
                onDeleteStaffLeave={handleDeleteStaffLeave}
                tasks={tasks}
                onCycleDocStatus={handleCycleDocStatus}
                onAddAdminDoc={handleAddAdminDoc}
                onDeleteTask={handleDeleteTask}
                roomBookings={roomBookings}
                onUpdateBookingStatus={handleUpdateBookingStatus}
                onAddRoomBooking={handleAddRoomBooking}
                onDeleteRoomBooking={handleDeleteRoomBooking}
                visitors={visitors}
                onToggleVisitorCheckIn={handleToggleVisitorCheckIn}
                onAddVisitor={handleAddVisitor}
                onDeleteVisitor={handleDeleteVisitor}
                safetyItems={safetyItems}
                onToggleSafetyItem={handleToggleSafetyItem}
                onAddSafetyItem={handleAddSafetyItem}
                onDeleteSafetyItem={handleDeleteSafetyItem}
                weather={weather}
                weeklyMeals={weeklyMeals}
                mealsRefreshing={mealsRefreshing}
                hasSchoolConfigured={Boolean(currentSchoolId)}
                onRefreshMeals={() => void refreshMeals()}
                onOpenNeisModal={() => setShowNeisModal(true)}
                portals={portals}
                onUpdatePortals={setPortals}
                onResetPortals={() => setPortals(INITIAL_PORTALS)}
                visibleWidgets={visibleWidgets}
                onOpenSettings={() => setShowWindowControls(true)}
                dailySchedule={dailySchedule}
                dailyScheduleNotes={dailyScheduleNotes}
                now={now}
                onUpdateDailySchedule={setDailySchedule}
                onUpdateDailyScheduleNotes={setDailyScheduleNotes}
                onResetDailySchedule={() => {
                  setDailySchedule(DEFAULT_DAILY_SCHEDULE);
                  setDailyScheduleNotes(DEFAULT_DAILY_SCHEDULE_NOTES);
                }}
                clockPrefs={clockPrefs}
                onUpdateClockPrefs={updateClockPrefs}
                onToggleClockOnly={toggleClockOnlyMode}
                layoutColumns={adminLayout}
                columnCount={adminColCount}
                layoutEditMode={layoutEditMode}
                onChangeColumnCount={handleChangeAdminColCount}
                onChangeLayoutColumns={setAdminLayout}
                onResetLayout={() => {
                  setAdminColCount(3);
                  setAdminLayout(DEFAULT_ADMIN_LAYOUT);
                }}
                onExitLayoutEditMode={() => setLayoutEditMode(false)}
              />
            )}
          </div>
          )}
        </div>
      </main>

      {/* SIMULATED OS TASKBAR & SYSTEM TRAY ICON BAR (Web preview only — Electron uses native Windows taskbar & tray) */}
      {!isElectron && (
      <footer className="fixed bottom-0 inset-x-0 z-40 h-11 px-4 bg-white/90 dark:bg-slate-900/92 backdrop-blur-md border-t border-slate-200/90 dark:border-slate-800 flex items-center justify-between text-xs">
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300 min-w-0">
          <button
            type="button"
            onClick={() => setWidgetExpanded((v) => !v)}
            className="font-semibold text-slate-900 dark:text-slate-100 hover:text-teal-700 dark:hover:text-teal-400 whitespace-nowrap"
          >
            {widgetExpanded ? '위젯 접기' : '위젯 열기'}
          </button>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="truncate hidden sm:inline text-slate-500 dark:text-slate-400">
            전역 단축키 <span className="font-mono text-slate-700 dark:text-slate-200">{settings.shortcut}</span> ·{' '}
            {settings.dockSide === 'left' ? '왼쪽' : '오른쪽'} 도킹 · 투명도{' '}
            <span className="font-mono tabular-nums">{Math.round(settings.opacity * 100)}%</span>
          </span>
        </div>

        {/* System Tray Corner */}
        <div className="relative flex items-center gap-3 shrink-0" ref={trayRef}>
          <button
            type="button"
            onClick={() => setShowTrayMenu((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors ${
              showTrayMenu
                ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <span className="w-2 h-2 rounded-xs bg-teal-700 dark:bg-teal-400" aria-hidden="true" />
            시스템 트레이
          </button>
          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 font-medium">
            {timeClock}
          </span>

          {/* Interactive OS System Tray Menu */}
          {showTrayMenu && (
            <div className="absolute right-0 bottom-11 w-60 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl text-xs">
              <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 border-b border-slate-100 dark:border-slate-800">
                에듀데스크 시스템 트레이 메뉴
              </div>
              <button
                type="button"
                onClick={() => {
                  setWidgetExpanded((v) => !v);
                  setShowTrayMenu(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center justify-between text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span>{widgetExpanded ? '위젯 도킹으로 접기' : '위젯 대시보드 열기'}</span>
                <span className="font-mono text-[10px] text-slate-400">{settings.shortcut}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleClockOnlyMode();
                  setWidgetExpanded(true);
                  setShowTrayMenu(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center justify-between text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span>{clockOnlyMode ? '전체 대시보드 펼치기' : '시계만 보기 (상단 접기)'}</span>
                <span className="text-[10px] text-slate-400">더블클릭</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (settings.role === 'homeroom') {
                    requestSwitchToAdmin();
                  } else {
                    switchToHomeroom();
                  }
                  setWidgetExpanded(true);
                  setShowTrayMenu(false);
                }}
                className="w-full px-3 py-2 text-left text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {settings.role === 'homeroom' ? '교무·관리자 프로필로 전환' : '담임교사 프로필로 전환'}
              </button>
              <button
                type="button"
                onClick={() => {
                  updateSettings({ alwaysOnTop: !settings.alwaysOnTop });
                  setShowTrayMenu(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center justify-between text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span>항상 위 모드</span>
                <span className="font-medium text-teal-700 dark:text-teal-400">
                  {settings.alwaysOnTop ? '켜짐' : '꺼짐'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  updateSettings({ dockSide: settings.dockSide === 'left' ? 'right' : 'left' });
                  setShowTrayMenu(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center justify-between text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span>도킹 위치 전환</span>
                <span className="text-slate-500">{settings.dockSide === 'left' ? '왼쪽 → 오른쪽' : '오른쪽 → 왼쪽'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  updateSettings({ privacyBlur: !settings.privacyBlur });
                  setShowTrayMenu(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center justify-between text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span>학생 화면 보호 (블러)</span>
                <span className="text-slate-500">{settings.privacyBlur ? '켜짐' : '꺼짐'}</span>
              </button>
              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
              <button
                type="button"
                onClick={() => {
                  setActiveTool('timer');
                  setShowTrayMenu(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Timer className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                수업 타이머 바로 띄우기
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBlueprintModal(true);
                  setShowTrayMenu(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                윈도우 실행파일(.exe) 만들기
              </button>
            </div>
          )}
        </div>
      </footer>
      )}

      {/* Global Shortcut Feedback Toast */}
      {shortcutToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg">
          {shortcutToast}
        </div>
      )}

      {/* MODALS */}
      <ClassroomMiniToolsModal
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        students={students}
      />

      <TauriBlueprintModal
        open={showBlueprintModal}
        onClose={() => setShowBlueprintModal(false)}
      />

      <NeisConnectModal
        open={showNeisModal}
        onClose={() => setShowNeisModal(false)}
        config={neisConfig}
        grade={settings.grade}
        classNm={settings.classNm}
        teacherType={settings.teacherType}
        onSaveConfig={setNeisConfig}
        onMealLoaded={setMeal}
        onWeeklyMealsLoaded={setWeeklyMeals}
        onWeeklyTimetableLoaded={(weekly) => {
          setWeeklyTimetable(weekly);
          if (cloudUser && profileReady) {
            void saveWeeklyTimetableToCloud(cloudUser.uid, 'homeroom', weekly).catch(() => {});
          }
        }}
      />

      <WidgetSettingsPanel
        open={showWindowControls}
        onClose={() => setShowWindowControls(false)}
        settings={settings}
        neisConfig={neisConfig}
        onUpdateSettings={updateSettings}
        onSpecialistSubjectChange={handleSpecialistSubjectChange}
        onSaveNeisConfig={setNeisConfig}
        onSyncComplete={({
          meal: syncedMeal,
          weeklyMeals: syncedWeeklyMeals,
          weeklyTimetable: syncedWeekly,
          events: syncedEvents,
        }) => {
          if (syncedMeal) setMeal(syncedMeal);
          if (syncedWeeklyMeals && syncedWeeklyMeals.length > 0) {
            setWeeklyMeals(syncedWeeklyMeals);
          }
          if (syncedWeekly) {
            setWeeklyTimetable(syncedWeekly);
            if (cloudUser && profileReady) {
              void saveWeeklyTimetableToCloud(cloudUser.uid, 'homeroom', syncedWeekly).catch(() => {});
            }
          }
          if (syncedEvents && syncedEvents.length > 0) {
            const tagged: CalendarEvent[] = syncedEvents.map((e) => ({
              ...e,
              source: 'neis',
              createdByName: 'NEIS 학사일정',
            }));
            setEvents((prev) => {
              const manual = prev.filter((e) => !e.id.startsWith('neis-evt-'));
              return [...tagged, ...manual];
            });
            if (cloudUser && profileReady && currentSchoolId) {
              const shareNeisEvents = async () => {
                if (cloudReadySchoolId !== currentSchoolId) {
                  await saveTeacherConfigToCloud(cloudUser.uid, settings, neisConfig);
                  setCloudReadySchoolId(currentSchoolId);
                }
                await saveSchoolCalendarEventsBatchToCloud(
                  currentSchoolId,
                  cloudUser.uid,
                  'NEIS 학사일정',
                  tagged
                );
              };
              void shareNeisEvents().catch(() => {});
            }
          }
        }}
        cloudUser={
          cloudUser
            ? {
                uid: cloudUser.uid,
                displayName: cloudUser.displayName,
                email: cloudUser.email,
              }
            : null
        }
        cloudAuthLoading={cloudAuthLoading}
        cloudSyncing={cloudSyncing}
        cloudSyncMessage={cloudSyncMessage}
        cloudError={cloudSyncError || cloudAuthError}
        assignmentLabel={buildAssignmentMeta(settings).assignmentLabel}
        lastCloudSyncAt={lastCloudSyncAt}
        schoolMembers={schoolMembers}
        onSignInGoogle={() => void signInWithGoogle()}
        onSignOutGoogle={() => void signOutUser()}
        onBackupToCloud={() => void handleBackupToCloud()}
        onRestoreFromCloud={() => void handleRestoreFromCloud()}
        adminPasscodeInitialized={adminPasscodeInitialized}
        onRequestAdminRole={requestSwitchToAdmin}
        onSwitchToHomeroom={switchToHomeroom}
        onOpenAdminPasswordChange={() => {
          setAdminPasscodeInitialized(getAdminPasscodeStatus().initialized);
          setAdminModalMode('change');
        }}
      />

      <AdminPasscodeModal
        mode={adminModalMode}
        onClose={() => setAdminModalMode(null)}
        onUnlocked={(changedInitialPassword) => {
          setAdminPasscodeInitialized(getAdminPasscodeStatus().initialized);
          setAdminSessionUnlocked(true);
          updateSettings({ role: 'admin' });
          setAdminModalMode(null);
          setShortcutToast(
            changedInitialPassword
              ? '새 관리자 암호가 설정되어 교무·관리자용으로 전환되었습니다.'
              : '교무·관리자용 접속 인증이 완료되었습니다.'
          );
        }}
        onPasswordChanged={() => {
          setAdminPasscodeInitialized(getAdminPasscodeStatus().initialized);
          setShortcutToast('교무·관리자 접속 암호가 변경되었습니다.');
        }}
      />
    </div>
  );
}
