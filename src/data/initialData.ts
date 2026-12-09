import type {
  AdminTask,
  AdminWidgetId,
  CalendarEvent,
  ClockPreferences,
  DailyScheduleItem,
  DashboardThemeId,
  DashboardVisibility,
  HomeroomWidgetId,
  MealInfo,
  PortalLink,
  SafetyCheckItem,
  SpecialRoomBooking,
  StaffLeaveRecord,
  Student,
  StudentNote,
  TabWidgetConfig,
  TimetablePeriod,
  VisitorSchedule,
  WeeklyTimetable,
  WidgetSettings,
} from '../types/widget';

export interface DashboardThemeMeta {
  id: DashboardThemeId;
  category: 'day' | 'night';
  name: string;
  desc: string;
  canvasHex: string;
  surfaceHex: string;
  accentHex: string;
  textHex: string;
}

export const DASHBOARD_THEMES: DashboardThemeMeta[] = [
  // 주간 테마 5종 (Daytime Themes)
  {
    id: 'day-classic',
    category: 'day',
    name: '클래식 블루',
    desc: '화이트 캔버스와 선명한 에듀데스크 블루',
    canvasHex: '#F5F7FA',
    surfaceHex: '#FFFFFF',
    accentHex: '#2563EB',
    textHex: '#0F172A',
  },
  {
    id: 'day-chalkboard',
    category: 'day',
    name: '교실 칠판 그린',
    desc: '눈이 편안한 세이지 캔버스와 칠판 그린',
    canvasHex: '#EEF5F1',
    surfaceHex: '#FAFCFB',
    accentHex: '#0F766E',
    textHex: '#0D2922',
  },
  {
    id: 'day-warm-paper',
    category: 'day',
    name: '따뜻한 원목 교탁',
    desc: '크림 종이 질감과 따뜻한 앰버 브라운',
    canvasHex: '#F9F4EB',
    surfaceHex: '#FFFDF9',
    accentHex: '#C2410C',
    textHex: '#291D12',
  },
  {
    id: 'day-sakura',
    category: 'day',
    name: '봄날의 교정',
    desc: '화사한 파스텔 로즈와 소프트 코랄',
    canvasHex: '#FCF2F5',
    surfaceHex: '#FFFFFF',
    accentHex: '#E11D48',
    textHex: '#2A121B',
  },
  {
    id: 'day-lavender',
    category: 'day',
    name: '라벤더 노트',
    desc: '차분한 라벤더 미스트와 인디고 포인트',
    canvasHex: '#F3F2FA',
    surfaceHex: '#FDFCFF',
    accentHex: '#4F46E5',
    textHex: '#1A1635',
  },
  // 야간 테마 5종 (Nighttime Themes)
  {
    id: 'night-slate',
    category: 'night',
    name: '미드나잇 슬레이트',
    desc: '기본 딥 슬레이트와 스카이 블루 포인트',
    canvasHex: '#020617',
    surfaceHex: '#0F172A',
    accentHex: '#3B82F6',
    textHex: '#F8FAFC',
  },
  {
    id: 'night-obsidian',
    category: 'night',
    name: 'OLED 옵시디언',
    desc: '완전한 칠흑 블랙과 고대비 아쿠아 시안',
    canvasHex: '#000000',
    surfaceHex: '#0A0E14',
    accentHex: '#06B6D4',
    textHex: '#F1F5F9',
  },
  {
    id: 'night-forest',
    category: 'night',
    name: '야간 칠판 포레스트',
    desc: '짙은 다크 포레스트와 에메랄드 민트',
    canvasHex: '#04140F',
    surfaceHex: '#09221A',
    accentHex: '#10B981',
    textHex: '#ECFDF5',
  },
  {
    id: 'night-aurora',
    category: 'night',
    name: '오로라 인디고',
    desc: '깊은 밤하늘 네이비와 바이올렛 오로라',
    canvasHex: '#09081A',
    surfaceHex: '#13112E',
    accentHex: '#8B5CF6',
    textHex: '#F5F3FF',
  },
  {
    id: 'night-espresso',
    category: 'night',
    name: '에스프레소 앰버',
    desc: '눈부심을 줄인 다크 브라운과 웜 앰버',
    canvasHex: '#120D0A',
    surfaceHex: '#1D1510',
    accentHex: '#F59E0B',
    textHex: '#FEF3C7',
  },
];

