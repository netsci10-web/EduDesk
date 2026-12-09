import * as XLSX from 'xlsx';

export type WorkSyncLeaveType =
  | '연가'
  | '병가'
  | '공가'
  | '특별휴가'
  | '41조'
  | '조퇴'
  | '외출'
  | '출장'
  | '기타';

export const WORKSYNC_LEAVE_TYPES: WorkSyncLeaveType[] = [
  '연가',
  '병가',
  '공가',
  '특별휴가',
  '41조',
  '조퇴',
  '외출',
  '출장',
  '기타',
];

export const WORKSYNC_TYPE_BADGE: Record<string, string> = {
  연가: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  병가: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
  공가: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
  특별휴가: 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/60 dark:text-pink-300 dark:border-pink-800',
  '41조': 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
  출장: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  조퇴: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  외출: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
  기타: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  정상근무: 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800',
};

export const WORKSYNC_TYPE_DOT: Record<string, string> = {
  연가: 'bg-blue-500',
  병가: 'bg-red-500',
  공가: 'bg-purple-500',
  특별휴가: 'bg-pink-500',
  '41조': 'bg-teal-500',
  출장: 'bg-emerald-500',
  조퇴: 'bg-amber-500',
  외출: 'bg-orange-500',
  기타: 'bg-slate-400',
};

export interface WorkSyncStaff {
  id: string;
  department: string;
  position: string;
  name: string;
}

export interface WorkSyncEvent {
  id: string;
  name: string;
  position?: string;
  title?: string;
  start: string; // ISO string
  end: string; // ISO string
  type: WorkSyncLeaveType;
  originalStatus: string;
  details: string;
  hasAttachment: boolean;
  tripType?: string;
  tripPlace?: string;
  tripDuration?: string;
}

export interface WorkSyncParsedPreview {
  name: string;
  status: string;
  period: string;
  reason: string;
  department: string;
  position: string;
  hasAttachment: boolean;
  tripType?: string;
  tripPlace?: string;
  tripDuration?: string;
}

export interface WorkSyncVacationConfig {
  summerStart: string;
  summerEnd: string;
  winterStart: string;
  winterEnd: string;
  activeStart: string;
  activeEnd: string;
  defaultStatus: '근무' | '41조' | '없음';
}

const KEY_DEPTS = 'work_schedule_departments';
const KEY_STAFF = 'work_schedule_staff';
const KEY_EVENTS = 'work_schedule_events';
const KEY_VAC_SUMMER_START = 'vacation_summer_start';
const KEY_VAC_SUMMER_END = 'vacation_summer_end';
const KEY_VAC_WINTER_START = 'vacation_winter_start';
const KEY_VAC_WINTER_END = 'vacation_winter_end';
const KEY_VAC_START = 'vacation_start_date';
const KEY_VAC_END = 'vacation_end_date';
const KEY_VAC_DEFAULT = 'vacation_default_status';

const WORKSYNC_UPDATE_EVENT = 'edudesk-worksync-updated';

export function emitWorkSyncUpdate(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WORKSYNC_UPDATE_EVENT));
  }
}

