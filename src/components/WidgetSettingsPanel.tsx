import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Maximize2,
  Monitor,
  Moon,
  PanelLeft,
  PanelRight,
  Phone,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  Sun,
  Unlink,
  Unlock,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  DASHBOARD_THEMES,
  DEFAULT_DASHBOARD_VISIBILITY,
  EDUCATION_OFFICES,
  GYEONGNAM_REGION_GROUPS,
  SPECIALIST_SUBJECTS,
} from '../data/initialData';
import {
  getStudentMenuPasscodeStatus,
  setStudentMenuPasscode,
} from '../services/adminAuth';
import {
  fetchNeisClassStructure,
  fetchNeisTodayMeal,
  fetchNeisWeekMeals,
  fetchNeisWeekSchedule,
  fetchNeisWeekTimetable,
  loadGyeongnamElementarySchools,
  searchNeisSchools,
} from '../services/environmentApi';
import type {
  CalendarEvent,
  DashboardThemeId,
  DashboardVisibility,
  MealInfo,
  NeisConfig,
  NeisSchoolSearchResult,
  SchoolMemberAssignment,
  ThemeMode,
  WeeklyMealDay,
  WeeklyTimetable,
  WidgetSettings,
} from '../types/widget';

interface WidgetSettingsPanelProps {
  open: boolean;
  onClose: () => void;
  settings: WidgetSettings;
  neisConfig: NeisConfig;
  onUpdateSettings: (patch: Partial<WidgetSettings>) => void;
  onSpecialistSubjectChange: (subject: string) => void;
  onSaveNeisConfig: (cfg: NeisConfig) => void;
  onSyncComplete: (result: {
    meal?: MealInfo | null;
    weeklyMeals?: WeeklyMealDay[];
    weeklyTimetable?: WeeklyTimetable | null;
    events?: CalendarEvent[];
  }) => void;
  cloudUser: { uid: string; displayName: string | null; email: string | null } | null;
  cloudAuthLoading: boolean;
  cloudSyncing: boolean;
  cloudSyncMessage: string | null;
  cloudError: string | null;
  assignmentLabel?: string;
  lastCloudSyncAt?: string | null;
  schoolMembers?: SchoolMemberAssignment[];
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onBackupToCloud: () => void;
  onRestoreFromCloud: () => void;
  adminPasscodeInitialized?: boolean;
  onRequestAdminRole: () => void;
  onSwitchToHomeroom: () => void;
  onOpenAdminPasswordChange: () => void;
  onOpenWidgetManager: () => void;
  onLockStudentMenu?: () => void;
}

type SectionKey = 'cloud' | 'school' | 'profile' | 'visibility' | 'theme' | 'privacy' | 'window';

const HOMEROOM_WIDGET_ITEMS: Array<{ key: keyof DashboardVisibility; label: string; desc: string }> = [
  { key: 'statusBar', label: '상단 날짜 · 교시 · 날씨 바', desc: '현재 교시 카운트다운 및 기온·미세먼지' },
  { key: 'clock', label: '시계 (아날로그 · 디지털)', desc: '아날로그·디지털 각 5종 테마 시계' },
  { key: 'timetable', label: '주간 시간표 (월~금)', desc: '컴팩트 1~6교시 격자 및 교과 변경' },
  { key: 'dailySchedule', label: '일과 운영표 (시정표)', desc: '1~6학년 학급자율·1~6교시·점심 시정' },
  { key: 'miniTools', label: '수업 보조 미니 도구', desc: '타이머·뽑기·자리배치·신호등·알림장' },
  { key: 'todaySchedule', label: '오늘의 일정 위젯', desc: '오늘 학사일정·중점사항·마감 할 일·내일 예정 요약' },
  { key: 'schedule', label: '학사일정 및 D-Day', desc: '오늘·이번 주 학교 행사 및 회의' },
  { key: 'board', label: '교직원 공유 게시판', desc: '같은 학교 교직원 실시간 공지·협조·자료 공유' },
  { key: 'meal', label: '오늘의 식단 · 알레르기 표', desc: '오늘 급식 식단·주의 학생·1~19번 표' },
  { key: 'weeklyMeal', label: '금주의 식단 (월~금)', desc: '월~금 5일 주간 급식 식단표' },
  { key: 'attendanceNotes', label: '출결 및 학생 특이사항', desc: '출결 현황·보건·투약·하교 변경 메모' },
  { key: 'tasks', label: '담임 할 일 체크리스트', desc: '개인 업무 및 마감 관리' },
  { key: 'portals', label: '주요 업무 포털', desc: 'NEIS·K-에듀파인·하이클래스 바로가기' },
];

const ADMIN_WIDGET_ITEMS: Array<{ key: keyof DashboardVisibility; label: string; desc: string }> = [
  { key: 'statusBar', label: '상단 날짜 · 교시 · 날씨 바', desc: '현재 교시 및 기온·미세먼지 상태' },
  { key: 'adminKpi', label: '상단 핵심 운영 지표 (KPI)', desc: '복무·보결·미세먼지·방문객 요약 4종' },
  { key: 'clock', label: '시계 (아날로그 · 디지털)', desc: '아날로그·디지털 각 5종 테마 시계' },
  { key: 'dailySchedule', label: '일과 운영표 (시정표)', desc: '1~6학년 시정표 및 운영 안내' },
  { key: 'adminTimetable', label: '전교 당일 시간표 모음 (NEIS)', desc: '전 학년·학급 1~6교시 실시간 시간표 일괄 조회' },
  { key: 'board', label: '교직원 공유 게시판', desc: '같은 학교 교직원 실시간 공지·협조·자료 공유' },
  { key: 'todaySchedule', label: '오늘의 일정 위젯', desc: '오늘 학사일정·중점사항·마감 할 일·내일 예정 요약' },
  { key: 'adminSchedule', label: '학교 전체 일정 · 방문 · 특별실', desc: '학사일정 및 외부 강사 출입 체크' },
  { key: 'weeklyMeal', label: '금주의 식단 (월~금)', desc: '월~금 5일 주간 급식 식단표' },
  { key: 'adminStaff', label: '교직원 복무 및 보결 배정', desc: '출장·연가·병가 및 미배정 보결 배정' },
  { key: 'adminDocs', label: '공문 및 행정 마감 트래커', desc: '부서별 진행률 및 결재 상태 전환' },
  { key: 'adminOps', label: '특별실 승인 · 안전 점검 · 포털', desc: '특별실 결재·시설 점검·비상연락망' },
];

