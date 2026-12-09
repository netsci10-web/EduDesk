import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  FolderPlus,
  Layers,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_ADMIN_TAB_WIDGETS,
  DEFAULT_DASHBOARD_VISIBILITY,
  DEFAULT_HOMEROOM_TAB_WIDGETS,
  DEFAULT_TAB_WIDGET_CONFIG,
} from '../data/initialData';
import type {
  AdminWidgetId,
  CustomNavTab,
  DashboardRole,
  DashboardVisibility,
  HomeroomWidgetId,
  TabWidgetConfig,
} from '../types/widget';

type WidgetCategory = '전체' | '수업·시간표' | '학급·학생' | '행정·일정' | '생활·공통';

interface CatalogWidgetItem {
  id: HomeroomWidgetId | AdminWidgetId | 'statusBar';
  visibilityKey: keyof DashboardVisibility;
  label: string;
  desc: string;
  category: Exclude<WidgetCategory, '전체'>;
  globalOnly?: boolean;
}

export const HOMEROOM_WIDGET_CATALOG: CatalogWidgetItem[] = [
  {
    id: 'todaySchedule',
    visibilityKey: 'todaySchedule',
    label: '오늘의 일정 위젯',
    desc: '오늘 구글 시트 일정·중점사항·오늘 마감 할 일·내일 예정 한눈에 보기',
    category: '행정·일정',
  },
  {
    id: 'schedule',
    visibilityKey: 'schedule',
    label: '이번 주 학사일정 · D-Day',
    desc: '오늘·이번 주 학사일정, 학교 공유 행사 및 회의 일정',
    category: '행정·일정',
  },
  {
    id: 'attendanceNotes',
    visibilityKey: 'attendanceNotes',
    label: '출결 및 학생 특이사항',
    desc: '학생 출결 상태 전환·보건·투약·하교 변경 메모 관리',
    category: '학급·학생',
  },
  {
    id: 'tasks',
    visibilityKey: 'tasks',
    label: '공문 마감 · 오늘의 할 일 (To-Do)',
    desc: '공문 제출 마감 트래커 및 담임 개인 업무 체크리스트',
    category: '행정·일정',
  },
  {
    id: 'timetable',
    visibilityKey: 'timetable',
    label: '오늘의 학급 시간표 (월~금)',
    desc: '1~6교시 교과 편성, 시정 안내 및 셀 직접 수정',
    category: '수업·시간표',
  },
  {
    id: 'meal',
    visibilityKey: 'meal',
    label: '오늘의 급식 · 알레르기 주의',
    desc: 'NEIS 실시간 급식 메뉴, 칼로리 및 학급 알레르기 주의 학생 매칭',
    category: '학급·학생',
  },
  {
    id: 'board',
    visibilityKey: 'board',
    label: '주요 공지 · 교직원 공유 게시판',
    desc: '같은 학교 교직원 실시간 공지·협조·자료 공유 게시판',
    category: '행정·일정',
  },
  {
    id: 'portals',
    visibilityKey: 'portals',
    label: '자주 찾는 바로가기 (Quick Links)',
    desc: 'NEIS·K-에듀파인·학교 홈페이지 등 주요 포털 원클릭 실행',
    category: '행정·일정',
  },
  {
    id: 'stickyMemo',
    visibilityKey: 'stickyMemo',
    label: '포스트잇 메모장 (색상·글씨색 변경)',
    desc: '시중 판매 포스트잇 8종 메모지 색상과 6종 펜 글씨 색상을 바꿀 수 있는 메모 위젯',
    category: '생활·공통',
  },
  {
    id: 'clock',
    visibilityKey: 'clock',
    label: '시계 (아날로그 · 디지털)',
    desc: '아날로그·디지털 각 5종 테마와 초침·24시간 설정',
    category: '생활·공통',
  },
  {
    id: 'dailySchedule',
    visibilityKey: 'dailySchedule',
    label: '일과 운영표 (시정표)',
    desc: '학급자율·1~6교시·점심시간 운영 시간 및 안내 메모',
    category: '수업·시간표',
  },
  {
    id: 'miniTools',
    visibilityKey: 'miniTools',
    label: '수업 보조 미니 도구',
    desc: '수업 타이머·발표 뽑기·자리 배치·신호등·알림장',
    category: '수업·시간표',
  },
  {
    id: 'weeklyMeal',
    visibilityKey: 'weeklyMeal',
    label: '금주의 식단 (월~금)',
    desc: '이번 주 월~금 5일간의 주간 급식 식단표',
    category: '생활·공통',
  },
  {
    id: 'statusBar',
    visibilityKey: 'statusBar',
    label: '상단 현재 교시 · 카운트다운 배지',
    desc: '작업 공간 상단의 현재 교시 및 남은 시간 실시간 표시',
    category: '생활·공통',
    globalOnly: true,
  },
];