export const ALLERGEN_MAP: Record<number, string> = {
  1: '난류',
  2: '우유',
  3: '메밀',
  4: '땅콩',
  5: '대두',
  6: '밀',
  7: '고등어',
  8: '게',
  9: '새우',
  10: '돼지고기',
  11: '복숭아',
  12: '토마토',
  13: '아황산류',
  14: '호두',
  15: '닭고기',
  16: '쇠고기',
  17: '오징어',
  18: '조개류',
  19: '잣',
};

export const EDUCATION_OFFICES = [
  { code: 'S10', name: '경상남도교육청' },
  { code: 'B10', name: '서울특별시교육청' },
  { code: 'C10', name: '부산광역시교육청' },
  { code: 'D10', name: '대구광역시교육청' },
  { code: 'E10', name: '인천광역시교육청' },
  { code: 'F10', name: '광주광역시교육청' },
  { code: 'G10', name: '대전광역시교육청' },
  { code: 'H10', name: '울산광역시교육청' },
  { code: 'I10', name: '세종특별자치시교육청' },
  { code: 'J10', name: '경기도교육청' },
  { code: 'K10', name: '강원특별자치도교육청' },
  { code: 'M10', name: '충청북도교육청' },
  { code: 'N10', name: '충청남도교육청' },
  { code: 'P10', name: '전북특별자치도교육청' },
  { code: 'Q10', name: '전라남도교육청' },
  { code: 'R10', name: '경상북도교육청' },
  { code: 'T10', name: '제주특별자치도교육청' },
] as const;

export const GYEONGNAM_REGION_GROUPS = [
  { label: '창원권', regions: ['창원', '마산', '진해'] },
  { label: '시 단위', regions: ['진주', '통영', '사천', '김해', '밀양', '거제', '양산'] },
  { label: '군 단위', regions: ['의령', '함안', '창녕', '고성', '남해', '하동', '산청', '함양', '거창', '합천'] },
] as const;

export const ALL_GYEONGNAM_REGIONS: string[] = GYEONGNAM_REGION_GROUPS.flatMap((g) => [...g.regions]);

export const KOREAN_REGIONS = [
  { id: 'changwon', name: '경남 창원·마산', lat: 35.2279, lon: 128.6811 },
  { id: 'gimhae', name: '경남 김해', lat: 35.2285, lon: 128.8894 },
  { id: 'jinju', name: '경남 진주', lat: 35.1802, lon: 128.1076 },
  { id: 'geoje', name: '경남 거제·통영', lat: 34.8806, lon: 128.6211 },
  { id: 'seoul', name: '서울 종로', lat: 37.5729, lon: 126.9794 },
  { id: 'gyeonggi', name: '경기 수원', lat: 37.2636, lon: 127.0286 },
  { id: 'incheon', name: '인천 남동', lat: 37.4486, lon: 126.7315 },
  { id: 'busan', name: '부산 연제', lat: 35.1763, lon: 129.0798 },
  { id: 'daegu', name: '대구 중구', lat: 35.8693, lon: 128.6062 },
  { id: 'daejeon', name: '대전 서구', lat: 36.3554, lon: 127.3838 },
  { id: 'gwangju', name: '광주 서구', lat: 35.152, lon: 126.8895 },
  { id: 'jeju', name: '제주 시내', lat: 33.4996, lon: 126.5312 },
];

export const SPECIALIST_SUBJECTS = [
  '영어',
  '체육',
  '음악',
  '미술',
  '과학',
  '도덕',
  '실과',
] as const;

function getAutoAcademicYearAndSemester(): { schoolYear: string; semester: '1' | '2' } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const schoolYear = m <= 2 ? String(y - 1) : String(y);
  const semester: '1' | '2' = m >= 3 && m <= 8 ? '1' : '2';
  return { schoolYear, semester };
}

const autoTerm = getAutoAcademicYearAndSemester();

export const DEFAULT_DASHBOARD_VISIBILITY: DashboardVisibility = {
  statusBar: true,
  clock: true,
  stickyMemo: true,
  timetable: true,
  dailySchedule: true,
  miniTools: true,
  todaySchedule: true,
  schedule: true,
  board: true,
  meal: true,
  weeklyMeal: true,
  attendanceNotes: true,
  tasks: true,
  portals: true,
  adminKpi: true,
  adminTimetable: true,
  adminSchedule: true,
  adminStaff: true,
  adminDocs: true,
  adminOps: true,
};