export function subscribeWorkSyncUpdates(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(WORKSYNC_UPDATE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(WORKSYNC_UPDATE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function normalizePosition(pos?: string): string {
  if (!pos) return '-';
  return String(pos)
    .trim()
    .replace(/초등학교장/g, '교장')
    .replace(/초등학교교감/g, '교감')
    .replace(/초등학교교사/g, '교사')
    .replace(/특수학교교사/g, '특수교사');
}

export function getPositionRank(pos?: string): number {
  if (!pos) return 99;
  const x = pos.trim();
  if (x.includes('교장')) return 1;
  if (x.includes('교감')) return 2;
  if (
    x.includes('실무원') ||
    x.includes('상담사') ||
    x.includes('공무직') ||
    x.includes('조리사') ||
    x.includes('조리원')
  ) {
    return 8;
  }
  if (
    x.includes('특수교사') ||
    x.includes('보건교사') ||
    x.includes('영양교사') ||
    x.includes('사서교사') ||
    x.includes('상담교사')
  ) {
    return 4;
  }
  if (x.includes('교사')) return 3;
  if (x.includes('행정실장')) return 5;
  if (x.includes('지방교육행정주사') || x.includes('주무관')) return 6;
  if (/\d+급/.test(x)) return 7;
  return 10;
}

export function getLeaveTypeRank(type: string): number {
  switch (type) {
    case '연가':
      return 1;
    case '병가':
      return 2;
    case '공가':
      return 3;
    case '특별휴가':
      return 4;
    case '41조':
      return 5;
    case '출장':
      return 6;
    case '기타':
      return 7;
    case '조퇴':
      return 8;
    case '외출':
      return 9;
    default:
      return 99;
  }
}

export function classifyLeaveType(raw?: string): WorkSyncLeaveType {
  if (!raw) return '기타';
  const x = String(raw).replace(/\s/g, '');
  if (x.includes('41조')) return '41조';
  if (
    x.includes('특별휴가') ||
    x.includes('경조사') ||
    x.includes('출산') ||
    x.includes('난임') ||
    x.includes('보건휴가') ||
    x.includes('모성보호') ||
    x.includes('육아시간') ||
    x.includes('장기재직') ||
    x.includes('수업휴가') ||
    x.includes('재해구호') ||
    x.includes('포상') ||
    x.includes('가족돌봄') ||
    x.includes('임신검진') ||
    x.includes('교육활동')
  ) {
    return '특별휴가';
  }
  if (x.includes('연가') || x.includes('휴가')) return '연가';
  if (x.includes('병가') || x.includes('병조퇴')) return '병가';
  if (x.includes('출장')) return '출장';
  if (x.includes('조퇴')) return '조퇴';
  if (x.includes('외출')) return '외출';
  if (x.includes('공가')) return '공가';
  return '기타';
}

export function abbreviateVacationStatus(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (s.includes('41조')) return '41조';
  if (s.includes('관외출장')) return '관외';
  if (s.includes('관내출장')) return '관내';
  if (s.includes('출장')) return '출장';
  if (s.includes('병가') || s.includes('병조퇴')) return '병가';
  if (s.includes('공가')) return '공가';
  if (s.includes('육아')) return '육아';
  if (s.includes('모성')) return '모성';
  if (s.includes('경조')) return '경조';
  if (s.includes('가족돌봄')) return '돌봄';
  if (s.includes('특별휴가')) return '특휴';
  if (s.includes('연가')) return '연가';
  if (s.includes('조퇴')) return '조퇴';
  if (s.includes('외출')) return '외출';
  return s.slice(0, 3);
}

export function formatIsoDate(d: Date): string {
  if (!d || isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function formatHHMM(d: Date): string {
  if (!d || isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function clampDateToYear(d: Date, year: number): Date {
  const isMidnight = d.getHours() === 0 && d.getMinutes() === 0;
  const startMin = new Date(year, 0, 1, 0, 0, 0);
  const startWork = new Date(year, 0, 1, 9, 0, 0);
  const endMin = new Date(year, 11, 31, 0, 0, 0);
  const endWork = new Date(year, 11, 31, 17, 0, 0);
  if (d < startMin) return isMidnight ? startMin : startWork;
  if (d > new Date(year, 11, 31, 23, 59, 59)) return isMidnight ? endMin : endWork;
  return d;
}

export function calcWorkMinutes(start: Date, end: Date): number {
  if (!(start instanceof Date) || !(end instanceof Date) || isNaN(start.getTime()) || isNaN(end.getTime())) {
    return 0;
  }
  const diff = end.getTime() - start.getTime();
  if (diff < 0) return 0;
  const startZero = start.getHours() === 0 && start.getMinutes() === 0;
  const endZero = end.getHours() === 0 && end.getMinutes() === 0;
  if (startZero && endZero) {
    return (Math.round(diff / 86400000) + 1) * 480;
  }
  if (formatIsoDate(start) === formatIsoDate(end)) {
    return Math.floor(diff / 60000);
  }
  const sDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const eDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  const totalDays = Math.round((eDay.getTime() - sDay.getTime()) / 86400000) + 1;
  let mins = 0;
  for (let i = 0; i < totalDays; i++) {
    if (i === 0) {
      const rem = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 17, 0).getTime() - start.getTime();
      mins += rem > 0 ? Math.floor(rem / 60000) : 0;
    } else if (i === totalDays - 1) {
      const begin = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 9, 0);
      const rem = end.getTime() - begin.getTime();
      mins += rem > 0 ? Math.floor(rem / 60000) : 0;
    } else {
      mins += 480;
    }
  }
  return mins;
}

export function formatWorkDuration(mins: number): string {
  if (!mins || mins <= 0) return '0일 0시간 0분';
  const days = Math.floor(mins / 480);
  const hours = Math.floor((mins % 480) / 60);
  const rem = mins % 60;
  return `${days}일 ${hours}시간 ${rem}분`;
}

export function requiresEvidenceDoc(type: string, originalStatus = '', details = ''): boolean {
  if (type === '공가') return true;
  if (type === '특별휴가') {
    const text = `${originalStatus} ${details}`;
    return text.includes('가족돌봄') || text.includes('경조사');
  }
  return false;
}

export function sortStaffList(list: WorkSyncStaff[], by: 'position' | 'name' = 'position'): WorkSyncStaff[] {
  return [...list].sort((a, b) => {
    if (by === 'name') return a.name.localeCompare(b.name, 'ko');
    const ra = getPositionRank(a.position);
    const rb = getPositionRank(b.position);
    return ra !== rb ? ra - rb : a.name.localeCompare(b.name, 'ko');
  });
}

export function loadWorkSyncDepartments(defaultSchoolName?: string): string[] {
  try {
    const raw = localStorage.getItem(KEY_DEPTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(String).filter(Boolean);
      }
    }
  } catch {
    // ignore
  }
  const fallback =
    defaultSchoolName && defaultSchoolName !== '학교를 선택하세요'
      ? defaultSchoolName
      : '마산중앙초등학교';
  return [fallback];
}

export function saveWorkSyncDepartments(depts: string[]): void {
  try {
    localStorage.setItem(KEY_DEPTS, JSON.stringify(depts));
    emitWorkSyncUpdate();
  } catch {
    // ignore
  }
}

export function loadWorkSyncStaff(): WorkSyncStaff[] {
  try {
    const raw = localStorage.getItem(KEY_STAFF);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item) => item && item.name)
          .map((item) => ({
            id: String(item.id || `${Date.now()}-${Math.random()}`),
            department: String(item.department || '마산중앙초등학교'),
            position: normalizePosition(item.position || '교사'),
            name: String(item.name).trim(),
          }));
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveWorkSyncStaff(staff: WorkSyncStaff[]): void {
  try {
    localStorage.setItem(KEY_STAFF, JSON.stringify(staff));
    emitWorkSyncUpdate();
  } catch {
    // ignore
  }
}

export function loadWorkSyncEvents(): WorkSyncEvent[] {
  try {
    const raw = localStorage.getItem(KEY_EVENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item) => item && item.name && item.start)
          .map((item) => ({
            id: String(item.id || `${Date.now()}-${Math.random()}`),
            name: String(item.name).trim(),
            position: item.position ? normalizePosition(item.position) : undefined,
            title: item.title ? String(item.title) : undefined,
            start: new Date(item.start).toISOString(),
            end: new Date(item.end || item.start).toISOString(),
            type: WORKSYNC_LEAVE_TYPES.includes(item.type)
              ? item.type
              : classifyLeaveType(item.originalStatus || item.type),
            originalStatus: String(item.originalStatus || item.type || '기타'),
            details: String(item.details || ''),
            hasAttachment: Boolean(item.hasAttachment),
            tripType: item.tripType ? String(item.tripType) : undefined,
            tripPlace: item.tripPlace ? String(item.tripPlace) : undefined,
            tripDuration: item.tripDuration ? String(item.tripDuration) : undefined,
          }));
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveWorkSyncEvents(events: WorkSyncEvent[]): void {
  try {
    localStorage.setItem(KEY_EVENTS, JSON.stringify(events));
    emitWorkSyncUpdate();
  } catch {
    // ignore
  }
}

export function loadWorkSyncVacationConfig(year = new Date().getFullYear()): WorkSyncVacationConfig {
  const summerStart = localStorage.getItem(KEY_VAC_SUMMER_START) || `${year}-07-20`;
  const summerEnd = localStorage.getItem(KEY_VAC_SUMMER_END) || `${year}-08-21`;
  const winterStart = localStorage.getItem(KEY_VAC_WINTER_START) || `${year + 1}-01-02`;
  const winterEnd = localStorage.getItem(KEY_VAC_WINTER_END) || `${year + 1}-02-28`;
  const activeStart = localStorage.getItem(KEY_VAC_START) || summerStart;
  const activeEnd = localStorage.getItem(KEY_VAC_END) || summerEnd;
  const rawDefault = localStorage.getItem(KEY_VAC_DEFAULT);
  const defaultStatus: '근무' | '41조' | '없음' =
    rawDefault === '근무' || rawDefault === '41조' || rawDefault === '없음'
      ? rawDefault
      : '근무';
  return {
    summerStart,
    summerEnd,
    winterStart,
    winterEnd,
    activeStart,
    activeEnd,
    defaultStatus,
  };
}

export function saveWorkSyncVacationConfig(cfg: WorkSyncVacationConfig): void {
  try {
    localStorage.setItem(KEY_VAC_SUMMER_START, cfg.summerStart);
    localStorage.setItem(KEY_VAC_SUMMER_END, cfg.summerEnd);
    localStorage.setItem(KEY_VAC_WINTER_START, cfg.winterStart);
    localStorage.setItem(KEY_VAC_WINTER_END, cfg.winterEnd);
    localStorage.setItem(KEY_VAC_START, cfg.activeStart);
    localStorage.setItem(KEY_VAC_END, cfg.activeEnd);
    localStorage.setItem(KEY_VAC_DEFAULT, cfg.defaultStatus);
  } catch {
    // ignore
  }
}

export function parseNeisPeriodRange(periodText: string): { start: Date; end: Date } {
  const parseSingle = (text: string): Date | null => {
    const nums = String(text || '').match(/\d+/g);
    if (!nums || nums.length < 3) return null;
    return new Date(
      Number(nums[0]),
      Number(nums[1]) - 1,
      Number(nums[2]),
      Number(nums[3] || 0),
      Number(nums[4] || 0)
    );
  };
  if (!periodText) {
    const now = new Date();
    return { start: now, end: now };
  }
  const parts = String(periodText)
    .split('~')
    .map((p) => p.trim());
  const start = parseSingle(parts[0]) || new Date();
  const end = (parts[1] ? parseSingle(parts[1]) : start) || start;
  return { start, end };
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseCsvRows(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const lines: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '"') inQuotes = !inQuotes;
    if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && cleaned[i + 1] === '\n') i++;
      if (cur.trim()) lines.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines.map(parseCsvLine);
}

async function decodeTextFileSmart(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buf);
  if (!utf8.includes('\uFFFD')) return utf8;
  try {
    return new TextDecoder('euc-kr').decode(buf);
  } catch {
    return utf8;
  }
}

async function readSpreadsheetRows(file: File): Promise<string[][]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv')) {
    const text = await decodeTextFileSmart(file);
    return parseCsvRows(text);
  }
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: false });
  return raw
    .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '').trim()) : []))
    .filter((r) => r.some((c) => c.length > 0));
}