export const ADMIN_WIDGET_CATALOG: CatalogWidgetItem[] = [
  {
    id: 'adminKpi',
    visibilityKey: 'adminKpi',
    label: '상단 핵심 운영 지표 (4대 KPI)',
    desc: '오늘 복무·미배정 보결·미세먼지·방문객 현황 요약 카드',
    category: '행정·일정',
  },
  {
    id: 'todaySchedule',
    visibilityKey: 'todaySchedule',
    label: '오늘의 일정 위젯',
    desc: '오늘 구글 시트 일정·중점사항·오늘 마감 할 일·내일 예정 한눈에 보기',
    category: '행정·일정',
  },
  {
    id: 'adminSchedule',
    visibilityKey: 'adminSchedule',
    label: '통합 학교 일정 · 외부 방문객',
    desc: '학교 전체 행사·회의 및 외부 강사·방문객 출입 확인',
    category: '행정·일정',
  },
  {
    id: 'adminStaff',
    visibilityKey: 'adminStaff',
    label: '교직원 복무 및 보결 배정',
    desc: '출장·연가·병가 현황 및 보결 교사 배정 관리',
    category: '행정·일정',
  },
  {
    id: 'adminDocs',
    visibilityKey: 'adminDocs',
    label: '공문 및 행정 마감 트래커',
    desc: '부서별 공문 취합률 및 접수·검토·결재 상태 관리',
    category: '행정·일정',
  },
  {
    id: 'stickyMemo',
    visibilityKey: 'stickyMemo',
    label: '포스트잇 메모장 (색상·글씨색 변경)',
    desc: '시중 판매 포스트잇 8종 메모지 색상과 6종 펜 글씨 색상을 바꿀 수 있는 메모 위젯',
    category: '생활·공통',
  },
  {
    id: 'dailySchedule',
    visibilityKey: 'dailySchedule',
    label: '일과 운영표 (시정표)',
    desc: '학교 공통 시정 운영 시간 및 방송 안내 메모',
    category: '수업·시간표',
  },
  {
    id: 'adminTimetable',
    visibilityKey: 'adminTimetable',
    label: '전교 당일 시간표 모음 (NEIS 연동)',
    desc: '전 학년·학급 1~6교시 당일 실시간 시간표 일괄 조회 및 교과 검색',
    category: '수업·시간표',
  },
  {
    id: 'weeklyMeal',
    visibilityKey: 'weeklyMeal',
    label: '금주의 식단 (월~금)',
    desc: '이번 주 월~금 주간 급식 식단표',
    category: '생활·공통',
  },
  {
    id: 'board',
    visibilityKey: 'board',
    label: '교직원 공유 게시판',
    desc: '같은 학교 교직원 실시간 공지·협조·자료 공유',
    category: '행정·일정',
  },
  {
    id: 'adminOps',
    visibilityKey: 'adminOps',
    label: '특별실 승인 · 안전 점검 · 포털',
    desc: '특별실 사용 승인·시설 안전 점검·교무 포털 실행',
    category: '행정·일정',
  },
  {
    id: 'clock',
    visibilityKey: 'clock',
    label: '시계 (아날로그 · 디지털)',
    desc: '아날로그·디지털 각 5종 테마 시계',
    category: '생활·공통',
  },
  {
    id: 'statusBar',
    visibilityKey: 'statusBar',
    label: '상단 현재 교시 · 카운트다운 배지',
    desc: '작업 공간 상단의 현재 교시 및 남은 시간 표시',
    category: '생활·공통',
    globalOnly: true,
  },
];