export const DEFAULT_HOMEROOM_TAB_WIDGETS: Record<string, HomeroomWidgetId[]> = {
  dashboard: [
    'todaySchedule',
    'schedule',
    'attendanceNotes',
    'tasks',
    'timetable',
    'meal',
    'stickyMemo',
    'board',
    'portals',
    'clock',
    'dailySchedule',
    'miniTools',
    'weeklyMeal',
  ],
  calendar: ['todaySchedule', 'schedule', 'dailySchedule', 'clock'],
  attendance: ['attendanceNotes', 'miniTools'],
  tasks: ['tasks', 'stickyMemo', 'board'],
  timetable: ['timetable', 'dailySchedule', 'miniTools', 'clock'],
  meals: ['meal', 'weeklyMeal'],
};

export const DEFAULT_ADMIN_TAB_WIDGETS: Record<string, AdminWidgetId[]> = {
  dashboard: [
    'adminKpi',
    'todaySchedule',
    'adminSchedule',
    'adminStaff',
    'adminDocs',
    'adminTimetable',
    'stickyMemo',
    'dailySchedule',
    'weeklyMeal',
    'board',
    'adminOps',
    'clock',
  ],
  calendar: ['todaySchedule', 'adminSchedule', 'dailySchedule', 'clock'],
  attendance: ['adminStaff', 'adminSchedule'],
  tasks: ['adminDocs', 'stickyMemo', 'board', 'adminOps'],
  timetable: ['adminTimetable', 'dailySchedule', 'clock'],
  meals: ['weeklyMeal'],
};

export const DEFAULT_TAB_WIDGET_CONFIG: TabWidgetConfig = {
  homeroom: DEFAULT_HOMEROOM_TAB_WIDGETS,
  admin: DEFAULT_ADMIN_TAB_WIDGETS,
  customTabs: [],
};

export const DEFAULT_CLOCK_PREFERENCES: ClockPreferences = {
  mode: 'analog',
  analogTheme: 'classroom-wood',
  digitalTheme: 'flip-desk',
  showSeconds: true,
  use24Hour: false,
};

export const DEFAULT_SETTINGS: WidgetSettings = {
  role: 'homeroom',
  teacherType: 'homeroom',
  schoolYear: autoTerm.schoolYear,
  semester: autoTerm.semester,
  gyeongnamRegion: '마산',
  grade: '5',
  classNm: '2',
  specialistSubject: '영어',
  specialistGrades: '5~6학년',
  dockSide: 'right',
  tabDisplayMode: 'hover',
  alwaysOnTop: true,
  opacity: 0.96,
  vibrancyBlur: true,
  themeMode: 'light',
  themeId: 'day-classic',
  dayThemeId: 'day-classic',
  nightThemeId: 'night-slate',
  shortcut: 'Alt + Space',
  privacyBlurDefault: true,
  privacyBlur: true,
  studentMenuLockEnabled: false,
  regionId: 'changwon',
  simulatedPeriod: 2,
  neisSynced: false,
  visibleWidgets: DEFAULT_DASHBOARD_VISIBILITY,
  windowWidth: 1360,
  windowHeightRatio: 0.98,
  tabWidgetConfig: DEFAULT_TAB_WIDGET_CONFIG,
};

export const PERIOD_SLOT_TIMES: Record<number, { start: string; end: string }> = {
  1: { start: '09:00', end: '09:40' },
  2: { start: '09:50', end: '10:30' },
  3: { start: '10:40', end: '11:20' },
  4: { start: '11:30', end: '12:10' },
  5: { start: '13:00', end: '13:40' },
  6: { start: '13:50', end: '14:30' },
};

export const DEFAULT_DAILY_SCHEDULE: DailyScheduleItem[] = [
  { id: 'ds-morning', kind: 'slot', label: '학급자율활동', startTime: '08:40', endTime: '09:00', duration: "20'" },
  { id: 'ds-p1', kind: 'slot', label: '1 교시', startTime: '09:00', endTime: '09:40', duration: "40'", periodNumber: 1 },
  { id: 'ds-p2', kind: 'slot', label: '2 교시', startTime: '09:50', endTime: '10:30', duration: "40'", periodNumber: 2 },
  { id: 'ds-p3', kind: 'slot', label: '3 교시', startTime: '10:40', endTime: '11:20', duration: "40'", periodNumber: 3 },
  { id: 'ds-p4', kind: 'slot', label: '4 교시', startTime: '11:30', endTime: '12:10', duration: "40'", periodNumber: 4 },
  { id: 'ds-lunch', kind: 'slot', label: '점심시간', startTime: '12:10', endTime: '13:00', duration: "50'", highlight: true },
  { id: 'ds-p5', kind: 'slot', label: '5 교시', startTime: '13:00', endTime: '13:40', duration: "40'", periodNumber: 5 },
  { id: 'ds-p6', kind: 'slot', label: '6 교시', startTime: '13:50', endTime: '14:30', duration: "40'", periodNumber: 6 },
];