export const WidgetSettingsPanel: React.FC<WidgetSettingsPanelProps> = ({
  open,
  onClose,
  settings,
  neisConfig,
  onUpdateSettings,
  onSpecialistSubjectChange,
  onSaveNeisConfig,
  onSyncComplete,
  cloudUser,
  cloudAuthLoading,
  cloudSyncing,
  cloudSyncMessage,
  cloudError,
  assignmentLabel,
  lastCloudSyncAt,
  schoolMembers = [],
  onSignInGoogle,
  onSignOutGoogle,
  onBackupToCloud,
  onRestoreFromCloud,
  adminPasscodeInitialized = false,
  onRequestAdminRole,
  onSwitchToHomeroom,
  onOpenAdminPasswordChange,
  onOpenWidgetManager,
  onLockStudentMenu,
}) => {
  const visibleWidgets: DashboardVisibility = useMemo(
    () => ({ ...DEFAULT_DASHBOARD_VISIBILITY, ...settings.visibleWidgets }),
    [settings.visibleWidgets]
  );

  // Accordion open/close state per subheading
  const [expandedSections, setExpandedSections] = useState<Record<SectionKey, boolean>>({
    cloud: !cloudUser,
    school: !settings.neisSynced,
    profile: true,
    visibility: true,
    theme: true,
    privacy: true,
    window: false,
  });

  // Student Management Menu passcode setup/change state
  const [studentPassInitialized, setStudentPassInitialized] = useState(
    () => getStudentMenuPasscodeStatus().initialized
  );
  const [showStudentPassForm, setShowStudentPassForm] = useState(false);
  const [studentPassCurrent, setStudentPassCurrent] = useState('');
  const [studentPassNew, setStudentPassNew] = useState('');
  const [studentPassMsg, setStudentPassMsg] = useState<string | null>(null);
  const [studentPassError, setStudentPassError] = useState<string | null>(null);

  const handleSaveStudentPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudentPassError(null);
    setStudentPassMsg(null);
    const res = await setStudentMenuPasscode(
      studentPassNew.trim(),
      studentPassInitialized ? studentPassCurrent.trim() : undefined
    );
    if (!res.ok) {
      setStudentPassError(res.error || '암호 저장에 실패했습니다.');
      return;
    }
    setStudentPassInitialized(true);
    setStudentPassCurrent('');
    setStudentPassNew('');
    setShowStudentPassForm(false);
    onUpdateSettings({ studentMenuLockEnabled: true });
    onLockStudentMenu?.();
    setStudentPassMsg('학생 관리 메뉴 암호가 저장되고 잠금이 활성화되었습니다.');
  };

  // Always enforce collapsed school section while NEIS is synced
  useEffect(() => {
    if (settings.neisSynced) {
      setExpandedSections((prev) => (prev.school ? { ...prev, school: false } : prev));
    }
  }, [settings.neisSynced]);

  // School selection state (mirrors neis_time: S10 Gyeongnam grouped regions + nationwide search)
  const [selectedOffice, setSelectedOffice] = useState(neisConfig.officeCode || 'S10');
  const [gnSchools, setGnSchools] = useState<NeisSchoolSearchResult[]>([]);
  const [loadingSchools, setLoadingSchools] = useState(false);
  const [schoolFilterText, setSchoolFilterText] = useState('');
  const [nationwideResults, setNationwideResults] = useState<NeisSchoolSearchResult[]>([]);
  const [searchingNationwide, setSearchingNationwide] = useState(false);

  // Dynamic classInfo structure (grade -> class list) from NEIS
  const [gradeClassMap, setGradeClassMap] = useState<Record<string, string[]>>({});
  const [loadingClasses, setLoadingClasses] = useState(false);

  // Sync feedback
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  // 1. Load Gyeongnam elementary schools dynamically when S10 is selected
  useEffect(() => {
    if (selectedOffice !== 'S10') return;
    let active = true;
    setLoadingSchools(true);
    loadGyeongnamElementarySchools()
      .then((list) => {
        if (active) setGnSchools(list);
      })
      .catch(() => {
        if (active) setSyncError('경남 초등학교 목록을 불러오지 못했습니다.');
      })
      .finally(() => {
        if (active) setLoadingSchools(false);
      });
    return () => {
      active = false;
    };
  }, [selectedOffice]);

  // 2. Filter Gyeongnam schools by selected region (창원/마산/진해/진주...) + optional search keyword
  const filteredGnSchools = useMemo(() => {
    const byRegion = gnSchools.filter((s) => s.gyeongnamRegion === settings.gyeongnamRegion);
    const q = schoolFilterText.trim();
    if (!q) return byRegion;
    return byRegion.filter((s) => s.schoolName.includes(q));
  }, [gnSchools, settings.gyeongnamRegion, schoolFilterText]);

  // 3. Dynamically load real grade/class structure from NEIS classInfo whenever school or year changes
  useEffect(() => {
    if (!neisConfig.officeCode || !neisConfig.schoolCode) return;
    let active = true;
    setLoadingClasses(true);
    fetchNeisClassStructure(neisConfig.officeCode, neisConfig.schoolCode, settings.schoolYear)
      .then((map) => {
        if (!active) return;
        setGradeClassMap(map);
        const currentGrade = ['1', '2', '3', '4', '5', '6'].includes(settings.grade)
          ? settings.grade
          : '1';
        const classesForGrade = map[currentGrade] || [];
        const validClass =
          classesForGrade.length > 0
            ? classesForGrade.includes(settings.classNm)
              ? settings.classNm
              : classesForGrade[0]
            : settings.classNm || '1';
        if (currentGrade !== settings.grade || validClass !== settings.classNm) {
          onUpdateSettings({ grade: currentGrade, classNm: validClass });
        }
      })
      .catch(() => {
        if (active) setGradeClassMap({});
      })
      .finally(() => {
        if (active) setLoadingClasses(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [neisConfig.officeCode, neisConfig.schoolCode, settings.schoolYear]);

  const availableGrades = useMemo(() => {
    const base = ['1', '2', '3', '4', '5', '6'];
    const extra = Object.keys(gradeClassMap).filter((g) => !base.includes(g));
    return [...base, ...extra].sort((a, b) => Number(a) - Number(b));
  }, [gradeClassMap]);

  const availableClasses = useMemo(() => {
    const list = gradeClassMap[settings.grade];
    if (list && list.length > 0) return list;
    return Array.from({ length: 12 }, (_, i) => String(i + 1));
  }, [gradeClassMap, settings.grade]);

  const handleGradeOrClassChange = (nextGrade: string, nextClassNm: string) => {
    onUpdateSettings({ grade: nextGrade, classNm: nextClassNm });
    if (
      neisConfig.officeCode &&
      neisConfig.schoolCode &&
      settings.role === 'homeroom' &&
      settings.teacherType === 'homeroom'
    ) {
      void fetchNeisWeekTimetable(
        neisConfig,
        nextGrade,
        nextClassNm,
        settings.schoolYear,
        settings.semester
      )
        .then((weekly) => {
          if (weekly) {
            onSyncComplete({ weeklyTimetable: weekly });
          }
        })
        .catch(() => {});
    }
  };

  const toggleSection = (key: SectionKey) => {
    // School section stays collapsed while synced until user explicitly clicks 동기화 해제
    if (key === 'school' && settings.neisSynced) return;
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSelectSchoolObj = (school: NeisSchoolSearchResult) => {
    onSaveNeisConfig({
      officeCode: school.officeCode,
      schoolCode: school.schoolCode,
      schoolName: school.schoolName,
      address: school.address,
      phone: school.phone,
    });
    setSyncMessage(`${school.schoolName} 선택됨`);
    setSyncError(null);
  };

  const handleNationwideSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolFilterText.trim()) return;
    setSearchingNationwide(true);
    setSyncError(null);
    try {
      const results = await searchNeisSchools(schoolFilterText, selectedOffice);
      setNationwideResults(results);
      if (results.length === 0) {
        setSyncError('검색된 초등학교가 없습니다.');
      }
    } catch {
      setSyncError('학교 검색에 실패했습니다.');
    } finally {
      setSearchingNationwide(false);
    }
  };

  const handleSyncNow = async () => {
    if (!neisConfig.schoolName || neisConfig.schoolName === '학교를 선택하세요') {
      setSyncError('먼저 학교명을 선택해 주세요.');
      return;
    }

    setSyncing(true);
    setSyncError(null);
    setSyncMessage(null);
    try {
      const [mealRes, weekMealsRes, weeklyRes, schedRes] = await Promise.all([
        fetchNeisTodayMeal(neisConfig),
        fetchNeisWeekMeals(neisConfig),
        settings.role === 'homeroom' && settings.teacherType === 'homeroom'
          ? fetchNeisWeekTimetable(
              neisConfig,
              settings.grade,
              settings.classNm,
              settings.schoolYear,
              settings.semester
            )
          : Promise.resolve(null),
        fetchNeisWeekSchedule(neisConfig),
      ]);

      onSyncComplete({
        meal: mealRes,
        weeklyMeals: weekMealsRes,
        weeklyTimetable: weeklyRes,
        events: schedRes,
      });

      const syncedParts: string[] = [];
      if (weeklyRes) syncedParts.push('주간 시간표');
      if (mealRes || weekMealsRes.some((d) => d.dishes.length > 0)) syncedParts.push('오늘·금주 급식');
      if (schedRes.length > 0) syncedParts.push(`학사일정 ${schedRes.length}건`);

      const syncedTime = new Date().toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      // Mark school synced and lock-collapse the school section until unsynced
      onUpdateSettings({
        neisSynced: true,
        neisSyncedAt: syncedTime,
      });
      setExpandedSections((prev) => ({ ...prev, school: false }));

      if (syncedParts.length > 0) {
        setSyncMessage(`${neisConfig.schoolName} 동기화 완료 (${syncedParts.join(' · ')})`);
      } else {
        setSyncMessage(`${neisConfig.schoolName} 연결됨 (오늘 휴업일·방학으로 급식/시간표 없음)`);
      }
    } catch {
      setSyncError('NEIS 데이터 동기화에 실패했습니다.');
    } finally {
      setSyncing(false);
    }
  };

  const handleUnsyncSchool = (e: React.MouseEvent) => {
    e.stopPropagation();
    onUpdateSettings({
      neisSynced: false,
      neisSyncedAt: undefined,
    });
    setSyncMessage(null);
    setSyncError(null);
    setExpandedSections((prev) => ({ ...prev, school: true }));
  };

  const currentRoleWidgetItems =
    settings.role === 'homeroom' ? HOMEROOM_WIDGET_ITEMS : ADMIN_WIDGET_ITEMS;

  const visibleCount = currentRoleWidgetItems.filter((item) => visibleWidgets[item.key]).length;
  const customTabCount = settings.tabWidgetConfig?.customTabs?.length ?? 0;

  const profileSummary =
    settings.role === 'admin'
      ? '교무·관리자'
      : settings.teacherType === 'specialist'
      ? `${settings.specialistSubject} 전담`
      : `${settings.grade}학년 ${settings.classNm}반`;

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col text-xs"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              대시보드 설정
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              소제목을 클릭해 메뉴를 접거나 펼칠 수 있습니다
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                setExpandedSections({
                  cloud: true,
                  school: !settings.neisSynced,
                  profile: true,
                  visibility: true,
                  theme: true,
                  privacy: true,
                  window: true,
                })
              }
              className="px-2 py-1 text-[11px] rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100"
            >
              모두 펴기
            </button>
            <button
              type="button"
              onClick={() =>
                setExpandedSections({
                  cloud: false,
                  school: false,
                  profile: false,
                  visibility: false,
                  theme: false,
                  privacy: false,
                  window: false,
                })
              }
              className="px-2 py-1 text-[11px] rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100"
            >
              모두 접기
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="설정 닫기"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Collapsible Accordion Sections */}
        <div className="flex-1 overflow-y-auto widget-scroll divide-y divide-slate-200/80 dark:divide-slate-800">
          {/* 0. Firebase 클라우드 동기화 (Google 로그인) */}
          <section>
            <button
              type="button"
              onClick={() => toggleSection('cloud')}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                {expandedSections.cloud ? (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Firebase 클라우드 동기화
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                  cloudUser
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {cloudUser ? <Cloud className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
                {cloudUser ? '연결됨' : '미연결'}
              </span>
            </button>

            {expandedSections.cloud && (
              <div className="px-5 pb-4 pt-1 space-y-2.5">
                {cloudUser ? (
                  <>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {cloudUser.displayName || '교사 계정'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            Google 로그인 · {cloudUser.email}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={cloudAuthLoading}
                          onClick={onSignOutGoogle}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          <LogOut className="w-3 h-3" />
                          로그아웃
                        </button>
                      </div>
                      <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400">
                          DB 연동 담당:{' '}
                          <strong className="font-semibold text-teal-800 dark:text-teal-300">
                            {assignmentLabel || profileSummary}
                          </strong>
                        </span>
                        {lastCloudSyncAt && (
                          <span className="font-mono tabular-nums text-[10px] text-slate-400 dark:text-slate-500">
                            최근 동기화 {lastCloudSyncAt}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={cloudSyncing}
                        onClick={onBackupToCloud}
                        className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-medium disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {cloudSyncing ? '저장 중…' : '클라우드 백업'}
                      </button>
                      <button
                        type="button"
                        disabled={cloudSyncing}
                        onClick={onRestoreFromCloud}
                        className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        불러오기
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      로그인 계정과 설정된 담당 학반·전담 정보가 Firestore에 자동 연동·저장됩니다.
                    </p>
                    {schoolMembers.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3 h-3 text-teal-700 dark:text-teal-400" />
                            {neisConfig.schoolName} 연동 교직원 ({schoolMembers.length}명)
                          </span>
                        </div>
                        <div className="max-h-28 overflow-y-auto widget-scroll divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/60">
                          {schoolMembers.map((m) => (
                            <div
                              key={m.uid}
                              className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                {m.displayName}
                                {m.uid === cloudUser.uid && (
                                  <span className="ml-1 text-[10px] text-teal-700 dark:text-teal-400 font-semibold">
                                    (나)
                                  </span>
                                )}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400 shrink-0">
                                {m.assignmentLabel}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      Google 계정으로 로그인하면 학교 설정, 주간 시간표, 학급 메모·일정이 교실 PC와 개인 PC 간에 실시간으로 동기화됩니다.
                    </p>
                    <button
                      type="button"
                      disabled={cloudAuthLoading}
                      onClick={onSignInGoogle}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      {cloudAuthLoading ? '로그인 창 여는 중…' : 'Google 계정으로 로그인 · 연동'}
                    </button>
                  </>
                )}

                {cloudSyncMessage && (
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>{cloudSyncMessage}</span>
                  </div>
                )}
                {cloudError && (
                  <p className="text-[11px] text-red-700 dark:text-red-400 break-words">
                    {cloudError}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 1. 학교 선택 · NEIS 학년도/학기 (동기화 시 자동 접힘 & 동기화 해제 전까지 접힘 유지) */}
          <section>
            <div
              role="button"
              tabIndex={0}
              onClick={() => toggleSection('school')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleSection('school');
                }
              }}
              className={`w-full px-5 py-3.5 flex items-center justify-between gap-2 transition-colors ${
                settings.neisSynced
                  ? 'bg-emerald-50/50 dark:bg-emerald-950/20 cursor-default'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {settings.neisSynced ? (
                  <Lock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                ) : expandedSections.school ? (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <div className="min-w-0 text-left">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <span>학교 선택 · NEIS 학년도/학기</span>
                    {settings.neisSynced && (
                      <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                        동기화됨
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {settings.neisSynced
                      ? `${neisConfig.schoolName} · ${settings.schoolYear}-${settings.semester}학기${
                          settings.neisSyncedAt ? ` (${settings.neisSyncedAt})` : ''
                        }`
                      : neisConfig.schoolName}
                  </div>
                </div>
              </div>

              {settings.neisSynced ? (
                <button
                  type="button"
                  onClick={handleUnsyncSchool}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Unlink className="w-3 h-3" />
                  동기화 해제
                </button>
              ) : (
                <span className="text-[11px] text-slate-400 shrink-0">
                  {expandedSections.school ? '접기' : '펼치기'}
                </span>
              )}
            </div>

            {!settings.neisSynced && expandedSections.school && (
              <div className="px-5 pb-4 pt-1 space-y-2.5">
                {/* 교육청 선택 + 경남 시/군 지역 선택 */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      시도교육청
                    </label>
                    <select
                      value={selectedOffice}
                      onChange={(e) => {
                        setSelectedOffice(e.target.value);
                        setNationwideResults([]);
                        setSchoolFilterText('');
                      }}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {EDUCATION_OFFICES.map((o) => (
                        <option key={o.code} value={o.code}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedOffice === 'S10' ? (
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        지역 선택 (경남)
                      </label>
                      <select
                        value={settings.gyeongnamRegion}
                        onChange={(e) => {
                          const nextRegion = e.target.value;
                          onUpdateSettings({ gyeongnamRegion: nextRegion });
                          setSchoolFilterText('');
                          const schoolsInRegion = gnSchools.filter(
                            (s) => s.gyeongnamRegion === nextRegion
                          );
                          if (
                            schoolsInRegion.length > 0 &&
                            !schoolsInRegion.some((s) => s.schoolCode === neisConfig.schoolCode)
                          ) {
                            handleSelectSchoolObj(schoolsInRegion[0]);
                          }
                        }}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      >
                        {GYEONGNAM_REGION_GROUPS.map((group) => (
                          <optgroup key={group.label} label={group.label}>
                            {group.regions.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        학년도 / 학기
                      </label>
                      <div className="flex gap-1">
                        <select
                          value={settings.schoolYear}
                          onChange={(e) => onUpdateSettings({ schoolYear: e.target.value })}
                          className="w-1/2 px-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          <option value="2026">2026</option>
                          <option value="2025">2025</option>
                        </select>
                        <select
                          value={settings.semester}
                          onChange={(e) => onUpdateSettings({ semester: e.target.value as '1' | '2' })}
                          className="w-1/2 px-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          <option value="1">1학기</option>
                          <option value="2">2학기</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                {/* 학교명 드롭다운 (경남 S10: 지역별 자동 로드) 또는 타 교육청 검색 */}
                {selectedOffice === 'S10' ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] text-slate-500 dark:text-slate-400">
                        학교명 ({settings.gyeongnamRegion} {filteredGnSchools.length}개교)
                      </label>
                      <input
                        value={schoolFilterText}
                        onChange={(e) => setSchoolFilterText(e.target.value)}
                        placeholder="학교명 필터…"
                        className="w-28 px-2 py-0.5 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                      />
                    </div>
                    <select
                      value={neisConfig.schoolCode}
                      disabled={loadingSchools}
                      onChange={(e) => {
                        const found = filteredGnSchools.find((s) => s.schoolCode === e.target.value);
                        if (found) handleSelectSchoolObj(found);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium"
                    >
                      {loadingSchools ? (
                        <option value="">경남 초등학교 목록 불러오는 중…</option>
                      ) : (
                        <>
                          {!filteredGnSchools.some((s) => s.schoolCode === neisConfig.schoolCode) && (
                            <option value={neisConfig.schoolCode}>
                              {neisConfig.schoolName} (현재 선택)
                            </option>
                          )}
                          {filteredGnSchools.map((s) => (
                            <option key={s.schoolCode} value={s.schoolCode}>
                              {s.schoolName}
                            </option>
                          ))}
                        </>
                      )}
                    </select>

                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <div>
                        <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                          학년도
                        </label>
                        <select
                          value={settings.schoolYear}
                          onChange={(e) => onUpdateSettings({ schoolYear: e.target.value })}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          <option value="2026">2026학년도</option>
                          <option value="2025">2025학년도</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                          학기
                        </label>
                        <select
                          value={settings.semester}
                          onChange={(e) => onUpdateSettings({ semester: e.target.value as '1' | '2' })}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        >
                          <option value="1">1학기</option>
                          <option value="2">2학기</option>
                        </select>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400">
                      학교명 검색 (전국 초등학교)
                    </label>
                    <form onSubmit={handleNationwideSearch} className="flex gap-1.5">
                      <input
                        value={schoolFilterText}
                        onChange={(e) => setSchoolFilterText(e.target.value)}
                        placeholder="초등학교명 입력 (예: 가락초)"
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={searchingNationwide}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium shrink-0"
                      >
                        <Search className="w-3 h-3" />
                        검색
                      </button>
                    </form>
                    {nationwideResults.length > 0 && (
                      <div className="max-h-32 overflow-y-auto widget-scroll border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                        {nationwideResults.map((s) => (
                          <button
                            key={`${s.officeCode}-${s.schoolCode}`}
                            type="button"
                            onClick={() => {
                              handleSelectSchoolObj(s);
                              setNationwideResults([]);
                            }}
                            className="w-full px-2.5 py-1.5 text-left hover:bg-teal-50 dark:hover:bg-teal-950/40"
                          >
                            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {s.schoolName}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {s.address}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 선택된 학교 주소·연락처 미니 정보 */}
                {(neisConfig.address || neisConfig.phone) && (
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                    {neisConfig.address && (
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{neisConfig.address}</span>
                      </div>
                    )}
                    {neisConfig.phone && (
                      <div className="flex items-center gap-1.5 font-mono tabular-nums">
                        <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{neisConfig.phone}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* NEIS 연동 학년 · 반 바로 선택 */}
                {settings.role === 'homeroom' && settings.teacherType === 'homeroom' && (
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        담당 학년 {loadingClasses ? '(학급 조회 중…)' : ''}
                      </label>
                      <select
                        value={settings.grade}
                        onChange={(e) => {
                          const nextGrade = e.target.value;
                          const nextClasses = gradeClassMap[nextGrade];
                          const nextClass =
                            nextClasses && nextClasses.length > 0
                              ? nextClasses.includes(settings.classNm)
                                ? settings.classNm
                                : nextClasses[0]
                              : settings.classNm;
                          handleGradeOrClassChange(nextGrade, nextClass);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium"
                      >
                        {availableGrades.map((g) => (
                          <option key={g} value={g}>
                            {g}학년
                            {gradeClassMap[g]?.length ? ` (${gradeClassMap[g].length}개 학급)` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        담당 반 {gradeClassMap[settings.grade]?.length ? `(1~${gradeClassMap[settings.grade].length}반)` : ''}
                      </label>
                      <select
                        value={settings.classNm}
                        onChange={(e) => handleGradeOrClassChange(settings.grade, e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium"
                      >
                        {availableClasses.map((c) => (
                          <option key={c} value={c}>
                            {c}반
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={syncing}
                  onClick={handleSyncNow}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing
                    ? 'NEIS 불러오는 중…'
                    : `${neisConfig.schoolName} (${settings.grade}학년 ${settings.classNm}반) NEIS 동기화`}
                </button>

                {syncError && (
                  <p className="text-[11px] text-red-700 dark:text-red-400">{syncError}</p>
                )}
              </div>
            )}

            {settings.neisSynced && syncMessage && (
              <div className="px-5 pb-2.5 flex items-start gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium bg-emerald-50/50 dark:bg-emerald-950/20">
                <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{syncMessage}</span>
              </div>
            )}
          </section>

          {/* 2. 역할 및 학반 / 전담 프로필 설정 */}
          <section>
            <button
              type="button"
              onClick={() => toggleSection('profile')}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                {expandedSections.profile ? (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  역할 · 학반 / 전담 프로필 설정
                </span>
              </div>
              <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400 shrink-0">
                {profileSummary}
              </span>
            </button>

            {expandedSections.profile && (
              <div className="px-5 pb-4 pt-1 space-y-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onSwitchToHomeroom}
                    className={`py-1.5 rounded-lg border font-medium transition-colors ${
                      settings.role === 'homeroom'
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    담임 · 교과교사용
                  </button>
                  <button
                    type="button"
                    onClick={onRequestAdminRole}
                    className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border font-medium transition-colors ${
                      settings.role === 'admin'
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Lock className="w-3 h-3" />
                    교무 · 관리자용
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 min-w-0">
                    <Lock className="w-3 h-3 text-teal-700 dark:text-teal-400 shrink-0" />
                    <span className="truncate">
                      관리자 암호:{' '}
                      <strong
                        className={
                          adminPasscodeInitialized
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {adminPasscodeInitialized ? '설정됨' : '초기 암호(변경 필요)'}
                      </strong>
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={onOpenAdminPasswordChange}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium shrink-0"
                  >
                    <KeyRound className="w-3 h-3" />
                    암호 변경
                  </button>
                </div>

                {settings.role === 'homeroom' && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-700 dark:text-slate-300">담당 구분</span>
                      <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ teacherType: 'homeroom' })}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                            settings.teacherType === 'homeroom'
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          학급 담임
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ teacherType: 'specialist' })}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                            settings.teacherType === 'specialist'
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          교과 전담
                        </button>
                      </div>
                    </div>

                    {settings.teacherType === 'homeroom' ? (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                            학년 {loadingClasses ? '(조회 중)' : ''}
                          </label>
                          <select
                            value={settings.grade}
                            onChange={(e) => {
                              const nextGrade = e.target.value;
                              const nextClasses = gradeClassMap[nextGrade];
                              const nextClass =
                                nextClasses && nextClasses.length > 0
                                  ? nextClasses.includes(settings.classNm)
                                    ? settings.classNm
                                    : nextClasses[0]
                                  : settings.classNm;
                              handleGradeOrClassChange(nextGrade, nextClass);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          >
                            {availableGrades.map((g) => (
                              <option key={g} value={g}>
                                {g}학년
                                {gradeClassMap[g]?.length ? ` (${gradeClassMap[g].length}학급)` : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                            반 {Object.keys(gradeClassMap).length > 0 ? '(실제 편성)' : ''}
                          </label>
                          <select
                            value={settings.classNm}
                            onChange={(e) => handleGradeOrClassChange(settings.grade, e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          >
                            {availableClasses.map((c) => (
                              <option key={c} value={c}>
                                {c}반
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <label className="block text-[11px] text-slate-500 dark:text-slate-400">
                          전담 과목 선택 또는 직접 입력
                        </label>
                        <div className="flex flex-wrap gap-1">
                          {SPECIALIST_SUBJECTS.map((subj) => (
                            <button
                              key={subj}
                              type="button"
                              onClick={() => onSpecialistSubjectChange(subj)}
                              className={`px-2 py-0.5 text-[11px] rounded border ${
                                settings.specialistSubject === subj
                                  ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-semibold'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {subj}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            value={settings.specialistSubject}
                            onChange={(e) => onSpecialistSubjectChange(e.target.value)}
                            placeholder="과목명 (예: 영어)"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                          <input
                            value={settings.specialistGrades}
                            onChange={(e) => onUpdateSettings({ specialistGrades: e.target.value })}
                            placeholder="담당 학년 (예: 5~6학년)"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 3. 대시보드 위젯 선택 · 탭 구성 (별도 큰 창 열기) */}
          <section>
            <button
              type="button"
              onClick={() => toggleSection('visibility')}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                {expandedSections.visibility ? (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  대시보드 위젯 · 탭 구성
                </span>
              </div>
              <span className="font-mono tabular-nums text-[11px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                표시 {visibleCount}/{currentRoleWidgetItems.length}
              </span>
            </button>

            {expandedSections.visibility && (
              <div className="px-5 pb-4 pt-1 space-y-2.5">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/85 dark:border-slate-800 space-y-2">
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    큰 전용 창에서 사이드바 탭을 추가·선택해 원하는 위젯을 배치하고, 대시보드 표시 여부를 따로 켜고 끌 수 있습니다.
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      현재 대시보드 표시: <strong className="text-slate-800 dark:text-slate-100">{visibleCount}개</strong>
                    </span>
                    <span>
                      추가 탭: <strong className="text-slate-800 dark:text-slate-100">{customTabCount}개</strong>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenWidgetManager}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-colors"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <Layers className="w-3.5 h-3.5" />
                  위젯 · 탭 선택 창 크게 열기
                </button>
              </div>
            )}
          </section>

          {/* 4. 대시보드 테마 설정 (주간 5종 · 야간 5종) */}
          <section>
            <button
              type="button"
              onClick={() => toggleSection('theme')}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                {expandedSections.theme ? (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  대시보드 테마 설정 (주간 5종 · 야간 5종)
                </span>
              </div>
              <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                {DASHBOARD_THEMES.find((t) => t.id === (settings.themeId ?? 'day-classic'))?.name ??
                  '클래식 블루'}
              </span>
            </button>

            {expandedSections.theme && (
              <div className="px-5 pb-5 pt-1 space-y-3.5">
                {/* 모드 선택 (주간 / 야간 / 시스템 자동) */}
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'light', label: '주간 (라이트)', icon: Sun },
                      { id: 'dark', label: '야간 (다크)', icon: Moon },
                      { id: 'system', label: '시스템 자동', icon: Monitor },
                    ] as const
                  ).map((m) => {
                    const Icon = m.icon;
                    const isSelected = settings.themeMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          if (m.id === 'light') {
                            const nextDay = settings.dayThemeId ?? 'day-classic';
                            onUpdateSettings({
                              themeMode: 'light',
                              themeId: nextDay,
                              dayThemeId: nextDay,
                            });
                          } else if (m.id === 'dark') {
                            const nextNight = settings.nightThemeId ?? 'night-slate';
                            onUpdateSettings({
                              themeMode: 'dark',
                              themeId: nextNight,
                              nightThemeId: nextNight,
                            });
                          } else {
                            onUpdateSettings({ themeMode: 'system' });
                          }
                        }}
                        className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border font-semibold transition-colors ${
                          isSelected
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                {/* 주간 테마 5가지 */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Sun className="w-3.5 h-3.5 text-amber-500" />
                      주간 테마 (5가지)
                    </span>
                    <span className="text-[10px] text-slate-400">클릭 시 즉시 적용</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {DASHBOARD_THEMES.filter((t) => t.category === 'day').map((t) => {
                      const activeDayId = settings.dayThemeId ?? 'day-classic';
                      const isActive =
                        (settings.themeMode === 'light' &&
                          (settings.themeId ?? 'day-classic') === t.id) ||
                        (settings.themeMode === 'system' && activeDayId === t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              themeMode: settings.themeMode === 'system' ? 'system' : 'light',
                              themeId: t.id as DashboardThemeId,
                              dayThemeId: t.id as DashboardThemeId,
                            })
                          }
                          className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-xl border text-left transition-all ${
                            isActive
                              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-600/30'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex items-center -space-x-1.5 shrink-0">
                              <span
                                style={{ backgroundColor: t.canvasHex }}
                                className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-600 shadow-2xs"
                                title="배경색"
                              />
                              <span
                                style={{ backgroundColor: t.surfaceHex }}
                                className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-600 shadow-2xs"
                                title="카드 색상"
                              />
                              <span
                                style={{ backgroundColor: t.accentHex }}
                                className="w-5 h-5 rounded-full border border-white/60 shadow-2xs"
                                title="강조색"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                {t.name}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {t.desc}
                              </div>
                            </div>
                          </div>
                          {isActive && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-600 text-white text-[10px] font-semibold shrink-0">
                              <Check className="w-3 h-3" />
                              적용됨
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 야간 테마 5가지 */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Moon className="w-3.5 h-3.5 text-indigo-400" />
                      야간 테마 (5가지)
                    </span>
                    <span className="text-[10px] text-slate-400">클릭 시 즉시 적용</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {DASHBOARD_THEMES.filter((t) => t.category === 'night').map((t) => {
                      const activeNightId = settings.nightThemeId ?? 'night-slate';
                      const isActive =
                        (settings.themeMode === 'dark' &&
                          (settings.themeId ?? 'night-slate') === t.id) ||
                        (settings.themeMode === 'system' && activeNightId === t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              themeMode: settings.themeMode === 'system' ? 'system' : 'dark',
                              themeId: t.id as DashboardThemeId,
                              nightThemeId: t.id as DashboardThemeId,
                            })
                          }
                          className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-xl border text-left transition-all ${
                            isActive
                              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-600/30'
                              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex items-center -space-x-1.5 shrink-0">
                              <span
                                style={{ backgroundColor: t.canvasHex }}
                                className="w-5 h-5 rounded-full border border-slate-500 shadow-2xs"
                                title="배경색"
                              />
                              <span
                                style={{ backgroundColor: t.surfaceHex }}
                                className="w-5 h-5 rounded-full border border-slate-500 shadow-2xs"
                                title="카드 색상"
                              />
                              <span
                                style={{ backgroundColor: t.accentHex }}
                                className="w-5 h-5 rounded-full border border-white/60 shadow-2xs"
                                title="강조색"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                {t.name}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {t.desc}
                              </div>
                            </div>
                          </div>
                          {isActive && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-600 text-white text-[10px] font-semibold shrink-0">
                              <Check className="w-3 h-3" />
                              적용됨
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 5. 학생 관리 메뉴 암호 잠금 · 학생 화면 보호 설정 */}
          <section>
            <button
              type="button"
              onClick={() => toggleSection('privacy')}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                {expandedSections.privacy ? (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  학생 관리 메뉴 암호 잠금 · 화면 보호 설정
                </span>
              </div>
              <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400 shrink-0">
                {settings.studentMenuLockEnabled ? '메뉴 암호 켜짐' : '메뉴 암호 꺼짐'}
              </span>
            </button>

            {expandedSections.privacy && (
              <div className="px-5 pb-4 pt-1 space-y-3.5">
                {/* 학생 관리 메뉴 암호 잠금 */}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        왼쪽 탭 &apos;학생 관리&apos; 메뉴 암호 잠금
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        학생 명렬표(명령표)·연락처·특이사항 메뉴 진입 시 암호 입력을 요구합니다.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !settings.studentMenuLockEnabled;
                        onUpdateSettings({ studentMenuLockEnabled: next });
                        if (next) {
                          onLockStudentMenu?.();
                        }
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold border shrink-0 transition-colors ${
                        settings.studentMenuLockEnabled
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {settings.studentMenuLockEnabled ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                      {settings.studentMenuLockEnabled ? '암호 잠금 켜짐' : '암호 잠금 꺼짐'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {studentPassInitialized
                        ? '사용자 지정 학생 관리 암호 설정됨'
                        : '미설정 시 초기 암호: 1234'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowStudentPassForm((v) => !v);
                        setStudentPassError(null);
                        setStudentPassMsg(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold"
                    >
                      <KeyRound className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                      {studentPassInitialized ? '학생 관리 암호 변경' : '학생 관리 암호 설정'}
                    </button>
                  </div>

                  {showStudentPassForm && (
                    <form
                      onSubmit={handleSaveStudentPasscode}
                      className="pt-2 space-y-2 border-t border-slate-200/80 dark:border-slate-800"
                    >
                      {studentPassInitialized && (
                        <input
                          type="password"
                          value={studentPassCurrent}
                          onChange={(e) => setStudentPassCurrent(e.target.value)}
                          placeholder="현재 학생 관리 암호 입력"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                        />
                      )}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="password"
                          value={studentPassNew}
                          onChange={(e) => setStudentPassNew(e.target.value)}
                          placeholder="새 학생 관리 암호 입력 (4자 이상)"
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0"
                        >
                          암호 저장
                        </button>
                      </div>
                      {studentPassError && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400">
                          {studentPassError}
                        </p>
                      )}
                    </form>
                  )}

                  {studentPassMsg && (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                      {studentPassMsg}
                    </p>
                  )}
                </div>

                {/* 학생 화면 보호 기본 설정 (블러) */}
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      대시보드 위젯 화면 보호 켜짐 (기본값)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      실행 시 대시보드 학생 출결·메모 위젯 자동 블러
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !settings.privacyBlurDefault;
                      onUpdateSettings({ privacyBlurDefault: next, privacyBlur: next });
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium border shrink-0 ${
                      settings.privacyBlurDefault
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {settings.privacyBlurDefault ? (
                      <Lock className="w-3 h-3" />
                    ) : (
                      <Unlock className="w-3 h-3" />
                    )}
                    {settings.privacyBlurDefault ? '기본 켜짐' : '기본 꺼짐'}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* 6. 데스크톱 창 · 도킹 설정 */}
          <section>
            <button
              type="button"
              onClick={() => toggleSection('window')}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                {expandedSections.window ? (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  데스크톱 창 · 도킹 설정
                </span>
              </div>
              <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                {Math.round(settings.opacity * 100)}% · {settings.dockSide === 'left' ? '좌' : '우'} ·{' '}
                {(settings.tabDisplayMode ?? 'hover') === 'hover' ? '자동숨김' : '탭고정'}
              </span>
            </button>

            {expandedSections.window && (
              <div className="px-5 pb-5 pt-1 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium text-slate-800 dark:text-slate-200">항상 위 모드</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      수업 PPT 위에 고정 유지
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ alwaysOnTop: !settings.alwaysOnTop })}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium border ${
                      settings.alwaysOnTop
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {settings.alwaysOnTop ? (
                      <Pin className="w-3 h-3" />
                    ) : (
                      <PinOff className="w-3 h-3" />
                    )}
                    {settings.alwaysOnTop ? '고정됨' : '해제'}
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      창 투명도
                    </span>
                    <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400 font-semibold">
                      {Math.round(settings.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.45}
                    max={1}
                    step={0.01}
                    value={settings.opacity}
                    onChange={(e) => onUpdateSettings({ opacity: parseFloat(e.target.value) })}
                    className="w-full accent-teal-700"
                  />
                  <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.vibrancyBlur}
                      onChange={(e) => onUpdateSettings({ vibrancyBlur: e.target.checked })}
                      className="accent-teal-700"
                    />
                    배경 블러 효과 활성화
                  </label>
                </div>

                <div>
                  <div className="font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                    가장자리 도킹 방향
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ dockSide: 'left' })}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg border font-medium ${
                        settings.dockSide === 'left'
                          ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <PanelLeft className="w-3.5 h-3.5" />
                      왼쪽 끝 도킹
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ dockSide: 'right' })}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg border font-medium ${
                        settings.dockSide === 'right'
                          ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <PanelRight className="w-3.5 h-3.5" />
                      오른쪽 끝 도킹
                    </button>
                  </div>
                </div>

                <div>
                  <div className="font-medium text-slate-800 dark:text-slate-200 mb-1">
                    사이드바 접기 후 탭 표시
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                    마우스가 화면 끝에 다가가면 나타나게 하거나, 항상 탭을 띄워 둘 수 있습니다.
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ tabDisplayMode: 'hover' })}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border font-medium whitespace-nowrap ${
                        (settings.tabDisplayMode ?? 'hover') === 'hover'
                          ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <EyeOff className="w-3.5 h-3.5 shrink-0" />
                      근처 가면 탭 열림
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ tabDisplayMode: 'always' })}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border font-medium whitespace-nowrap ${
                        settings.tabDisplayMode === 'always'
                          ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      항상 탭 보이기
                    </button>
                  </div>
                </div>

                <div>
                  <div className="font-medium text-slate-800 dark:text-slate-200 mb-1">
                    전역 단축키 (Global Shortcut)
                  </div>
                  <select
                    value={settings.shortcut}
                    onChange={(e) => onUpdateSettings({ shortcut: e.target.value })}
                    className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Alt + Space">Alt + Space</option>
                    <option value="Ctrl + Shift + T">Ctrl + Shift + T</option>
                  </select>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