const BUILTIN_TABS: Array<{ id: string; label: string; desc: string }> = [
  { id: 'dashboard', label: '대시보드', desc: '메인 대시보드 화면에 표시할 위젯 목록 및 표시 순서' },
  { id: 'calendar', label: '학사일정', desc: '사이드바 [학사일정] 탭 클릭 시 열리는 위젯' },
  { id: 'attendance', label: '복무·출결 현황', desc: '사이드바 [복무·출결 현황] 탭 클릭 시 열리는 위젯' },
  { id: 'tasks', label: '공문·업무 마감', desc: '사이드바 [공문·업무 마감] 탭 클릭 시 열리는 위젯' },
  { id: 'timetable', label: '학급 시간표', desc: '사이드바 [학급 시간표] 탭 클릭 시 열리는 위젯' },
  { id: 'meals', label: '급식 식단', desc: '사이드바 [급식 식단] 탭 클릭 시 열리는 위젯' },
];

const CATEGORIES: WidgetCategory[] = ['전체', '수업·시간표', '학급·학생', '행정·일정', '생활·공통'];

interface WidgetTabManagerModalProps {
  open: boolean;
  onClose: () => void;
  activeRole: DashboardRole;
  activeNavTab: string;
  visibleWidgets: DashboardVisibility;
  tabWidgetConfig: TabWidgetConfig;
  onApplyConfig: (payload: {
    visibleWidgets: DashboardVisibility;
    tabWidgetConfig: TabWidgetConfig;
    navigateToTab?: string;
  }) => void;
}