export const DEFAULT_DAILY_SCHEDULE_NOTES: string[] = [
  '우유 급식 : 1교시 후 실시',
  '급식순서 : 1~6학년(12:10), 학년별 순차',
  '학습 시간은 40분(1교시당)이 원칙이며, 교육활동 상황에 따라 융통성 있게 운영할 수 있다.',
  '모든 계획의 시작과 마침은 방송음악으로 알린다.',
];

export const DEFAULT_HOMEROOM_LAYOUT: HomeroomWidgetId[][] = [
  ['clock', 'stickyMemo', 'timetable', 'dailySchedule', 'miniTools'],
  ['todaySchedule', 'schedule', 'board', 'meal', 'weeklyMeal'],
  ['attendanceNotes', 'tasks', 'portals'],
];

export const DEFAULT_ADMIN_LAYOUT: AdminWidgetId[][] = [
  ['adminKpi'],
  ['clock', 'stickyMemo', 'dailySchedule', 'board'],
  ['todaySchedule', 'adminTimetable', 'adminSchedule', 'weeklyMeal'],
  ['adminStaff', 'adminDocs', 'adminOps'],
];

function makeEmptyDayPeriods(): TimetablePeriod[] {
  return [1, 2, 3, 4, 5, 6].map((period) => ({
    period,
    startTime: PERIOD_SLOT_TIMES[period].start,
    endTime: PERIOD_SLOT_TIMES[period].end,
    subject: '',
  }));
}

export function createEmptyWeeklyTimetable(): WeeklyTimetable {
  return {
    0: makeEmptyDayPeriods(),
    1: makeEmptyDayPeriods(),
    2: makeEmptyDayPeriods(),
    3: makeEmptyDayPeriods(),
    4: makeEmptyDayPeriods(),
  };
}

export const INITIAL_WEEKLY_TIMETABLE: WeeklyTimetable = createEmptyWeeklyTimetable();

export function buildSpecialistWeeklyTimetable(_subject: string): WeeklyTimetable {
  return createEmptyWeeklyTimetable();
}

export const INITIAL_TIMETABLE: TimetablePeriod[] = makeEmptyDayPeriods();

export const INITIAL_STUDENTS: Student[] = [];

export const INITIAL_STUDENT_NOTES: StudentNote[] = [];

export const INITIAL_CALENDAR_EVENTS: CalendarEvent[] = [];

export const INITIAL_ADMIN_TASKS: AdminTask[] = [];

export const INITIAL_STAFF_LEAVES: StaffLeaveRecord[] = [];

export const INITIAL_ROOM_BOOKINGS: SpecialRoomBooking[] = [];

export const INITIAL_VISITORS: VisitorSchedule[] = [];

export const INITIAL_SAFETY_ITEMS: SafetyCheckItem[] = [];

export const INITIAL_PORTALS: PortalLink[] = [
  {
    id: 'p-edufine',
    name: 'K-에듀파인',
    shortDesc: '공문·품의',
    url: 'https://www.klef.go.kr',
    iconKey: 'edufine',
  },
  {
    id: 'p-neis',
    name: 'NEIS 나이스',
    shortDesc: '출결·생기부',
    url: 'https://www.neis.go.kr',
    iconKey: 'neis',
  },
  {
    id: 'p-school',
    name: '학교 홈페이지',
    shortDesc: '공지·통신문',
    url: 'https://www.schoolinfo.go.kr',
    iconKey: 'school',
  },
  {
    id: 'p-training',
    name: '중앙교육연수원',
    shortDesc: '직무연수',
    url: 'https://www.neti.go.kr',
    iconKey: 'training',
  },
  {
    id: 'p-calendar',
    name: '구글 캘린더',
    shortDesc: '학교 공유일정',
    url: 'https://calendar.google.com',
    iconKey: 'calendar',
  },
  {
    id: 'p-sheets',
    name: '구글 시트',
    shortDesc: '보고·취합',
    url: 'https://sheets.google.com',
    iconKey: 'sheets',
  },
  {
    id: 'p-hiclass',
    name: '하이클래스',
    shortDesc: '학급 알림장',
    url: 'https://www.hiclass.net',
    iconKey: 'hiclass',
  },
  {
    id: 'p-edunet',
    name: '에듀넷',
    shortDesc: '교과 수업자료',
    url: 'https://www.edunet.net',
    iconKey: 'edunet',
  },
];

export const EMPTY_MEAL: MealInfo = {
  date: '',
  schoolName: '',
  calories: '',
  source: 'empty',
  dishes: [],
};
