export type DashboardRole = 'homeroom' | 'admin';
export type DockSide = 'left' | 'right';
export type TabDisplayMode = 'always' | 'hover';
export type ThemeMode = 'system' | 'light' | 'dark';
export type DashboardThemeId =
  | 'day-classic'
  | 'day-chalkboard'
  | 'day-warm-paper'
  | 'day-sakura'
  | 'day-lavender'
  | 'night-slate'
  | 'night-obsidian'
  | 'night-forest'
  | 'night-aurora'
  | 'night-espresso';
export type MiniToolType = 'timer' | 'picker' | 'seating' | 'traffic_vote' | 'notice' | null;

export interface TimetablePeriod {
  period: number;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  subject: string;
  originalSubject?: string;
  isSpecialist?: boolean;
  specialistName?: string;
  room?: string;
  note?: string;
}

export type WeekdayIndex = 0 | 1 | 2 | 3 | 4; // 0: 월, 1: 화, 2: 수, 3: 목, 4: 금
export type WeeklyTimetable = Record<WeekdayIndex, TimetablePeriod[]>;

export interface DailyScheduleItem {
  id: string;
  kind: 'slot' | 'banner';
  label: string;
  startTime?: string; // HH:mm
  endTime?: string;   // HH:mm
  duration?: string;  // e.g. "40'"
  periodNumber?: number; // 1-6 if class period
  highlight?: boolean;   // e.g. 점심시간
}

export type AttendanceStatus = '출석' | '결석' | '지각' | '조퇴';

export type StudentNoteCategory = '보건·투약' | '알레르기' | '하교변경' | '출결·상담';

export interface StudentNote {
  id: string;
  studentName: string;
  studentNumber: number;
  category: StudentNoteCategory;
  content: string;
  timeLabel?: string;
  resolved: boolean;
}

export interface StudentGuardian {
  name: string;
  phone: string;
}

export interface Student {
  number: number;
  name: string;
  attendance: AttendanceStatus;
  allergies: number[];
  gender?: '남' | '여' | '';
  birthDate?: string;
  studentPhone?: string;
  address?: string;
  parentName?: string;
  parentPhone?: string;
  guardians?: StudentGuardian[];
  schoolSiblings?: string;
  memo?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string;
  category: '학교행사' | '학년회의' | '공개수업' | '연수' | '외부방문' | '특별실';
  location?: string;
  targetGrade?: string;
  createdByName?: string;
  source?: 'manual' | 'neis';
}

export type DocStatus = '접수' | '검토중' | '결재완료';

export interface AdminTask {
  id: string;
  title: string;
  department: string;
  assignee: string;
  type: '공문·보고' | '개인업무';
  dueDate: string; // YYYY-MM-DD
  dueTime?: string;
  completed: boolean;
  status: DocStatus;
  priority: '긴급' | '보통';
  progressPct?: number; // 보고서 취합/이수율
}

export interface StaffLeaveRecord {
  id: string;
  date?: string; // YYYY-MM-DD (시작 날짜)
  endDate?: string; // YYYY-MM-DD (종료 날짜, 당일이면 생략/동일)
  staffName: string;
  roleTitle: string;
  leaveType: '출장' | '연가' | '병가' | '공가';
  timeRange: string;
  reason: string;
  needsSubstitute: boolean;
  substitutePeriods: string; // e.g. "3교시(5-1), 4교시(5-3)"
  substituteTeacher: string | null; // null = 미배정
}

export interface SpecialRoomBooking {
  id: string;
  roomName: string;
  requester: string;
  timeSlot: string;
  purpose: string;
  status: '대기' | '승인' | '반려';
}

export interface VisitorSchedule {
  id: string;
  name: string;
  organization: string;
  purpose: string;
  time: string;
  location: string;
  checkedIn: boolean;
}

export interface SafetyCheckItem {
  id: string;
  area: string;
  status: '양호' | '점검필요';
  lastChecked: string;
  note: string;
}

export interface PortalLink {
  id: string;
  name: string;
  shortDesc: string;
  url: string;
  iconKey: 'edufine' | 'neis' | 'school' | 'training' | 'calendar' | 'sheets' | 'hiclass' | 'edunet';
}

export interface MealDish {
  name: string;
  allergens: number[];
}

export interface MealInfo {
  date: string;
  schoolName: string;
  calories: string;
  dishes: MealDish[];
  source: 'empty' | 'neis-live';
}

export interface WeeklyMealDay {
  dayIdx: WeekdayIndex;
  date: string; // YYYY-MM-DD
  dayLabel: string; // 월~금
  calories: string;
  dishes: MealDish[];
}

export interface SchoolMemberAssignment {
  uid: string;
  schoolId: string;
  schoolName: string;
  displayName: string;
  role: DashboardRole;
  teacherType: TeacherAssignmentType;
  grade?: string;
  classNm?: string;
  specialistSubject?: string;
  specialistGrades?: string;
  assignmentKey: string;
  assignmentLabel: string;
  lastSyncedAtLabel?: string;
}

export type SchoolBoardCategory = '공지' | '협조' | '자료' | '자유';