export const WidgetTabManagerModal: React.FC<WidgetTabManagerModalProps> = ({
  open,
  onClose,
  activeRole,
  activeNavTab,
  visibleWidgets,
  tabWidgetConfig,
  onApplyConfig,
}) => {
  const [editingRole, setEditingRole] = useState<DashboardRole>(activeRole);
  const [selectedTabId, setSelectedTabId] = useState<string>(
    activeNavTab === 'neis' ? 'dashboard' : activeNavTab
  );
  const [draftVisibleWidgets, setDraftVisibleWidgets] = useState<DashboardVisibility>(() => ({
    ...DEFAULT_DASHBOARD_VISIBILITY,
    ...visibleWidgets,
  }));
  const [draftTabWidgetConfig, setDraftTabWidgetConfig] = useState<TabWidgetConfig>(() => ({
    homeroom: { ...DEFAULT_HOMEROOM_TAB_WIDGETS, ...(tabWidgetConfig.homeroom || {}) },
    admin: { ...DEFAULT_ADMIN_TAB_WIDGETS, ...(tabWidgetConfig.admin || {}) },
    customTabs: [...(tabWidgetConfig.customTabs || [])],
  }));

  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<WidgetCategory>('전체');
  const [showNewTabForm, setShowNewTabForm] = useState(false);
  const [newTabLabel, setNewTabLabel] = useState('');
  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Re-initialize draft state cleanly every time the modal opens
  useEffect(() => {
    if (!open) return;
    setEditingRole(activeRole);
    setSelectedTabId(activeNavTab === 'neis' ? 'dashboard' : activeNavTab);
    setDraftVisibleWidgets({ ...DEFAULT_DASHBOARD_VISIBILITY, ...visibleWidgets });
    setDraftTabWidgetConfig({
      homeroom: { ...DEFAULT_HOMEROOM_TAB_WIDGETS, ...(tabWidgetConfig.homeroom || {}) },
      admin: { ...DEFAULT_ADMIN_TAB_WIDGETS, ...(tabWidgetConfig.admin || {}) },
      customTabs: [...(tabWidgetConfig.customTabs || [])],
    });
    setSearchText('');
    setCategoryFilter('전체');
    setShowNewTabForm(false);
    setNewTabLabel('');
    setRenamingTabId(null);
    setRenameDraft('');
  }, [open, activeRole, activeNavTab, visibleWidgets, tabWidgetConfig]);

  const catalog = editingRole === 'homeroom' ? HOMEROOM_WIDGET_CATALOG : ADMIN_WIDGET_CATALOG;

  const allTabs = useMemo(() => {
    const custom = (draftTabWidgetConfig.customTabs || []).map((t) => ({
      id: t.id,
      label: t.label,
      desc: '사용자 추가 탭 · 사이드바에서 선택 시 이 탭에 넣은 위젯이 열립니다',
      isCustom: true,
    }));
    return [
      ...BUILTIN_TABS.map((t) => ({ ...t, isCustom: false })),
      ...custom,
    ];
  }, [draftTabWidgetConfig.customTabs]);

  const currentTabMeta =
    allTabs.find((t) => t.id === selectedTabId) ?? allTabs[0];

  const roleMap = useMemo<Record<string, string[]>>(() => {
    return editingRole === 'homeroom'
      ? (draftTabWidgetConfig.homeroom as Record<string, string[]>)
      : (draftTabWidgetConfig.admin as Record<string, string[]>);
  }, [editingRole, draftTabWidgetConfig]);

  const defaultRoleMap = useMemo<Record<string, string[]>>(() => {
    return editingRole === 'homeroom'
      ? DEFAULT_HOMEROOM_TAB_WIDGETS
      : DEFAULT_ADMIN_TAB_WIDGETS;
  }, [editingRole]);

  const selectedTabWidgetIds: string[] = useMemo(() => {
    const raw = roleMap[currentTabMeta.id] ?? defaultRoleMap[currentTabMeta.id] ?? [];
    if (currentTabMeta.id === 'dashboard') {
      // For the 'dashboard' tab, keep the tab list in sync with draftVisibleWidgets
      return raw.filter((id) => {
        const meta = catalog.find((c) => c.id === id);
        return meta ? draftVisibleWidgets[meta.visibilityKey] : true;
      });
    }
    return raw;
  }, [roleMap, defaultRoleMap, currentTabMeta.id, catalog, draftVisibleWidgets]);

  const updateRoleTabList = (tabId: string, nextIds: string[]) => {
    setDraftTabWidgetConfig((prev) => {
      if (editingRole === 'homeroom') {
        return {
          ...prev,
          homeroom: {
            ...prev.homeroom,
            [tabId]: nextIds as HomeroomWidgetId[],
          },
        };
      }
      return {
        ...prev,
        admin: {
          ...prev.admin,
          [tabId]: nextIds as AdminWidgetId[],
        },
      };
    });
  };

  const handleToggleWidgetInTab = (widgetId: string) => {
    const isCurrentlyInTab = selectedTabWidgetIds.includes(widgetId);
    const meta = catalog.find((c) => c.id === widgetId);

    if (currentTabMeta.id === 'dashboard') {
      const nextShown = !isCurrentlyInTab;
      if (meta) {
        setDraftVisibleWidgets((prev) => ({
          ...prev,
          [meta.visibilityKey]: nextShown,
        }));
      }
      const rawDashboard = roleMap.dashboard ?? defaultRoleMap.dashboard ?? [];
      if (nextShown) {
        const nextList = rawDashboard.includes(widgetId)
          ? rawDashboard
          : [...rawDashboard, widgetId];
        updateRoleTabList('dashboard', nextList);
      } else {
        updateRoleTabList(
          'dashboard',
          rawDashboard.filter((id) => id !== widgetId)
        );
      }
      return;
    }

    if (isCurrentlyInTab) {
      updateRoleTabList(
        currentTabMeta.id,
        selectedTabWidgetIds.filter((id) => id !== widgetId)
      );
    } else {
      updateRoleTabList(currentTabMeta.id, [...selectedTabWidgetIds, widgetId]);
    }
  };

  const handleMoveInTab = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= selectedTabWidgetIds.length) return;
    const next = [...selectedTabWidgetIds];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    updateRoleTabList(currentTabMeta.id, next);
  };

  const handleCreateCustomTab = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newTabLabel.trim();
    if (!label) return;
    const newId = `custom-${Date.now()}`;
    const newTab: CustomNavTab = { id: newId, label };
    setDraftTabWidgetConfig((prev) => ({
      ...prev,
      customTabs: [...(prev.customTabs || []), newTab],
      homeroom: { ...prev.homeroom, [newId]: [] },
      admin: { ...prev.admin, [newId]: [] },
    }));
    setSelectedTabId(newId);
    setNewTabLabel('');
    setShowNewTabForm(false);
  };

  const handleDeleteCustomTab = (tabId: string) => {
    setDraftTabWidgetConfig((prev) => {
      const nextHomeroom = { ...prev.homeroom };
      const nextAdmin = { ...prev.admin };
      delete nextHomeroom[tabId];
      delete nextAdmin[tabId];
      return {
        ...prev,
        customTabs: (prev.customTabs || []).filter((t) => t.id !== tabId),
        homeroom: nextHomeroom,
        admin: nextAdmin,
      };
    });
    setSelectedTabId('dashboard');
    setRenamingTabId(null);
  };

  const handleSaveRenameTab = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = renameDraft.trim();
    if (!trimmed || !renamingTabId) return;
    setDraftTabWidgetConfig((prev) => ({
      ...prev,
      customTabs: (prev.customTabs || []).map((t) =>
        t.id === renamingTabId ? { ...t, label: trimmed } : t
      ),
    }));
    setRenamingTabId(null);
    setRenameDraft('');
  };

  const handleResetSelectedTab = () => {
    const fallback = defaultRoleMap[currentTabMeta.id] ?? [];
    updateRoleTabList(currentTabMeta.id, [...fallback]);
    if (currentTabMeta.id === 'dashboard') {
      setDraftVisibleWidgets((prev) => {
        const next = { ...prev };
        catalog.forEach((item) => {
          if (!item.globalOnly) {
            next[item.visibilityKey] = fallback.includes(item.id);
          }
        });
        return next;
      });
    }
  };

  const handleResetAll = () => {
    setDraftTabWidgetConfig({
      homeroom: { ...DEFAULT_HOMEROOM_TAB_WIDGETS },
      admin: { ...DEFAULT_ADMIN_TAB_WIDGETS },
      customTabs: [],
    });
    setDraftVisibleWidgets({ ...DEFAULT_DASHBOARD_VISIBILITY });
    setSelectedTabId('dashboard');
  };

  const handleToggleDashboardVisibility = (item: CatalogWidgetItem) => {
    const nextShown = !draftVisibleWidgets[item.visibilityKey];
    setDraftVisibleWidgets((prev) => ({
      ...prev,
      [item.visibilityKey]: nextShown,
    }));

    if (!item.globalOnly) {
      const currentDashboardList = roleMap.dashboard ?? defaultRoleMap.dashboard ?? [];
      if (nextShown) {
        if (!currentDashboardList.includes(item.id)) {
          updateRoleTabList('dashboard', [...currentDashboardList, item.id]);
        }
      } else {
        updateRoleTabList(
          'dashboard',
          currentDashboardList.filter((id) => id !== item.id)
        );
      }
    }
  };

  const handleBulkDashboardVisibility = (value: boolean) => {
    setDraftVisibleWidgets((prev) => {
      const next = { ...prev };
      catalog.forEach((item) => {
        next[item.visibilityKey] = value;
      });
      return next;
    });
    const nextDashboardIds = value
      ? catalog.filter((item) => !item.globalOnly).map((item) => item.id as string)
      : [];
    updateRoleTabList('dashboard', nextDashboardIds);
  };

  const filteredCatalog = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return catalog.filter((item) => {
      if (categoryFilter !== '전체' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [catalog, searchText, categoryFilter]);

  const dashboardVisibleCount = catalog.filter(
    (item) => draftVisibleWidgets[item.visibilityKey]
  ).length;

  const handleCommitApply = (navigateToSelectedTab = false) => {
    onApplyConfig({
      visibleWidgets: draftVisibleWidgets,
      tabWidgetConfig: draftTabWidgetConfig,
      navigateToTab: navigateToSelectedTab ? currentTabMeta.id : undefined,
    });
    onClose();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[90vh] max-h-[840px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                대시보드 위젯 · 탭별 배치 관리
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                위쪽에서 탭을 선택·추가해 위젯을 배치하고, 아래 전체 위젯에서 대시보드 표시 여부를 설정한 뒤 [적용 완료]를 눌러주세요
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setEditingRole('homeroom')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  editingRole === 'homeroom'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                교사 모드
              </button>
              <button
                type="button"
                onClick={() => setEditingRole('admin')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  editingRole === 'admin'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                관리자 모드
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetAll}
              title="탭 구성과 대시보드 표시 여부를 모두 기본값으로 되돌립니다"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              전체 초기화
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="창 닫기"
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Top Tab Editor + Bottom Full Widget Catalog */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F5F7FA] dark:bg-slate-950">
          {/* TOP SECTION: Tab Selector & Assigned Widgets Inside Selected Tab */}
          <section className="p-4 sm:px-5 sm:py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 max-h-[42%] flex flex-col gap-3">
            {/* Tab Bar + Add Tab */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                {allTabs.map((tab) => {
                  const rawTabIds = roleMap[tab.id] ?? defaultRoleMap[tab.id] ?? [];
                  const tabIds =
                    tab.id === 'dashboard'
                      ? rawTabIds.filter((id) => {
                          const meta = catalog.find((c) => c.id === id);
                          return meta ? draftVisibleWidgets[meta.visibilityKey] : true;
                        })
                      : rawTabIds;
                  const isSelected = tab.id === currentTabMeta.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setSelectedTabId(tab.id);
                        setRenamingTabId(null);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-400'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`font-mono tabular-nums text-[11px] ${
                          isSelected ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {tabIds.length}
                      </span>
                    </button>
                  );
                })}

                {!showNewTabForm ? (
                  <button
                    type="button"
                    onClick={() => setShowNewTabForm(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-dashed border-blue-400 dark:border-blue-600 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    새 탭 추가
                  </button>
                ) : (
                  <form onSubmit={handleCreateCustomTab} className="inline-flex items-center gap-1">
                    <input
                      autoFocus
                      value={newTabLabel}
                      onChange={(e) => setNewTabLabel(e.target.value)}
                      placeholder="새 탭 이름 (예: 생활지도)"
                      maxLength={14}
                      className="w-36 px-2.5 py-1 text-xs rounded-lg border border-blue-500 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                    >
                      추가
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewTabForm(false);
                        setNewTabLabel('');
                      }}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </form>
                )}
              </div>

              {/* Selected Tab Actions */}
              <div className="flex items-center gap-1.5 shrink-0 text-xs">
                {currentTabMeta.isCustom && (
                  <>
                    {renamingTabId === currentTabMeta.id ? (
                      <form onSubmit={handleSaveRenameTab} className="inline-flex items-center gap-1">
                        <input
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          maxLength={14}
                          className="w-28 px-2 py-1 text-xs rounded-lg border border-blue-500 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="submit"
                          className="px-2 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold"
                        >
                          저장
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingTabId(currentTabMeta.id);
                          setRenameDraft(currentTabMeta.label);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-3 h-3" />
                        이름 변경
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomTab(currentTabMeta.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="w-3 h-3" />
                      탭 삭제
                    </button>
                  </>
                )}

                {!currentTabMeta.isCustom && (
                  <button
                    type="button"
                    onClick={handleResetSelectedTab}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-3 h-3" />
                    이 탭 기본값
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                <strong className="text-slate-900 dark:text-slate-100">[{currentTabMeta.label}]</strong>{' '}
                탭 구성 · {currentTabMeta.desc}
              </span>
              <span className="font-mono tabular-nums shrink-0">
                배치됨 {selectedTabWidgetIds.length}개
              </span>
            </div>

            {/* Assigned Widgets List inside Selected Tab */}
            <div className="overflow-y-auto widget-scroll pr-1">
              {selectedTabWidgetIds.length === 0 ? (
                <div className="py-5 px-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-center text-xs text-slate-400">
                  이 탭에 넣은 위젯이 없습니다. 아래 전체 위젯 목록에서 <strong>+{currentTabMeta.label} 탭에 넣기</strong>를 클릭해 추가하세요.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {selectedTabWidgetIds.map((widgetId, idx) => {
                    const meta = catalog.find((c) => c.id === widgetId);
                    if (!meta) return null;
                    const shownOnDashboard = draftVisibleWidgets[meta.visibilityKey];
                    return (
                      <div
                        key={widgetId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-blue-200/80 dark:border-blue-800/70 bg-blue-50/45 dark:bg-blue-950/30"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-mono tabular-nums font-bold text-blue-600 dark:text-blue-400">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {meta.label}
                            </span>
                          </div>
                          {currentTabMeta.id !== 'dashboard' && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {shownOnDashboard ? '대시보드에도 표시 중' : '이 탭에만 표시 (대시보드 숨김)'}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveInTab(idx, -1)}
                            title="앞으로 이동"
                            className="p-1 rounded-md text-slate-500 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === selectedTabWidgetIds.length - 1}
                            onClick={() => handleMoveInTab(idx, 1)}
                            title="뒤로 이동"
                            className="p-1 rounded-md text-slate-500 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleWidgetInTab(widgetId)}
                            title={`${currentTabMeta.label} 탭에서 빼기`}
                            className="p-1 rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* BOTTOM SECTION: All Available Widgets Catalog (Search + Put in Selected Tab + Separate Dashboard Visibility) */}
          <section className="flex-1 min-h-0 flex flex-col p-4 sm:p-5 gap-3 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  전체 위젯 ({filteredCatalog.length})
                </h3>

                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="위젯 이름·기능 검색"
                    className="w-44 sm:w-56 pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                  {searchText && (
                    <button
                      type="button"
                      onClick={() => setSearchText('')}
                      aria-label="검색어 지우기"
                      className="absolute right-2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex items-center flex-wrap gap-1">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                        categoryFilter === cat
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs shrink-0">
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  대시보드 표시 <strong className="text-blue-600 dark:text-blue-400">{dashboardVisibleCount}/{catalog.length}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => handleBulkDashboardVisibility(true)}
                  className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium"
                >
                  모두 표시
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkDashboardVisibility(false)}
                  className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium"
                >
                  모두 숨김
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto widget-scroll pr-1">
              {filteredCatalog.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  검색 조건에 맞는 위젯이 없습니다.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pb-2">
                  {filteredCatalog.map((item) => {
                    const inSelectedTab = selectedTabWidgetIds.includes(item.id);
                    const isShownOnDashboard = draftVisibleWidgets[item.visibilityKey];

                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 shadow-2xs"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                                {item.category}
                              </div>
                              <h4 className="text-[13px] font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                {item.label}
                              </h4>
                            </div>
                          </div>
                          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                            {item.desc}
                          </p>
                        </div>

                        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
                          {/* 1. Tab Assignment Button */}
                          {item.globalOnly ? (
                            <div className="w-full py-1.5 px-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 text-center">
                              상단 상태 표시 전용 (탭 이동 불가)
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleWidgetInTab(item.id)}
                              className={`w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                                inSelectedTab
                                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-300 hover:text-rose-600'
                                  : 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700'
                              }`}
                            >
                              {inSelectedTab ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{currentTabMeta.label}에 포함됨 (빼기)</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>{currentTabMeta.label} 탭에 넣기</span>
                                </>
                              )}
                            </button>
                          )}

                          {/* 2. Separate Dashboard Visibility Toggle */}
                          <div className="flex items-center justify-between gap-2 px-1">
                            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                              대시보드에 표시 여부
                            </span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isShownOnDashboard}
                              onClick={() => handleToggleDashboardVisibility(item)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                isShownOnDashboard
                                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {isShownOnDashboard ? (
                                <>
                                  <Eye className="w-3 h-3" />
                                  표시함
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3 h-3" />
                                  숨김
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs">
          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
            대시보드 표시 중 <strong className="text-slate-900 dark:text-slate-100">{dashboardVisibleCount}개</strong> ·{' '}
            [{currentTabMeta.label}] 탭 <strong className="text-blue-600 dark:text-blue-400">{selectedTabWidgetIds.length}개</strong>
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium transition-colors"
            >
              취소
            </button>
            {currentTabMeta.id !== activeNavTab && (
              <button
                type="button"
                onClick={() => handleCommitApply(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 font-semibold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                적용 후 [{currentTabMeta.label}] 탭 보기
              </button>
            )}
            <button
              type="button"
              onClick={() => handleCommitApply(false)}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors"
            >
              적용 완료
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
