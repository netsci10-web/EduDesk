import React from 'react';
import {
  ArrowLeftRight,
  Calendar,
  CalendarDays,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  Folder,
  GraduationCap,
  Home,
  Lock,
  Settings,
  Timer,
  Unlock,
  Users,
  Utensils,
} from 'lucide-react';
import type { CustomNavTab, DashboardRole, MiniToolType } from '../types/widget';

export type EduDeskNavTab = string;

interface EduDeskSidebarProps {
  activeTab: EduDeskNavTab;
  onSelectTab: (tab: EduDeskNavTab) => void;
  customTabs?: CustomNavTab[];
  onOpenSettings: () => void;
  settingsOpen: boolean;
  role: DashboardRole;
  privacyBlur: boolean;
  onTogglePrivacyBlur: () => void;
  studentMenuLockEnabled?: boolean;
  studentMenuUnlocked?: boolean;
  onOpenTool: (tool: MiniToolType) => void;
  onToggleClockOnly: () => void;
  isElectron: boolean;
  onOpenBlueprintModal: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: EduDeskNavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  homeroomOnly?: boolean;
}> = [
  { id: 'dashboard', label: '대시보드', icon: Home },
  { id: 'calendar', label: '학사일정', icon: Calendar },
  { id: 'attendance', label: '복무·출결 현황', icon: Users },
  { id: 'students', label: '학생 관리', icon: GraduationCap, homeroomOnly: true },
  { id: 'tasks', label: '공문·업무 마감', icon: FileText },
  { id: 'timetable', label: '학급 시간표', icon: CalendarDays },
  { id: 'neis', label: '나이스·에듀파인 연동', icon: ArrowLeftRight },
  { id: 'meals', label: '급식 식단', icon: Utensils },
];

export const EduDeskSidebar: React.FC<EduDeskSidebarProps> = ({
  activeTab,
  onSelectTab,
  customTabs = [],
  onOpenSettings,
  settingsOpen,
  role,
  privacyBlur,
  onTogglePrivacyBlur,
  studentMenuLockEnabled = false,
  studentMenuUnlocked = false,
  onOpenTool,
  onToggleClockOnly,
  isElectron,
  onOpenBlueprintModal,
  mobileOpen,
  onCloseMobile,
}) => {
  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.homeroomOnly || role === 'homeroom'
  );

  const renderNavBody = () => (
    <div className="flex flex-col h-full p-3 bg-white dark:bg-slate-900 select-none">
      <nav aria-label="주 메뉴" className="space-y-1">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id && !settingsOpen;
          const showLockBadge = item.id === 'students' && studentMenuLockEnabled;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              />
              <span className="truncate flex-1 text-left">{item.label}</span>
              {showLockBadge && (
                studentMenuUnlocked ? (
                  <Unlock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                )
              )}
            </button>
          );
        })}

        {customTabs.map((ct) => {
          const isActive = activeTab === ct.id && !settingsOpen;
          return (
            <button
              key={ct.id}
              type="button"
              onClick={() => {
                onSelectTab(ct.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Folder
                className={`w-4 h-4 shrink-0 ${
                  isActive
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              />
              <span className="truncate">{ct.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            onOpenSettings();
            onCloseMobile();
          }}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] transition-colors whitespace-nowrap ${
            settingsOpen
              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 font-semibold'
              : 'text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Settings
            className={`w-4 h-4 shrink-0 ${
              settingsOpen
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          />
          <span className="truncate">설정</span>
        </button>
      </nav>

      {/* Bottom Classroom Quick Utilities */}
      <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
        <button
          type="button"
          onClick={() => {
            onOpenTool('timer');
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
        >
          <Timer className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="truncate">수업 보조 도구 · 타이머</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onToggleClockOnly();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
        >
          <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
          <span className="truncate">미니 시계 모드</span>
        </button>

        {role === 'homeroom' && (
          <button
            type="button"
            onClick={onTogglePrivacyBlur}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
              privacyBlur
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              {privacyBlur ? (
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Eye className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">화면 보호</span>
            </span>
            <span className="text-[11px] font-semibold shrink-0">
              {privacyBlur ? '켜짐' : '꺼짐'}
            </span>
          </button>
        )}

        {!isElectron && (
          <button
            type="button"
            onClick={() => {
              onOpenBlueprintModal();
              onCloseMobile();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="truncate">Windows .exe 만들기</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent left sidebar */}
      <aside className="hidden md:flex md:w-56 shrink-0 border-r border-slate-200/85 dark:border-slate-800 flex-col bg-white dark:bg-slate-900">
        {renderNavBody()}
      </aside>

      {/* Mobile / narrow window slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex bg-slate-950/40 backdrop-blur-xs"
          onClick={onCloseMobile}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-60 h-full border-r border-slate-200 dark:border-slate-800 shadow-2xl bg-white dark:bg-slate-900"
          >
            {renderNavBody()}
          </aside>
        </div>
      )}
    </>
  );
};
