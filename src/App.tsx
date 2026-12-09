import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  LayoutGrid,
  Lock,
  Maximize2,
  Menu,
  Minus,
  PanelLeft,
  PanelRight,
  Pin,
  PinOff,
  RefreshCw,
  Scaling,
  Search,
  Sun,
  Timer,
  User,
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
import { EduDeskOverview } from './components/EduDeskOverview';
import { EduDeskSidebar, type EduDeskNavTab } from './components/EduDeskSidebar';
import { HomeroomDashboard } from './components/HomeroomDashboard';
import { NeisConnectModal } from './components/NeisConnectModal';
import { NeisIntegrationHub } from './components/NeisIntegrationHub';
import { StudentManagementHub } from './components/StudentManagementHub';
import { TauriBlueprintModal } from './components/TauriBlueprintModal';
import { WidgetSettingsPanel } from './components/WidgetSettingsPanel';
import { WidgetTabManagerModal } from './components/WidgetTabManagerModal';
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
  DEFAULT_ADMIN_TAB_WIDGETS,
  DEFAULT_CLOCK_PREFERENCES,
  DEFAULT_DAILY_SCHEDULE,
  DEFAULT_DAILY_SCHEDULE_NOTES,
  DEFAULT_DASHBOARD_VISIBILITY,
  DEFAULT_HOMEROOM_LAYOUT,
  DEFAULT_HOMEROOM_TAB_WIDGETS,
  DEFAULT_SETTINGS,
  DEFAULT_TAB_WIDGET_CONFIG,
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
  PerTabLayoutMap,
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