export async function parseNeisAttendanceUpload(
  file: File,
  mode: 'period' | 'trip',
  staff: WorkSyncStaff[],
  departments: string[]
): Promise<{ items: WorkSyncParsedPreview[]; error?: string }> {
  const rows = await readSpreadsheetRows(file);
  if (rows.length < 2) {
    return { items: [], error: '파일 내용이 비어 있거나 데이터 행이 없습니다.' };
  }

  // Locate header row (within first 8 rows)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(8, rows.length); i++) {
    const compact = rows[i].map((c) => c.replace(/\s+/g, ''));
    const matchesPeriod = compact.some((c) => c.includes('종별') || c.includes('근무상황'));
    const matchesTrip = compact.some(
      (c) => c.includes('출장종류') || c.includes('출장지') || c.includes('출장목적') || c.includes('출장기간')
    );
    if ((mode === 'period' && matchesPeriod) || (mode === 'trip' && matchesTrip)) {
      headerRowIdx = i;
      break;
    }
  }

  const header = rows[headerRowIdx].map((c) => c.replace(/\s+/g, ''));
  const isPeriodFile = header.some((c) => c.includes('종별') || c.includes('근무상황'));
  const isTripFile = header.some(
    (c) => c.includes('출장종류') || c.includes('출장지') || c.includes('출장목적') || c.includes('출장기간')
  );

  if ((mode === 'period' && !isPeriodFile) || (mode === 'trip' && !isTripFile)) {
    return {
      items: [],
      error:
        mode === 'period'
          ? '기간별 현황(근무상황목록) 파일 형식이 아닙니다. [출장 현황] 탭을 확인해 주세요.'
          : '출장 현황(출장목록) 파일 형식이 아닙니다. [기간별 현황] 탭을 확인해 주세요.',
    };
  }

  const matchStaff = (rawName: string): WorkSyncStaff | null => {
    if (!rawName) return null;
    const clean = rawName
      .replace(/^(성명|신청자|근무자)\s*[:：]?\s*/, '')
      .split(/[\r\n(（/]/)[0]
      .replace(/\s+/g, '')
      .trim();
    if (!clean) return null;
    return staff.find((s) => s.name.replace(/\s+/g, '').trim() === clean) ?? null;
  };

  const items: WorkSyncParsedPreview[] = [];
  const dataRows = rows.slice(headerRowIdx + 1);

  if (mode === 'period') {
    const idxApproval = header.findIndex((c) => c.includes('결재') || c.includes('승인'));
    const idxAttach = header.findIndex((c) => c.includes('첨부'));
    const idxName = header.findIndex((c) => c.includes('성명'));
    const idxPeriod = header.findIndex((c) => c.includes('기간'));
    const idxStatus = header.findIndex((c) => c.includes('종별') || c.includes('근무상황'));
    const idxReason = header.findIndex((c) => c.includes('사유'));
    const idxDept = header.findIndex((c) => c.includes('부서'));
    const idxPos = header.findIndex(
      (c) => c.includes('직급') || c.includes('직위') || c.includes('직종')
    );

    for (const row of dataRows) {
      const rawName = idxName !== -1 ? row[idxName] || '' : '';
      if (!rawName.trim()) continue;
      const found = matchStaff(rawName);
      const cleanName = rawName
        .replace(/^(성명|신청자|근무자)\s*[:：]?\s*/, '')
        .split(/[\r\n(（/]/)[0]
        .trim();
      const name = found ? found.name : cleanName;
      const status = idxStatus !== -1 ? row[idxStatus] || '' : '';
      const approval = idxApproval !== -1 ? row[idxApproval] || '' : '완결';

      if (
        name &&
        status &&
        !status.includes('정상') &&
        approval.includes('완결') &&
        !approval.includes('취소')
      ) {
        const position = found ? found.position : normalizePosition(idxPos !== -1 ? row[idxPos] || '교사' : '교사');
        const rawDept = idxDept !== -1 && row[idxDept] ? row[idxDept].trim() : '';
        const department = found
          ? found.department
          : rawDept && rawDept !== '-'
          ? rawDept
          : departments[0] || '-';
        const attachVal = idxAttach !== -1 ? row[idxAttach] || '' : '';
        items.push({
          name,
          status,
          period: idxPeriod !== -1 ? row[idxPeriod] || '' : '',
          reason: idxReason !== -1 ? row[idxReason] || '-' : '-',
          department,
          position,
          hasAttachment: String(attachVal).includes('확인'),
        });
      }
    }
  } else {
    const idxApproval = header.findIndex(
      (c) => c.includes('결재상태') || c.includes('결재') || c.includes('상태')
    );
    const idxDelete = header.findIndex((c) => c.includes('삭제'));
    const idxApplicant = header.findIndex((c) => c.includes('신청자'));
    const idxMembers = header.findIndex((c) => c.includes('출장인원'));
    const idxTripType = header.findIndex((c) => c.includes('출장종류'));
    const idxTripPlace = header.findIndex((c) => c.includes('출장지'));
    const idxPurpose = header.findIndex((c) => c.includes('출장목적') || c.includes('목적'));
    const idxPeriod = header.findIndex((c) => c.includes('출장기간') || c.includes('기간'));
    const idxDays = header.findIndex((c) => c.includes('일수'));
    const idxDept = header.findIndex(
      (c) =>
        (c === '부서' || c === '소속부서' || c === '소속' || c.includes('부서')) &&
        !c.includes('신청')
    );
    const idxApplyDept = header.findIndex(
      (c) =>
        c.includes('신청당시부서') ||
        c.includes('신청시부서') ||
        c.includes('신청부서') ||
        (c.includes('신청') && (c.includes('부서') || c.includes('소속')))
    );

    for (const row of dataRows) {
      if (!row.length || row.every((c) => !c.trim())) continue;
      const approval = idxApproval !== -1 ? row[idxApproval] || '' : '완결';
      const delState = idxDelete !== -1 ? row[idxDelete] || '' : '미삭제';
      const isApproved = approval.includes('완결') && !approval.includes('취소');
      const isNotDeleted =
        delState === '' || delState.includes('미삭제') || !delState.includes('삭제');
      if (!isApproved || !isNotDeleted) continue;

      if (idxDept !== -1 && idxApplyDept !== -1) {
        const d1 = (row[idxDept] || '').replace(/\s+/g, '').trim();
        const d2 = (row[idxApplyDept] || '').replace(/\s+/g, '').trim();
        if (d1 && d2 && d1 !== d2) continue;
      }

      const applicant = idxApplicant !== -1 ? row[idxApplicant] || '' : '';
      const members = idxMembers !== -1 ? row[idxMembers] || '' : '';
      let targetRaw = applicant;
      if (!targetRaw && members) {
        targetRaw = members.replace(/외\s*\d*명?/g, '').split(/[,;\n\r]/)[0];
      }
      if (!targetRaw || !targetRaw.trim()) continue;

      const found = matchStaff(targetRaw);
      const cleanName = targetRaw
        .replace(/^(성명|신청자|근무자)\s*[:：]?\s*/, '')
        .split(/[\r\n(（/]/)[0]
        .trim();
      const name = found ? found.name : cleanName;
      if (!name) continue;

      const tripType = idxTripType !== -1 ? row[idxTripType] || '출장' : '출장';
      const tripPlace = idxTripPlace !== -1 ? row[idxTripPlace] || '' : '';
      const purpose = idxPurpose !== -1 ? row[idxPurpose] || '출장' : '출장';
      const period = idxPeriod !== -1 ? row[idxPeriod] || '' : '';
      const tripDuration = idxDays !== -1 ? row[idxDays] || '' : '';
      const rawDept =
        idxDept !== -1 && row[idxDept]
          ? row[idxDept].trim()
          : idxApplyDept !== -1 && row[idxApplyDept]
          ? row[idxApplyDept].trim()
          : '';

      items.push({
        name,
        status: tripType || '출장',
        period,
        reason: purpose || '출장',
        department: found
          ? found.department
          : rawDept && rawDept !== '-'
          ? rawDept
          : departments[0] || '-',
        position: found ? found.position : '교사',
        hasAttachment: false,
        tripType,
        tripPlace,
        tripDuration,
      });
    }
  }

  if (items.length === 0) {
    return { items: [], error: '유효한 결재 완결 복무/출장 항목을 찾지 못했습니다.' };
  }
  return { items };
}

function csvEscape(v?: string | number | boolean): string {
  if (v === null || v === undefined) return '""';
  return `"${String(v).replace(/"/g, '""')}"`;
}

export function buildWorkSyncBackupCsv(
  departments: string[],
  staff: WorkSyncStaff[],
  events: WorkSyncEvent[]
): string {
  const lines: string[] = ['Type,V1,V2,V3,V4,V5,V6,V7,V8,V9,V10,V11,V12'];
  departments.forEach((dept) => {
    lines.push(`DEPT,${csvEscape(dept)}`);
  });
  staff.forEach((st) => {
    lines.push(
      `STAFF,${csvEscape(st.id)},${csvEscape(st.department)},${csvEscape(st.position)},${csvEscape(st.name)}`
    );
  });
  events.forEach((ev) => {
    lines.push(
      `EVENT,${csvEscape(ev.id)},${csvEscape(ev.name)},${csvEscape(ev.title || '')},${csvEscape(
        ev.start
      )},${csvEscape(ev.end)},${csvEscape(ev.type)},${csvEscape(ev.originalStatus || '')},${csvEscape(
        ev.details || ''
      )},${ev.hasAttachment ? 'Y' : 'N'},${csvEscape(ev.tripType || '')},${csvEscape(
        ev.tripPlace || ''
      )},${csvEscape(ev.tripDuration || '')}`
    );
  });
  return '\uFEFF' + lines.join('\n');
}

export async function parseWorkSyncBackupCsvFile(file: File): Promise<{
  departments: string[];
  staff: WorkSyncStaff[];
  events: WorkSyncEvent[];
}> {
  const text = await decodeTextFileSmart(file);
  const rows = parseCsvRows(text);
  const departments: string[] = [];
  const staff: WorkSyncStaff[] = [];
  const events: WorkSyncEvent[] = [];

  for (const cols of rows) {
    if (!cols.length) continue;
    if (cols[0] === 'DEPT' && cols[1]) {
      departments.push(cols[1]);
    } else if (cols[0] === 'STAFF' && cols[4]) {
      staff.push({
        id: cols[1] || `${Date.now()}-${Math.random()}`,
        department: cols[2] || '마산중앙초등학교',
        position: normalizePosition(cols[3] || '교사'),
        name: cols[4].trim(),
      });
    } else if (cols[0] === 'EVENT' && cols[2]) {
      const start = cols[4] ? new Date(cols[4]) : new Date();
      const end = cols[5] ? new Date(cols[5]) : start;
      events.push({
        id: cols[1] || `${Date.now()}-${Math.random()}`,
        name: cols[2].trim(),
        title: cols[3] || undefined,
        start: isNaN(start.getTime()) ? new Date().toISOString() : start.toISOString(),
        end: isNaN(end.getTime()) ? new Date().toISOString() : end.toISOString(),
        type: WORKSYNC_LEAVE_TYPES.includes(cols[6] as WorkSyncLeaveType)
          ? (cols[6] as WorkSyncLeaveType)
          : classifyLeaveType(cols[7] || cols[6]),
        originalStatus: cols[7] || cols[6] || '기타',
        details: cols[8] || '',
        hasAttachment: cols[9] === 'Y',
        tripType: cols[10] || undefined,
        tripPlace: cols[11] || undefined,
        tripDuration: cols[12] || undefined,
      });
    }
  }
  return { departments, staff: sortStaffList(staff, 'position'), events };
}

export interface WorkSyncDailySummary {
  dateIso: string;
  totalStaff: number;
  presentCount: number;
  vacationCount: number;
  tripCount: number;
  annualCount: number;
  sickCount: number;
  officialCount: number;
  missingDocsCount: number;
  activeEvents: WorkSyncEvent[];
}

export function getWorkSyncDailySummary(baseDate = new Date()): WorkSyncDailySummary {
  const dateIso = formatIsoDate(baseDate);
  const staff = loadWorkSyncStaff();
  const events = loadWorkSyncEvents();

  const activeEvents = events.filter((ev) => {
    const s = formatIsoDate(new Date(ev.start));
    const e = formatIsoDate(new Date(ev.end));
    return s <= dateIso && dateIso <= e;
  });

  const absentNames = new Set(activeEvents.map((ev) => ev.name));
  let tripCount = 0;
  let annualCount = 0;
  let sickCount = 0;
  let officialCount = 0;

  activeEvents.forEach((ev) => {
    if (ev.type === '출장') tripCount++;
    else if (ev.type === '연가') annualCount++;
    else if (ev.type === '병가') sickCount++;
    else if (ev.type === '공가') officialCount++;
  });

  const missingDocsCount = events.filter(
    (ev) => requiresEvidenceDoc(ev.type, ev.originalStatus, ev.details) && !ev.hasAttachment
  ).length;

  const totalStaff = staff.length;
  const presentCount = Math.max(0, totalStaff - absentNames.size);
  const vacationCount = activeEvents.filter(
    (ev) => ev.type !== '출장' && ev.type !== '공가'
  ).length;

  return {
    dateIso,
    totalStaff,
    presentCount,
    vacationCount,
    tripCount,
    annualCount,
    sickCount,
    officialCount,
    missingDocsCount,
    activeEvents,
  };
}