export interface SchoolBoardPost {
  id: string;
  schoolId: string;
  authorUid: string;
  authorName: string;
  authorRoleLabel?: string;
  category: SchoolBoardCategory;
  title: string;
  content: string;
  pinned: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WeatherAirInfo {
  regionName: string;
  temperature: number;
  apparentTemp: number;
  weatherCode: number;
  weatherLabel: string;
  humidity: number;
  pm10: number;
  pm25: number;
  updatedAt: string;
  isLive: boolean;
}

export type TeacherAssignmentType = 'homeroom' | 'specialist';

export interface NeisSchoolSearchResult {
  officeCode: string;
  officeName: string;
  schoolCode: string;
  schoolName: string;
  address: string;
  phone?: string;
  gyeongnamRegion?: string;
}

export interface NeisConfig {
  officeCode: string;
  schoolCode: string;
  schoolName: string;
  address?: string;
  phone?: string;
}

export type ClockMode = 'analog' | 'digital';

export type AnalogClockThemeId =
  | 'classroom-wood'
  | 'swiss-rail'
  | 'bauhaus-minimal'
  | 'midnight-brass'
  | 'chalkboard-green';

export type DigitalClockThemeId =
  | 'flip-desk'
  | 'oled-obsidian'
  | 'retro-lcd'
  | 'warm-paper'
  | 'slate-teal';

export interface ClockPreferences {
  mode: ClockMode;
  analogTheme: AnalogClockThemeId;
  digitalTheme: DigitalClockThemeId;
  showSeconds: boolean;
  use24Hour: boolean;
}

export type StickyNotePaperColor =
  | 'canary'
  | 'neon-pink'
  | 'electric-blue'
  | 'lime-green'
  | 'sunburst-orange'
  | 'ultra-lavender'
  | 'aqua-mint'
  | 'kraft-brown';

export type StickyNoteInkColor =
  | 'charcoal'
  | 'navy'
  | 'crimson'
  | 'forest'
  | 'purple'
  | 'espresso';

export interface StickyMemoItem {
  id: string;
  title: string;
  content: string;
  contentHtml?: string;
  paperColor: StickyNotePaperColor;
  inkColor: StickyNoteInkColor;
  pinned?: boolean;
  updatedAt: string;
}

export interface DashboardVisibility {
  statusBar: boolean;
  clock: boolean;
  stickyMemo: boolean;
  // Homeroom cards
  timetable: boolean;
  dailySchedule: boolean;
  miniTools: boolean;
  todaySchedule: boolean;
  schedule: boolean;
  board: boolean;
  meal: boolean;
  weeklyMeal: boolean;
  attendanceNotes: boolean;
  tasks: boolean;
  portals: boolean;
  // Admin cards
  adminKpi: boolean;
  adminTimetable: boolean;
  adminSchedule: boolean;
  adminStaff: boolean;
  adminDocs: boolean;
  adminOps: boolean;
}

export type HomeroomWidgetId =
  | 'clock'
  | 'stickyMemo'
  | 'timetable'
  | 'dailySchedule'
  | 'miniTools'
  | 'todaySchedule'
  | 'schedule'
  | 'board'
  | 'meal'
  | 'weeklyMeal'
  | 'attendanceNotes'
  | 'tasks'
  | 'portals';

export type AdminWidgetId =
  | 'adminKpi'
  | 'adminTimetable'
  | 'clock'
  | 'stickyMemo'
  | 'dailySchedule'
  | 'board'
  | 'weeklyMeal'
  | 'todaySchedule'
  | 'adminSchedule'
  | 'adminStaff'
  | 'adminDocs'
  | 'adminOps';

export type BuiltInNavTabId =
  | 'dashboard'
  | 'calendar'
  | 'attendance'
  | 'students'
  | 'tasks'
  | 'timetable'
  | 'neis'
  | 'meals';

export interface CustomNavTab {
  id: string;
  label: string;
}

export interface TabWidgetConfig {
  homeroom: Record<string, HomeroomWidgetId[]>;
  admin: Record<string, AdminWidgetId[]>;
  customTabs: CustomNavTab[];
}

export interface PerTabLayoutEntry<T extends string> {
  colCount: 1 | 2 | 3 | 4;
  columns: T[][];
}

export interface PerTabLayoutMap {
  homeroom: Record<string, PerTabLayoutEntry<HomeroomWidgetId>>;
  admin: Record<string, PerTabLayoutEntry<AdminWidgetId>>;
}

export interface WidgetSettings {
  role: DashboardRole;
  teacherType: TeacherAssignmentType;
  schoolYear: string;       // e.g. "2026" | "2025"
  semester: '1' | '2';      // "1" | "2"
  gyeongnamRegion: string;  // e.g. "마산", "창원", "진해", ...
  grade: string;
  classNm: string;
  specialistSubject: string;
  specialistGrades: string;
  dockSide: DockSide;
  tabDisplayMode: TabDisplayMode;
  alwaysOnTop: boolean;
  opacity: number; // 0.45 to 1.0
  vibrancyBlur: boolean;
  themeMode: ThemeMode;
  themeId?: DashboardThemeId;
  dayThemeId?: DashboardThemeId;
  nightThemeId?: DashboardThemeId;
  shortcut: string;
  privacyBlurDefault: boolean;
  privacyBlur: boolean; // 학생 화면 보호 모드
  studentMenuLockEnabled?: boolean; // 학생 관리 메뉴 암호 잠금 사용 여부
  regionId: string;
  simulatedPeriod: number; // 1-6
  neisSynced: boolean;
  neisSyncedAt?: string;
  visibleWidgets: DashboardVisibility;
  windowWidth?: number;
  windowHeightRatio?: number;
  tabWidgetConfig?: TabWidgetConfig;
  tabLayouts?: PerTabLayoutMap;
}