function formatFullKoreanDate(d: Date): string {
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${days[d.getDay()]})`;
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
  const [tabLayouts, setTabLayouts] = usePersistentState<PerTabLayoutMap>(
    'gyosiltalk_tab_layouts_v2',
    { homeroom: {}, admin: {} }
  );
  const [layoutEditMode, setLayoutEditMode] = useState(false);
  const [clockOnlyMode, setClockOnlyMode] = useState(false);
  const [studentMenuUnlocked, setStudentMenuUnlocked] = useState(false);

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

  // Widget docking, smooth horizontal slide, edge proximity auto-reveal, tray & modals
  const [widgetExpanded, setWidgetExpanded] = useState(true);
  const [electronSlideState, setElectronSlideState] = useState<'shown' | 'offscreen'>('shown');
  const slideTimerRef = useRef<number | null>(null);
  const [revealedEdge, setRevealedEdge] = useState<'left' | 'right' | null>(null);
  const [showWindowControls, setShowWindowControls] = useState(false);
  const [showWidgetManager, setShowWidgetManager] = useState(false);
  const [showWindowSizeMenu, setShowWindowSizeMenu] = useState(false);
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
    externalBrowserAuthWaiting,
    signInWithGoogle,
    signInWithManualAuthCode,
    cancelExternalBrowserAuth,
    signOutUser,
  } = useFirebaseAuth();
  const [manualAuthCodeInput, setManualAuthCodeInput] = useState('');
  const [showManualCodeField, setShowManualCodeField] = useState(false);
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
  const [activeNavTab, setActiveNavTab] = useState<EduDeskNavTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [customBoardView, setCustomBoardView] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showWeatherMenu, setShowWeatherMenu] = useState(false);

  const controlsRef = useRef<HTMLDivElement | null>(null);
  const windowSizeRef = useRef<HTMLDivElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const weatherRef = useRef<HTMLDivElement | null>(null);

  // 1. Live 1-second real system clock
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // 2. Sync Light / Dark / System Theme AND 10 Dashboard Themes (5 Day + 5 Night) onto <html class="dark" data-theme="...">
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark =
        settings.themeMode === 'dark' || (settings.themeMode === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', isDark);

      const resolvedThemeId = isDark
        ? settings.nightThemeId ||
          (settings.themeId && settings.themeId.startsWith('night-')
            ? settings.themeId
            : 'night-slate')
        : settings.dayThemeId ||
          (settings.themeId && settings.themeId.startsWith('day-')
            ? settings.themeId
            : 'day-classic');

      document.documentElement.setAttribute('data-theme', resolvedThemeId);
    };
    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [settings.themeMode, settings.themeId, settings.dayThemeId, settings.nightThemeId]);

  // 2b. Native Electron desktop shell: transparent frame, real monitor-edge docking & opacity
  const isElectron = typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron);
  const activeColumnCount = settings.role === 'homeroom' ? homeroomColCount : adminColCount;
  const tabDisplayMode = settings.tabDisplayMode ?? 'hover';

  const windowWidth = settings.windowWidth ?? 1360;
  const windowHeightRatio = settings.windowHeightRatio ?? 0.98;
  const [draftWindowWidth, setDraftWindowWidth] = useState<number>(windowWidth);
  const [draftWindowHeightRatio, setDraftWindowHeightRatio] = useState<number>(windowHeightRatio);

  useEffect(() => {
    setDraftWindowWidth(windowWidth);
    setDraftWindowHeightRatio(windowHeightRatio);
  }, [windowWidth, windowHeightRatio, showWindowSizeMenu]);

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
      windowWidth,
      windowHeightRatio,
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
    windowWidth,
    windowHeightRatio,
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
        windowWidth,
        windowHeightRatio,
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
    windowWidth,
    windowHeightRatio,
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
      if (windowSizeRef.current && !windowSizeRef.current.contains(e.target as Node)) {
        setShowWindowSizeMenu(false);
      }
      if (trayRef.current && !trayRef.current.contains(e.target as Node)) {
        setShowTrayMenu(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
      if (weatherRef.current && !weatherRef.current.contains(e.target as Node)) {
        setShowWeatherMenu(false);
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
    setSettings((prev) => {
      const isFirstStickyMemoMigration = prev.visibleWidgets?.stickyMemo === undefined;
      const isFirstAdminTimetableMigration = prev.visibleWidgets?.adminTimetable === undefined;
      const isFirstTodayScheduleMigration = prev.visibleWidgets?.todaySchedule === undefined;
      const prevTabCfg = prev.tabWidgetConfig ?? DEFAULT_TAB_WIDGET_CONFIG;
      let nextHomeroomDashboard = prevTabCfg.homeroom?.dashboard
        ? isFirstStickyMemoMigration && !prevTabCfg.homeroom.dashboard.includes('stickyMemo')
          ? [...prevTabCfg.homeroom.dashboard, 'stickyMemo' as HomeroomWidgetId]
          : prevTabCfg.homeroom.dashboard
        : DEFAULT_HOMEROOM_TAB_WIDGETS.dashboard;
      if (isFirstTodayScheduleMigration && !nextHomeroomDashboard.includes('todaySchedule')) {
        nextHomeroomDashboard = ['todaySchedule' as HomeroomWidgetId, ...nextHomeroomDashboard];
      }
      let nextHomeroomCalendarTab =
        prevTabCfg.homeroom?.calendar ?? DEFAULT_HOMEROOM_TAB_WIDGETS.calendar;
      if (isFirstTodayScheduleMigration && !nextHomeroomCalendarTab.includes('todaySchedule')) {
        nextHomeroomCalendarTab = ['todaySchedule' as HomeroomWidgetId, ...nextHomeroomCalendarTab];
      }

      let nextAdminDashboard = prevTabCfg.admin?.dashboard
        ? isFirstStickyMemoMigration && !prevTabCfg.admin.dashboard.includes('stickyMemo')
          ? [...prevTabCfg.admin.dashboard, 'stickyMemo' as AdminWidgetId]
          : prevTabCfg.admin.dashboard
        : DEFAULT_ADMIN_TAB_WIDGETS.dashboard;
      if (isFirstTodayScheduleMigration && !nextAdminDashboard.includes('todaySchedule')) {
        nextAdminDashboard = ['todaySchedule' as AdminWidgetId, ...nextAdminDashboard];
      }
      if (isFirstAdminTimetableMigration && !nextAdminDashboard.includes('adminTimetable')) {
        nextAdminDashboard = [...nextAdminDashboard, 'adminTimetable' as AdminWidgetId];
      }
      let nextAdminCalendarTab =
        prevTabCfg.admin?.calendar ?? DEFAULT_ADMIN_TAB_WIDGETS.calendar;
      if (isFirstTodayScheduleMigration && !nextAdminCalendarTab.includes('todaySchedule')) {
        nextAdminCalendarTab = ['todaySchedule' as AdminWidgetId, ...nextAdminCalendarTab];
      }
      let nextAdminTimetableTab =
        prevTabCfg.admin?.timetable ?? DEFAULT_ADMIN_TAB_WIDGETS.timetable;
      if (isFirstAdminTimetableMigration && !nextAdminTimetableTab.includes('adminTimetable')) {
        nextAdminTimetableTab = ['adminTimetable' as AdminWidgetId, ...nextAdminTimetableTab];
      }

      return {
        ...DEFAULT_SETTINGS,
        ...prev,
        privacyBlur: prev.privacyBlurDefault ?? true,
        neisSynced: prev.neisSynced ?? false,
        visibleWidgets: { ...DEFAULT_DASHBOARD_VISIBILITY, ...prev.visibleWidgets },
        tabWidgetConfig: {
          ...prevTabCfg,
          homeroom: {
            ...DEFAULT_HOMEROOM_TAB_WIDGETS,
            ...prevTabCfg.homeroom,
            dashboard: nextHomeroomDashboard,
            calendar: nextHomeroomCalendarTab,
          },
          admin: {
            ...DEFAULT_ADMIN_TAB_WIDGETS,
            ...prevTabCfg.admin,
            dashboard: nextAdminDashboard,
            calendar: nextAdminCalendarTab,
            timetable: nextAdminTimetableTab,
          },
        },
      };
    });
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

  const handleUpdateStudent = (studentNumber: number, patch: Partial<Student>) => {
    let updatedItem: Student | null = null;
    setStudents((prev) => {
      const next = prev.map((s) => {
        if (s.number !== studentNumber) return s;
        updatedItem = { ...s, ...patch };
        return updatedItem;
      });
      return next.sort((a, b) => a.number - b.number);
    });
    if (cloudUser && profileReady) {
      if (patch.number !== undefined && patch.number !== studentNumber) {
        void deleteStudentFromCloud(cloudUser.uid, studentNumber).catch(() => {});
      }
      if (updatedItem) {
        void saveStudentToCloud(cloudUser.uid, updatedItem).catch(() => {});
      }
    }
  };

  const handleSaveStudentRoster = (nextRoster: Student[]) => {
    const sorted = [...nextRoster].sort((a, b) => a.number - b.number);
    setStudents(sorted);
    if (cloudUser && profileReady) {
      sorted.slice(0, 50).forEach((st) => {
        void saveStudentToCloud(cloudUser.uid, st).catch(() => {});
      });
    }
    setShortcutToast(`학생 명렬표(${sorted.length}명)가 저장되었습니다.`);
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
    const uniqueSuffix = Math.random().toString(36).slice(2, 8);
    const created: CalendarEvent = {
      ...evt,
      id: `evt-${Date.now()}-${uniqueSuffix}`,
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

  const handleAddEventsBatch = (items: Array<Omit<CalendarEvent, 'id'>>) => {
    if (items.length === 0) return;
    const authorName = cloudUser?.displayName || '교직원';
    const baseTs = Date.now();
    const batchRand = Math.random().toString(36).slice(2, 6);
    const createdList: CalendarEvent[] = items.map((evt, idx) => ({
      ...evt,
      id: `evt-${baseTs}-${idx}-${batchRand}`,
      createdByName: cloudUser ? authorName : undefined,
      source: evt.source === 'neis' ? 'neis' : 'manual',
    }));

    setEvents((prev) => {
      const existingKeys = new Set(prev.map((e) => `${e.date}::${e.title.trim()}`));
      const uniqueNew = createdList.filter((e) => !existingKeys.has(`${e.date}::${e.title.trim()}`));
      return uniqueNew.length > 0 ? [...prev, ...uniqueNew] : prev;
    });

    if (cloudUser && profileReady) {
      if (currentSchoolId) {
        const ensureAndSaveBatch = async () => {
          if (cloudReadySchoolId !== currentSchoolId) {
            await saveTeacherConfigToCloud(cloudUser.uid, settings, neisConfig);
            setCloudReadySchoolId(currentSchoolId);
          }
          await saveSchoolCalendarEventsBatchToCloud(
            currentSchoolId,
            cloudUser.uid,
            authorName,
            createdList
          );
        };
        void ensureAndSaveBatch().catch(() => {});
      } else {
        const saveSequentially = async () => {
          for (const created of createdList) {
            await saveCalendarEventToCloud(cloudUser.uid, created);
          }
        };
        void saveSequentially().catch(() => {});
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
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

  const handleUpdateTaskDueDate = (id: string, dueDate: string) => {
    let updatedTask: AdminTask | null = null;
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        updatedTask = { ...t, dueDate };
        return updatedTask;
      })
    );
    if (cloudUser && profileReady && updatedTask) {
      void saveTaskToCloud(cloudUser.uid, updatedTask).catch(() => {});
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

  const activeRegion = useMemo(
    () => KOREAN_REGIONS.find((r) => r.id === settings.regionId) ?? KOREAN_REGIONS[0],
    [settings.regionId]
  );

  const regionShortLabel = useMemo(() => {
    const parts = activeRegion.name.split(' ');
    return parts[parts.length - 1] || activeRegion.name;
  }, [activeRegion.name]);

  const roleBadgeText = useMemo(() => {
    const schoolPrefix =
      neisConfig.schoolName && neisConfig.schoolName !== '학교를 선택하세요'
        ? `${neisConfig.schoolName} · `
        : '';
    if (settings.role === 'admin') {
      return adminSessionUnlocked && adminPasscodeInitialized
        ? `${schoolPrefix}교무·관리자`
        : `${schoolPrefix}교무·관리자 (잠금)`;
    }
    return settings.teacherType === 'specialist'
      ? `${schoolPrefix}${settings.specialistSubject} 전담`
      : `${schoolPrefix}${settings.grade}학년 ${settings.classNm}반 담임`;
  }, [
    neisConfig.schoolName,
    settings.role,
    settings.teacherType,
    settings.specialistSubject,
    settings.grade,
    settings.classNm,
    adminSessionUnlocked,
    adminPasscodeInitialized,
  ]);

  const todayIsoDate = useMemo(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, [now]);

  const notifications = useMemo(() => {
    const list: Array<{ id: string; title: string; meta: string; tab: EduDeskNavTab; urgent?: boolean }> = [];
    tasks
      .filter((t) => !t.completed && t.dueDate === todayIsoDate)
      .forEach((t) => {
        list.push({
          id: `notif-task-${t.id}`,
          title: t.title,
          meta: `오늘 마감 · ${t.department}`,
          tab: 'tasks',
          urgent: true,
        });
      });

    if (settings.role === 'homeroom' && !settings.privacyBlur) {
      studentNotes
        .filter((n) => !n.resolved)
        .slice(0, 3)
        .forEach((n) => {
          list.push({
            id: `notif-note-${n.id}`,
            title: `${n.studentName} · ${n.category}`,
            meta: n.content,
            tab: 'attendance',
          });
        });
    }

    if (settings.role === 'admin' && adminSessionUnlocked) {
      staffLeaves
        .filter((l) => !l.substituteTeacher)
        .slice(0, 3)
        .forEach((l) => {
          list.push({
            id: `notif-sub-${l.id}`,
            title: `${l.staffName} (${l.leaveType}) 보결 미배정`,
            meta: l.reason,
            tab: 'attendance',
            urgent: true,
          });
        });
    }

    events
      .filter((e) => e.date === todayIsoDate)
      .slice(0, 2)
      .forEach((e) => {
        list.push({
          id: `notif-evt-${e.id}`,
          title: e.title,
          meta: '오늘의 학사일정',
          tab: 'calendar',
        });
      });

    return list;
  }, [
    tasks,
    todayIsoDate,
    settings.role,
    settings.privacyBlur,
    studentNotes,
    adminSessionUnlocked,
    staffLeaves,
    events,
  ]);

  const tabWidgetConfig = useMemo(() => {
    const raw = settings.tabWidgetConfig;
    if (!raw) return DEFAULT_TAB_WIDGET_CONFIG;
    return {
      homeroom: { ...DEFAULT_HOMEROOM_TAB_WIDGETS, ...raw.homeroom },
      admin: { ...DEFAULT_ADMIN_TAB_WIDGETS, ...raw.admin },
      customTabs: raw.customTabs ?? [],
    };
  }, [settings.tabWidgetConfig]);

  useEffect(() => {
    const builtIn = new Set([
      'dashboard',
      'calendar',
      'attendance',
      'tasks',
      'timetable',
      'students',
      'neis',
      'meals',
    ]);
    if (!builtIn.has(activeNavTab) && !tabWidgetConfig.customTabs.some((t) => t.id === activeNavTab)) {
      setActiveNavTab('dashboard');
    }
  }, [activeNavTab, tabWidgetConfig.customTabs]);

  const handleApplyWindowSize = useCallback(
    (patch: { windowWidth?: number; windowHeightRatio?: number }) => {
      const nextWidth = patch.windowWidth ?? windowWidth;
      const nextRatio = patch.windowHeightRatio ?? windowHeightRatio;
      setSettings((prev) => ({
        ...prev,
        windowWidth: nextWidth,
        windowHeightRatio: nextRatio,
      }));
      if (isElectron) {
        void window.electronAPI?.setWindowSize?.({
          width: nextWidth,
          heightRatio: nextRatio,
        });
      }
    },
    [isElectron, setSettings, windowHeightRatio, windowWidth]
  );

  const currentTabTitle = useMemo(() => {
    switch (activeNavTab) {
      case 'dashboard':
        return 'Dashboard';
      case 'calendar':
        return '학사일정';
      case 'attendance':
        return '복무·출결 현황';
      case 'tasks':
        return '공문·업무 마감';
      case 'timetable':
        return '학급 시간표';
      case 'students':
        return '학생 관리 (학생명렬표·명령표)';
      case 'neis':
        return '나이스·에듀파인 연동';
      case 'meals':
        return '급식 식단';
      default:
        return tabWidgetConfig.customTabs.find((t) => t.id === activeNavTab)?.label ?? '사용자 탭';
    }
  }, [activeNavTab, tabWidgetConfig.customTabs]);

  const focusHomeroomWidgets = useMemo<HomeroomWidgetId[] | undefined>(() => {
    if (activeNavTab === 'neis' || activeNavTab === 'students') return undefined;
    if (activeNavTab === 'dashboard') {
      const configured =
        tabWidgetConfig.homeroom.dashboard ?? DEFAULT_HOMEROOM_TAB_WIDGETS.dashboard;
      return configured.filter((id) => visibleWidgets[id]);
    }
    return tabWidgetConfig.homeroom[activeNavTab] ?? DEFAULT_HOMEROOM_TAB_WIDGETS[activeNavTab] ?? [];
  }, [activeNavTab, tabWidgetConfig.homeroom, visibleWidgets]);

  const focusAdminWidgets = useMemo<AdminWidgetId[] | undefined>(() => {
    if (activeNavTab === 'neis' || activeNavTab === 'students') return undefined;
    if (activeNavTab === 'dashboard') {
      const configured =
        tabWidgetConfig.admin.dashboard ?? DEFAULT_ADMIN_TAB_WIDGETS.dashboard;
      return configured.filter((id) => visibleWidgets[id]);
    }
    return tabWidgetConfig.admin[activeNavTab] ?? DEFAULT_ADMIN_TAB_WIDGETS[activeNavTab] ?? [];
  }, [activeNavTab, tabWidgetConfig.admin, visibleWidgets]);

  // Active tab's column count & 2D column layout (Homeroom)
  const activeHomeroomTabColCount = useMemo<DashboardColumnCount>(() => {
    const saved = tabLayouts.homeroom?.[activeNavTab]?.colCount;
    if (saved === 1 || saved === 2 || saved === 3 || saved === 4) return saved;
    return activeNavTab === 'dashboard' ? homeroomColCount : 2;
  }, [activeNavTab, homeroomColCount, tabLayouts.homeroom]);

  const defaultHomeroomColsForActiveTab = useMemo<HomeroomWidgetId[][]>(() => {
    const colCount = activeHomeroomTabColCount;
    if (activeNavTab === 'dashboard') {
      return redistributeLayoutColumns(DEFAULT_HOMEROOM_LAYOUT, DEFAULT_HOMEROOM_LAYOUT, colCount, false);
    }
    const list = focusHomeroomWidgets ?? DEFAULT_HOMEROOM_TAB_WIDGETS[activeNavTab] ?? [];
    const cols: HomeroomWidgetId[][] = Array.from({ length: colCount }, () => []);
    list.forEach((id, idx) => {
      cols[idx % colCount].push(id);
    });
    return cols;
  }, [activeHomeroomTabColCount, activeNavTab, focusHomeroomWidgets]);

  const activeHomeroomTabLayout = useMemo<HomeroomWidgetId[][]>(() => {
    const colCount = activeHomeroomTabColCount;
    const savedCols =
      tabLayouts.homeroom?.[activeNavTab]?.columns ??
      (activeNavTab === 'dashboard' ? homeroomLayout : undefined);
    const allowedSet = new Set<HomeroomWidgetId>(
      focusHomeroomWidgets ?? DEFAULT_HOMEROOM_LAYOUT.flat()
    );
    const result: HomeroomWidgetId[][] = Array.from({ length: colCount }, () => []);
    const placed = new Set<HomeroomWidgetId>();

    if (Array.isArray(savedCols) && savedCols.length > 0) {
      for (let i = 0; i < savedCols.length; i++) {
        const targetCol = Math.min(i, colCount - 1);
        for (const rawId of savedCols[i] ?? []) {
          const id = rawId as HomeroomWidgetId;
          if (allowedSet.has(id) && !placed.has(id)) {
            placed.add(id);
            result[targetCol].push(id);
          }
        }
      }
      for (const id of allowedSet) {
        if (!placed.has(id)) {
          placed.add(id);
          let shortest = 0;
          for (let c = 1; c < colCount; c++) {
            if (result[c].length < result[shortest].length) shortest = c;
          }
          result[shortest].push(id);
        }
      }
      return result;
    }

    return defaultHomeroomColsForActiveTab;
  }, [
    activeHomeroomTabColCount,
    activeNavTab,
    defaultHomeroomColsForActiveTab,
    focusHomeroomWidgets,
    homeroomLayout,
    tabLayouts.homeroom,
  ]);

  // Active tab's column count & 2D column layout (Admin: index 0 = 상단 전체 열, index 1..colCount = 하단 열)
  const activeAdminTabColCount = useMemo<DashboardColumnCount>(() => {
    const saved = tabLayouts.admin?.[activeNavTab]?.colCount;
    if (saved === 1 || saved === 2 || saved === 3 || saved === 4) return saved;
    return activeNavTab === 'dashboard' ? adminColCount : 2;
  }, [activeNavTab, adminColCount, tabLayouts.admin]);

  const defaultAdminColsForActiveTab = useMemo<AdminWidgetId[][]>(() => {
    const colCount = activeAdminTabColCount;
    if (activeNavTab === 'dashboard') {
      return redistributeLayoutColumns(DEFAULT_ADMIN_LAYOUT, DEFAULT_ADMIN_LAYOUT, colCount, true);
    }
    const list = focusAdminWidgets ?? DEFAULT_ADMIN_TAB_WIDGETS[activeNavTab] ?? [];
    const top = list.filter((id) => id === 'adminKpi');
    const rest = list.filter((id) => id !== 'adminKpi');
    const bottom: AdminWidgetId[][] = Array.from({ length: colCount }, () => []);
    rest.forEach((id, idx) => {
      bottom[idx % colCount].push(id);
    });
    return [top, ...bottom];
  }, [activeAdminTabColCount, activeNavTab, focusAdminWidgets]);

  const activeAdminTabLayout = useMemo<AdminWidgetId[][]>(() => {
    const colCount = activeAdminTabColCount;
    const laneCount = colCount + 1;
    const savedCols =
      tabLayouts.admin?.[activeNavTab]?.columns ??
      (activeNavTab === 'dashboard' ? adminLayout : undefined);
    const allowedSet = new Set<AdminWidgetId>(
      focusAdminWidgets ?? DEFAULT_ADMIN_LAYOUT.flat()
    );
    const result: AdminWidgetId[][] = Array.from({ length: laneCount }, () => []);
    const placed = new Set<AdminWidgetId>();

    if (Array.isArray(savedCols) && savedCols.length > 0) {
      for (let i = 0; i < savedCols.length; i++) {
        const targetLane = Math.min(i, laneCount - 1);
        for (const rawId of savedCols[i] ?? []) {
          const id = rawId as AdminWidgetId;
          if (allowedSet.has(id) && !placed.has(id)) {
            placed.add(id);
            result[targetLane].push(id);
          }
        }
      }
      for (const id of allowedSet) {
        if (!placed.has(id)) {
          placed.add(id);
          let shortest = 1;
          for (let c = 2; c < laneCount; c++) {
            if (result[c].length < result[shortest].length) shortest = c;
          }
          result[shortest].push(id);
        }
      }
      return result;
    }

    return defaultAdminColsForActiveTab;
  }, [
    activeAdminTabColCount,
    activeNavTab,
    adminLayout,
    defaultAdminColsForActiveTab,
    focusAdminWidgets,
    tabLayouts.admin,
  ]);

  const handleChangeHomeroomColCount = useCallback(
    (nextCount: DashboardColumnCount) => {
      const redistributed = redistributeLayoutColumns(
        activeHomeroomTabLayout,
        defaultHomeroomColsForActiveTab,
        nextCount,
        false
      );
      setTabLayouts((prev) => ({
        ...prev,
        homeroom: {
          ...prev.homeroom,
          [activeNavTab]: {
            colCount: nextCount,
            columns: redistributed,
          },
        },
      }));
      if (activeNavTab === 'dashboard') {
        setHomeroomColCount(nextCount);
        setHomeroomLayout(redistributed);
      }
    },
    [
      activeHomeroomTabLayout,
      activeNavTab,
      defaultHomeroomColsForActiveTab,
      setHomeroomColCount,
      setHomeroomLayout,
      setTabLayouts,
    ]
  );

  const handleChangeAdminColCount = useCallback(
    (nextCount: DashboardColumnCount) => {
      const redistributed = redistributeLayoutColumns(
        activeAdminTabLayout,
        defaultAdminColsForActiveTab,
        nextCount,
        true
      );
      setTabLayouts((prev) => ({
        ...prev,
        admin: {
          ...prev.admin,
          [activeNavTab]: {
            colCount: nextCount,
            columns: redistributed,
          },
        },
      }));
      if (activeNavTab === 'dashboard') {
        setAdminColCount(nextCount);
        setAdminLayout(redistributed);
      }
    },
    [
      activeAdminTabLayout,
      activeNavTab,
      defaultAdminColsForActiveTab,
      setAdminColCount,
      setAdminLayout,
      setTabLayouts,
    ]
  );

  const handleChangeHomeroomTabLayoutColumns = useCallback(
    (nextCols: HomeroomWidgetId[][]) => {
      setTabLayouts((prev) => ({
        ...prev,
        homeroom: {
          ...prev.homeroom,
          [activeNavTab]: {
            colCount: activeHomeroomTabColCount,
            columns: nextCols,
          },
        },
      }));
      const maxLen = Math.max(0, ...nextCols.map((c) => c.length));
      const interleaved: HomeroomWidgetId[] = [];
      for (let r = 0; r < maxLen; r++) {
        for (let c = 0; c < nextCols.length; c++) {
          const item = nextCols[c]?.[r];
          if (item && !interleaved.includes(item)) {
            interleaved.push(item);
          }
        }
      }
      updateSettings({
        tabWidgetConfig: {
          ...tabWidgetConfig,
          homeroom: {
            ...tabWidgetConfig.homeroom,
            [activeNavTab]: interleaved,
          },
        },
      });
      if (activeNavTab === 'dashboard') {
        setHomeroomLayout(nextCols);
      }
    },
    [
      activeHomeroomTabColCount,
      activeNavTab,
      setHomeroomLayout,
      setTabLayouts,
      tabWidgetConfig,
      updateSettings,
    ]
  );

  const handleResetHomeroomTabLayout = useCallback(() => {
    const defList = DEFAULT_HOMEROOM_TAB_WIDGETS[activeNavTab] ?? [];
    const defColCount: DashboardColumnCount = activeNavTab === 'dashboard' ? 3 : 2;
    const defCols: HomeroomWidgetId[][] =
      activeNavTab === 'dashboard'
        ? DEFAULT_HOMEROOM_LAYOUT
        : (() => {
            const cols: HomeroomWidgetId[][] = Array.from({ length: defColCount }, () => []);
            defList.forEach((id, idx) => {
              cols[idx % defColCount].push(id);
            });
            return cols;
          })();
    setTabLayouts((prev) => ({
      ...prev,
      homeroom: {
        ...prev.homeroom,
        [activeNavTab]: {
          colCount: defColCount,
          columns: defCols,
        },
      },
    }));
    updateSettings({
      tabWidgetConfig: {
        ...tabWidgetConfig,
        homeroom: {
          ...tabWidgetConfig.homeroom,
          [activeNavTab]: [...defList],
        },
      },
    });
    if (activeNavTab === 'dashboard') {
      setHomeroomColCount(3);
      setHomeroomLayout(DEFAULT_HOMEROOM_LAYOUT);
    }
    setShortcutToast(`[${currentTabTitle}] 기본 위젯 배치로 복원되었습니다.`);
  }, [
    activeNavTab,
    currentTabTitle,
    setHomeroomColCount,
    setHomeroomLayout,
    setTabLayouts,
    tabWidgetConfig,
    updateSettings,
  ]);

  const handleChangeAdminTabLayoutColumns = useCallback(
    (nextCols: AdminWidgetId[][]) => {
      setTabLayouts((prev) => ({
        ...prev,
        admin: {
          ...prev.admin,
          [activeNavTab]: {
            colCount: activeAdminTabColCount,
            columns: nextCols,
          },
        },
      }));
      const topRow = nextCols[0] ?? [];
      const bottomCols = nextCols.slice(1);
      const maxLen = Math.max(0, ...bottomCols.map((c) => c.length));
      const interleaved: AdminWidgetId[] = [...topRow];
      for (let r = 0; r < maxLen; r++) {
        for (let c = 0; c < bottomCols.length; c++) {
          const item = bottomCols[c]?.[r];
          if (item && !interleaved.includes(item)) {
            interleaved.push(item);
          }
        }
      }
      updateSettings({
        tabWidgetConfig: {
          ...tabWidgetConfig,
          admin: {
            ...tabWidgetConfig.admin,
            [activeNavTab]: interleaved,
          },
        },
      });
      if (activeNavTab === 'dashboard') {
        setAdminLayout(nextCols);
      }
    },
    [
      activeAdminTabColCount,
      activeNavTab,
      setAdminLayout,
      setTabLayouts,
      tabWidgetConfig,
      updateSettings,
    ]
  );

  const handleResetAdminTabLayout = useCallback(() => {
    const defList = DEFAULT_ADMIN_TAB_WIDGETS[activeNavTab] ?? [];
    const defColCount: DashboardColumnCount = activeNavTab === 'dashboard' ? 3 : 2;
    const defCols: AdminWidgetId[][] =
      activeNavTab === 'dashboard'
        ? DEFAULT_ADMIN_LAYOUT
        : (() => {
            const top = defList.filter((id) => id === 'adminKpi');
            const rest = defList.filter((id) => id !== 'adminKpi');
            const bottom: AdminWidgetId[][] = Array.from({ length: defColCount }, () => []);
            rest.forEach((id, idx) => {
              bottom[idx % defColCount].push(id);
            });
            return [top, ...bottom];
          })();
    setTabLayouts((prev) => ({
      ...prev,
      admin: {
        ...prev.admin,
        [activeNavTab]: {
          colCount: defColCount,
          columns: defCols,
        },
      },
    }));
    updateSettings({
      tabWidgetConfig: {
        ...tabWidgetConfig,
        admin: {
          ...tabWidgetConfig.admin,
          [activeNavTab]: [...defList],
        },
      },
    });
    if (activeNavTab === 'dashboard') {
      setAdminColCount(3);
      setAdminLayout(DEFAULT_ADMIN_LAYOUT);
    }
    setShortcutToast(`[${currentTabTitle}] 기본 위젯 배치로 복원되었습니다.`);
  }, [
    activeNavTab,
    currentTabTitle,
    setAdminColCount,
    setAdminLayout,
    setTabLayouts,
    tabWidgetConfig,
    updateSettings,
  ]);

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
          className={`w-[40px] h-[168px] flex flex-col items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white shadow-lg transition-colors cursor-pointer select-none ${
            settings.dockSide === 'left'
              ? 'rounded-r-2xl border-y border-r border-blue-400/50'
              : 'rounded-l-2xl border-y border-l border-blue-400/50'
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
          <div className="w-full h-full bg-gradient-to-br from-slate-200 via-slate-100 to-blue-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-800" />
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
              로 에듀데스크를 열 수 있습니다.
            </span>
            <button
              type="button"
              onClick={() => setWidgetExpanded(true)}
              className="px-3 py-1 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 whitespace-nowrap"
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
              aria-label="왼쪽 끝에서 에듀데스크 열기"
              className={`group flex flex-col items-center justify-center gap-2 py-5 px-2.5 bg-blue-600 hover:bg-blue-700 text-white shadow-xl rounded-r-2xl transition-all duration-300 ease-out ${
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
              aria-label="오른쪽 끝에서 에듀데스크 열기"
              className={`group flex flex-col items-center justify-center gap-2 py-5 px-2.5 bg-blue-600 hover:bg-blue-700 text-white shadow-xl rounded-l-2xl transition-all duration-300 ease-out ${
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

      {/* MAIN EDUDESK SHELL (Monitor-edge docked window in Electron + crisp SaaS desk hub) */}
      <main
        style={
          !isElectron && !clockOnlyMode
            ? { maxWidth: `${windowWidth}px` }
            : undefined
        }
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
                clockOnlyMode ? 'max-w-[340px]' : ''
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
          className={`flex flex-col overflow-hidden transition-colors border border-slate-200/90 dark:border-slate-800 shadow-2xl ${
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
              ? 'bg-[var(--edudesk-canvas)]/95 dark:bg-slate-950/92 backdrop-blur-xl'
              : 'bg-[var(--edudesk-canvas)] dark:bg-slate-950'
          }`}
        >
          {!clockOnlyMode && (
          <header
            className={`h-15 px-4 sm:px-5 bg-white dark:bg-slate-900 border-b border-slate-200/90 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 ${
              isElectron ? 'electron-drag' : ''
            }`}
          >
            {/* Left Cluster: Mobile drawer button + Brand Emblem + Academic Year & School Subtitle */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                aria-label="메뉴 열기"
                className="electron-no-drag md:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveNavTab('dashboard');
                  setCustomBoardView(false);
                }}
                className="electron-no-drag flex items-center gap-2.5 text-left shrink-0 group"
              >
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    className="w-5 h-5"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="4" width="18" height="12" rx="2" />
                    <path d="M7 9h6" />
                    <path d="M7 12h4" />
                    <path d="M8 20h8" />
                    <path d="M12 16v4" />
                  </svg>
                </div>
                <div className="leading-tight">
                  <div className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    에듀데스크
                  </div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    EduDesk
                  </div>
                </div>
              </button>

              <div className="hidden lg:flex items-center gap-2.5 pl-3 ml-1 border-l border-slate-200 dark:border-slate-800 min-w-0">
                <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[11px] font-semibold whitespace-nowrap shrink-0 tabular-nums">
                  {settings.schoolYear}학년도
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                  {neisConfig.schoolName && neisConfig.schoolName !== '학교를 선택하세요'
                    ? `${neisConfig.schoolName} · 오늘의 학사·업무 허브`
                    : '선생님의 책상 위, 오늘의 학사·업무 허브'}
                </span>
              </div>
            </div>

            {/* Right Cluster: Notifications, Weather, Search, Account, Compact Window Controls */}
            <div className="electron-no-drag flex items-center gap-2 shrink-0 ml-auto">
              {/* Notification Bell */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setShowNotifications((v) => !v)}
                  title="오늘의 알림 및 마감 확인"
                  aria-label="알림 보기"
                  className="relative p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  <Bell className="w-4 h-4" />
                  {notifications.length > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900"
                    />
                  )}
                </button>

                {showNotifications && (
                  <div className="absolute right-0 top-11 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3 z-50">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        오늘의 알림 ({notifications.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowNotifications(false)}
                        className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        닫기
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-400">
                        오늘 확인해야 할 긴급 알림이 없습니다.
                      </p>
                    ) : (
                      <ul className="space-y-1.5 max-h-60 overflow-y-auto">
                        {notifications.map((n) => (
                          <li key={n.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveNavTab(n.tab);
                                setShowNotifications(false);
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors"
                            >
                              <div className="flex items-center gap-1.5">
                                {n.urgent && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                                )}
                                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                  {n.title}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {n.meta}
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Weather & Air Quality Chip */}
              <div className="relative hidden sm:block" ref={weatherRef}>
                <button
                  type="button"
                  onClick={() => setShowWeatherMenu((v) => !v)}
                  title="기상·미세먼지 지역 변경 및 야외활동 기준"
                  className="flex items-center gap-2 px-2.5 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors"
                >
                  <Sun className="w-5 h-5 text-amber-400 shrink-0" />
                  <div className="leading-tight whitespace-nowrap">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                      {weather ? `${regionShortLabel} ${weather.temperature}°C` : regionShortLabel}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {weather && airEval ? (
                        <>
                          {weather.weatherLabel} | 미세먼지{' '}
                          <span
                            className={
                              airEval.outdoorStatus === 'indoor'
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : airEval.outdoorStatus === 'caution'
                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                : 'text-blue-600 dark:text-blue-400 font-semibold'
                            }
                          >
                            {airEval.pm10Grade}
                          </span>
                        </>
                      ) : weatherLoading ? (
                        '불러오는 중…'
                      ) : (
                        '기상 정보 확인'
                      )}
                    </div>
                  </div>
                </button>

                {showWeatherMenu && (
                  <div className="absolute right-0 top-11 w-68 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3.5 z-50 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        실시간 기상 · 대기질
                      </span>
                      <button
                        type="button"
                        onClick={refreshWeather}
                        className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <RefreshCw className="w-3 h-3" />
                        새로고침
                      </button>
                    </div>
                    <select
                      aria-label="지역 선택"
                      value={settings.regionId}
                      onChange={(e) => updateSettings({ regionId: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-xs"
                    >
                      {KOREAN_REGIONS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                    {weather && airEval && (
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 space-y-1 tabular-nums">
                        <div className="text-slate-700 dark:text-slate-300">
                          PM10 {weather.pm10} ({airEval.pm10Grade}) · PM2.5 {weather.pm25}
                        </div>
                        <div
                          className={`font-semibold ${
                            airEval.outdoorStatus === 'indoor'
                              ? 'text-rose-600 dark:text-rose-400'
                              : airEval.outdoorStatus === 'caution'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {airEval.outdoorText}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Search Bar */}
              <div className="relative hidden md:flex items-center">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (activeNavTab !== 'dashboard') {
                      setActiveNavTab('dashboard');
                      setCustomBoardView(false);
                    }
                  }}
                  placeholder="Search"
                  aria-label="대시보드 검색"
                  className="w-36 lg:w-48 pl-8 pr-7 py-1.5 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/70 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="검색어 지우기"
                    className="absolute right-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* User / Teacher Profile Chip */}
              <button
                type="button"
                disabled={cloudAuthLoading && !cloudUser}
                onClick={() => {
                  if (cloudUser) {
                    setShowWindowControls(true);
                  } else {
                    void signInWithGoogle();
                  }
                }}
                title={
                  cloudUser
                    ? `${cloudUser.email ?? 'Google 계정'} · 클릭하여 설정 열기`
                    : 'Google 계정으로 로그인하여 클라우드 동기화'
                }
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left shrink-0 disabled:opacity-50"
              >
                <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-300 shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="hidden sm:block leading-tight whitespace-nowrap">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {cloudUser
                      ? `${cloudUser.displayName || '교사'} 선생님`
                      : '로그인'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {roleBadgeText}
                  </div>
                </div>
              </button>

              {/* Compact Utility Controls (Window Resize, Layout Edit, Electron Dock/Pin/Tray/Quit, Sidebar Collapse) */}
              <div className="flex items-center gap-1 pl-1.5 border-l border-slate-200/80 dark:border-slate-800 shrink-0">
                {/* Dashboard Window Resize Popover */}
                <div className="relative" ref={windowSizeRef}>
                  <button
                    type="button"
                    onClick={() => setShowWindowSizeMenu((v) => !v)}
                    title={`대시보드 창 크기 조절 (${windowWidth}px · 높이 ${Math.round(windowHeightRatio * 100)}%)`}
                    aria-label="대시보드 창 크기 조절"
                    className={`p-1.5 rounded-lg border shrink-0 transition-colors ${
                      showWindowSizeMenu
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Scaling className="w-3.5 h-3.5" />
                  </button>

                  {showWindowSizeMenu && (
                    <div className="absolute right-0 top-10 w-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-4 z-50 space-y-3.5 text-xs">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          대시보드 창 크기 조절
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setDraftWindowWidth(1360);
                            setDraftWindowHeightRatio(0.98);
                          }}
                          className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          기본값 선택
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                          <span>가로 폭</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                            {draftWindowWidth}px
                            {draftWindowWidth !== windowWidth && (
                              <span className="ml-1 text-[10px] text-blue-600 dark:text-blue-400">
                                (현재 {windowWidth}px)
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {[
                            { label: '슬림', w: 880 },
                            { label: '표준', w: 1180 },
                            { label: '와이드', w: 1360 },
                            { label: '최대폭', w: 1600 },
                          ].map((preset) => (
                            <button
                              key={preset.w}
                              type="button"
                              onClick={() => setDraftWindowWidth(preset.w)}
                              className={`py-1.5 px-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                                Math.abs(draftWindowWidth - preset.w) <= 30
                                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="range"
                          aria-label="대시보드 가로 폭 슬라이더"
                          min={720}
                          max={1680}
                          step={20}
                          value={draftWindowWidth}
                          onChange={(e) => setDraftWindowWidth(Number(e.target.value))}
                          className="w-full accent-blue-600 cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                          <span>세로 높이 비율</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                            {Math.round(draftWindowHeightRatio * 100)}%
                            {Math.abs(draftWindowHeightRatio - windowHeightRatio) >= 0.01 && (
                              <span className="ml-1 text-[10px] text-blue-600 dark:text-blue-400">
                                (현재 {Math.round(windowHeightRatio * 100)}%)
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[
                            { label: '컴팩트 (75%)', r: 0.75 },
                            { label: '표준 (90%)', r: 0.9 },
                            { label: '전체 (98%)', r: 0.98 },
                          ].map((preset) => (
                            <button
                              key={preset.r}
                              type="button"
                              onClick={() => setDraftWindowHeightRatio(preset.r)}
                              className={`py-1.5 px-1.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                Math.abs(draftWindowHeightRatio - preset.r) < 0.03
                                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="range"
                          aria-label="대시보드 세로 높이 비율 슬라이더"
                          min={60}
                          max={100}
                          step={2}
                          value={Math.round(draftWindowHeightRatio * 100)}
                          onChange={(e) => setDraftWindowHeightRatio(Number(e.target.value) / 100)}
                          className="w-full accent-blue-600 cursor-pointer"
                        />
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDraftWindowWidth(windowWidth);
                            setDraftWindowHeightRatio(windowHeightRatio);
                            setShowWindowSizeMenu(false);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          취소
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleApplyWindowSize({
                              windowWidth: draftWindowWidth,
                              windowHeightRatio: draftWindowHeightRatio,
                            });
                            setShowWindowSizeMenu(false);
                            setShortcutToast(
                              `창 크기 적용 완료 (${draftWindowWidth}px · 높이 ${Math.round(draftWindowHeightRatio * 100)}%)`
                            );
                          }}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shadow-xs transition-colors"
                        >
                          <Check className="w-3.5 h-3.5" />
                          적용
                        </button>
                      </div>
                    </div>
                  )}
                </div>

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
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors"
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
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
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
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 shrink-0 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={collapseToTab}
                  title={`${settings.dockSide === 'left' ? '왼쪽' : '오른쪽'} 가장자리 탭으로 접기 (${settings.shortcut})`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap shrink-0 transition-colors"
                >
                  {settings.dockSide === 'left' ? (
                    <>
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">사이드바 접기</span>
                    </>
                  ) : (
                    <>
                      <span className="hidden sm:inline">사이드바 접기</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </header>
          )}

          {/* MAIN WORKSPACE: Sidebar + Content Viewport OR Compact Clock-Only View */}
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
            <div
              style={
                !isElectron && windowHeightRatio < 0.95
                  ? { height: `${Math.round(windowHeightRatio * 84)}vh`, minHeight: '520px' }
                  : undefined
              }
              className={
                isElectron
                  ? 'flex flex-1 min-h-0 overflow-hidden'
                  : windowHeightRatio < 0.95
                  ? 'flex overflow-hidden'
                  : 'flex flex-1 min-h-[720px]'
              }
            >
              <EduDeskSidebar
                activeTab={activeNavTab}
                onSelectTab={(tab) => {
                  setActiveNavTab(tab);
                  setCustomBoardView(false);
                  setLayoutEditMode(false);
                }}
                customTabs={tabWidgetConfig.customTabs}
                onOpenSettings={() => setShowWindowControls(true)}
                settingsOpen={showWindowControls}
                role={settings.role}
                studentMenuLockEnabled={Boolean(settings.studentMenuLockEnabled)}
                studentMenuUnlocked={studentMenuUnlocked}
                privacyBlur={settings.privacyBlur}
                onTogglePrivacyBlur={() => updateSettings({ privacyBlur: !settings.privacyBlur })}
                onOpenTool={(tool) => setActiveTool(tool)}
                onToggleClockOnly={toggleClockOnlyMode}
                isElectron={isElectron}
                onOpenBlueprintModal={() => setShowBlueprintModal(true)}
                mobileOpen={mobileSidebarOpen}
                onCloseMobile={() => setMobileSidebarOpen(false)}
              />

              <div className="flex-1 min-w-0 bg-[var(--edudesk-canvas)] dark:bg-slate-950 p-4 sm:p-6 overflow-y-auto widget-scroll">
                {/* Workspace Subheader: Section Title + Date + Role Mode Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div className="flex items-center gap-3 min-w-0">
                    <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {currentTabTitle}
                    </h1>
                    {visibleWidgets.statusBar && (
                      <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 rounded-lg tabular-nums">
                        <span>{liveScheduleStatus.label}</span>
                        {remainingFormatted && <span>· {remainingFormatted} 남음</span>}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center flex-wrap gap-2.5 shrink-0">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                      {formatFullKoreanDate(now)}
                    </span>

                    {/* Teacher / Admin Mode Segmented Control */}
                    <div
                      role="group"
                      aria-label="대시보드 모드 전환"
                      className="inline-flex items-center p-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 shadow-2xs"
                    >
                      <button
                        type="button"
                        onClick={switchToHomeroom}
                        className={`px-3 py-1 rounded-[9px] text-xs font-semibold transition-colors whitespace-nowrap ${
                          settings.role === 'homeroom'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        교사 모드
                      </button>
                      <button
                        type="button"
                        onClick={requestSwitchToAdmin}
                        className={`px-3 py-1 rounded-[9px] text-xs font-semibold transition-colors whitespace-nowrap ${
                          settings.role === 'admin'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        관리자 모드
                      </button>
                    </div>

                    {activeNavTab !== 'neis' && activeNavTab !== 'students' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setLayoutEditMode((prev) => {
                              const next = !prev;
                              if (next && activeNavTab === 'dashboard') {
                                setCustomBoardView(true);
                              }
                              return next;
                            });
                          }}
                          title={
                            layoutEditMode
                              ? `${currentTabTitle} 배치 편집 완료`
                              : `${currentTabTitle} 메뉴 배치 편집`
                          }
                          aria-label={layoutEditMode ? '배치 편집 완료' : '배치 편집'}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                            layoutEditMode
                              ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                              : 'border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {layoutEditMode ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          )}
                          <span>{layoutEditMode ? '배치 편집 완료' : '배치 편집'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowWidgetManager(true)}
                          title={`${currentTabTitle} 탭에 넣을 위젯 추가·선택`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap"
                        >
                          <LayoutGrid className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span className="hidden sm:inline">이 탭 위젯 선택</span>
                        </button>
                      </>
                    )}

                    {activeNavTab === 'dashboard' && !layoutEditMode && (
                      <button
                        type="button"
                        onClick={() => setCustomBoardView((v) => !v)}
                        title={customBoardView ? '요약 대시보드 보기로 전환' : '상세 보드 보기'}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                          customBoardView
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                            : 'border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{customBoardView ? '요약 보기' : '상세 보드'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Role Security Gate & Tab Content */}
                {settings.role === 'admin' && (!adminSessionUnlocked || !adminPasscodeInitialized) ? (
                  <div className="min-h-[340px] flex items-center justify-center py-10">
                    <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-6 text-center space-y-4">
                      <div className="mx-auto w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-600 dark:text-blue-300">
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
                          className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                        >
                          암호 입력하여 접속
                        </button>
                        <button
                          type="button"
                          onClick={switchToHomeroom}
                          className="w-full py-2 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          교사 모드로 전환
                        </button>
                      </div>
                    </div>
                  </div>
                ) : activeNavTab === 'students' ? (
                  <StudentManagementHub
                    schoolName={neisConfig.schoolName}
                    grade={settings.grade}
                    classNm={settings.classNm}
                    students={students}
                    studentNotes={studentNotes}
                    lockEnabled={Boolean(settings.studentMenuLockEnabled)}
                    isUnlocked={studentMenuUnlocked}
                    onUnlock={() => {
                      setStudentMenuUnlocked(true);
                      setShortcutToast('학생 관리 메뉴 암호 잠금이 해제되었습니다.');
                    }}
                    onLock={() => {
                      setStudentMenuUnlocked(false);
                      setShortcutToast('학생 관리 메뉴를 다시 잠갔습니다.');
                    }}
                    onOpenSettings={() => setShowWindowControls(true)}
                    onSaveRoster={handleSaveStudentRoster}
                    onUpdateStudent={handleUpdateStudent}
                    onDeleteStudent={handleDeleteStudent}
                    onCycleAttendance={handleCycleAttendance}
                    onAddStudentNote={handleAddStudentNote}
                    onToggleNoteResolved={handleToggleNoteResolved}
                    onDeleteNote={handleDeleteNote}
                  />
                ) : activeNavTab === 'neis' ? (
                  <NeisIntegrationHub
                    neisConfig={neisConfig}
                    schoolYear={settings.schoolYear}
                    semester={settings.semester}
                    neisSynced={Boolean(settings.neisSynced)}
                    neisSyncedAt={settings.neisSyncedAt}
                    mealsRefreshing={mealsRefreshing}
                    onRefreshMeals={() => void refreshMeals()}
                    onOpenNeisModal={() => setShowNeisModal(true)}
                    onOpenSettings={() => setShowWindowControls(true)}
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
                    lastCloudSyncAt={lastCloudSyncAt}
                    schoolMemberCount={schoolMembers.length}
                    onSignInGoogle={() => void signInWithGoogle()}
                    onSignOutGoogle={() => void signOutUser()}
                    onBackupToCloud={() => void handleBackupToCloud()}
                    onRestoreFromCloud={() => void handleRestoreFromCloud()}
                    portals={portals}
                    onUpdatePortals={setPortals}
                    onResetPortals={() => setPortals(INITIAL_PORTALS)}
                  />
                ) : activeNavTab === 'dashboard' && !customBoardView && !layoutEditMode ? (
                  <EduDeskOverview
                    role={settings.role}
                    teacherType={settings.teacherType}
                    grade={settings.grade}
                    classNm={settings.classNm}
                    specialistSubject={settings.specialistSubject}
                    now={now}
                    events={events}
                    staffLeaves={staffLeaves}
                    students={students}
                    tasks={tasks}
                    weeklyTimetable={activeWeeklyTimetable}
                    todayWeekday={todayWeekday}
                    activePeriod={liveScheduleStatus.periodNumber ?? settings.simulatedPeriod}
                    onSelectActivePeriod={(p) => updateSettings({ simulatedPeriod: p })}
                    meal={meal}
                    weeklyMeals={weeklyMeals}
                    dailySchedule={dailySchedule}
                    visitors={visitors}
                    weather={weather}
                    boardPosts={schoolBoardPosts}
                    portals={portals}
                    privacyBlur={settings.privacyBlur}
                    hasSchoolConfigured={Boolean(
                      neisConfig.officeCode.trim() && neisConfig.schoolCode.trim()
                    )}
                    searchQuery={searchQuery}
                    visibleWidgets={visibleWidgets}
                    dashboardWidgetIds={
                      settings.role === 'homeroom'
                        ? tabWidgetConfig.homeroom.dashboard
                        : tabWidgetConfig.admin.dashboard
                    }
                    onToggleTask={handleToggleTask}
                    onAddTask={handleAddTask}
                    onAddEvent={handleAddEvent}
                    onDeleteEvent={handleDeleteEvent}
                    onNavigateTab={(tab) => {
                      setActiveNavTab(tab);
                      setCustomBoardView(false);
                    }}
                    onOpenNeisModal={() => setShowNeisModal(true)}
                    onOpenWidgetManager={() => setShowWidgetManager(true)}
                    onOpenTool={(tool) => setActiveTool(tool)}
                    onToggleClockOnly={toggleClockOnlyMode}
                    clockPrefs={clockPrefs}
                    onUpdateClockPrefs={updateClockPrefs}
                    neisConfig={neisConfig}
                    schoolYear={settings.schoolYear}
                    semester={settings.semester}
                  />
                ) : settings.role === 'homeroom' ? (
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
                    onAddEventsBatch={handleAddEventsBatch}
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
                    onUpdateTaskDueDate={handleUpdateTaskDueDate}
                    onDeleteTask={handleDeleteTask}
                    meal={meal}
                    weeklyMeals={weeklyMeals}
                    mealsRefreshing={mealsRefreshing}
                    onRefreshMeals={() => void refreshMeals()}
                    hasSchoolConfigured={Boolean(
                      neisConfig.officeCode.trim() && neisConfig.schoolCode.trim()
                    )}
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
                    layoutColumns={activeHomeroomTabLayout}
                    columnCount={activeHomeroomTabColCount}
                    layoutEditMode={layoutEditMode}
                    onChangeColumnCount={handleChangeHomeroomColCount}
                    onChangeLayoutColumns={handleChangeHomeroomTabLayoutColumns}
                    onResetLayout={handleResetHomeroomTabLayout}
                    onExitLayoutEditMode={() => setLayoutEditMode(false)}
                    focusWidgetIds={focusHomeroomWidgets}
                  />
                ) : (
                  <AdminDashboard
                    schoolName={neisConfig.schoolName}
                    schoolPhone={neisConfig.phone}
                    neisConfig={neisConfig}
                    schoolYear={settings.schoolYear}
                    semester={settings.semester}
                    activePeriod={liveScheduleStatus.periodNumber ?? settings.simulatedPeriod}
                    events={events}
                    onAddEvent={handleAddEvent}
                    onAddEventsBatch={handleAddEventsBatch}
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
                    layoutColumns={activeAdminTabLayout}
                    columnCount={activeAdminTabColCount}
                    layoutEditMode={layoutEditMode}
                    onChangeColumnCount={handleChangeAdminColCount}
                    onChangeLayoutColumns={handleChangeAdminTabLayoutColumns}
                    onResetLayout={handleResetAdminTabLayout}
                    onExitLayoutEditMode={() => setLayoutEditMode(false)}
                    focusWidgetIds={focusAdminWidgets}
                  />
                )}
              </div>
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
            className="font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 whitespace-nowrap"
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
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <span className="w-2 h-2 rounded-xs bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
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
                <span className="font-medium text-blue-600 dark:text-blue-400">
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
                <Timer className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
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
                <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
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
        schoolYear={settings.schoolYear}
        semester={settings.semester}
        onSaveConfig={setNeisConfig}
        onUpdateGradeClass={(nextGrade, nextClassNm) =>
          updateSettings({ grade: nextGrade, classNm: nextClassNm })
        }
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
        onOpenWidgetManager={() => {
          setShowWindowControls(false);
          setShowWidgetManager(true);
        }}
      />

      <WidgetTabManagerModal
        open={showWidgetManager}
        onClose={() => setShowWidgetManager(false)}
        activeRole={settings.role}
        activeNavTab={activeNavTab}
        visibleWidgets={visibleWidgets}
        tabWidgetConfig={tabWidgetConfig}
        onApplyConfig={({ visibleWidgets: nextVis, tabWidgetConfig: nextTabCfg, navigateToTab }) => {
          updateSettings({
            visibleWidgets: nextVis,
            tabWidgetConfig: nextTabCfg,
          });
          if (navigateToTab) {
            setActiveNavTab(navigateToTab);
            setCustomBoardView(false);
            setLayoutEditMode(false);
          }
          setShortcutToast('대시보드 위젯 및 탭 구성이 적용되었습니다.');
        }}
      />

      {externalBrowserAuthWaiting && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="외부 브라우저 Google 로그인 대기"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  기본 웹 브라우저에서 Google 로그인 진행 중
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Google 보안 정책에 따라 안전한 기본 브라우저(Chrome·Edge 등)에서 로그인 창을 열었습니다.
                  브라우저에서 계정을 선택하면 에듀데스크 앱에 자동으로 로그인이 완료됩니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setManualAuthCodeInput('');
                  setShowManualCodeField(false);
                  cancelExternalBrowserAuth();
                }}
                aria-label="로그인 대기 닫기"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {cloudAuthError && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {cloudAuthError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="flex-1 py-2.5 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
              >
                브라우저 로그인 창 다시 열기
              </button>
              <button
                type="button"
                onClick={() => setShowManualCodeField((v) => !v)}
                className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                인증 코드 직접 입력
              </button>
            </div>

            {showManualCodeField && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  학교 방화벽 등으로 자동 전달이 차단된 경우, 브라우저 화면에 표시된 인증 코드를 복사해 아래에 붙여넣어 주세요.
                </p>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={manualAuthCodeInput}
                    onChange={(e) => setManualAuthCodeInput(e.target.value)}
                    placeholder="브라우저의 인증 코드 붙여넣기"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void signInWithManualAuthCode(manualAuthCodeInput).then(() => {
                        setManualAuthCodeInput('');
                        setShowManualCodeField(false);
                      });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors shrink-0"
                  >
                    코드 적용
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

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
