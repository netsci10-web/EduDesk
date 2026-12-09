import * as XLSX from 'xlsx';
import { CalendarEvent } from '../types/widget';

export const DEFAULT_SCHEDULE_SPREADSHEET_ID =
  '15XQs5cW9AZMYzD5NtyPKqoL3rrAQTGZqrrd6-pLqaW0';

export const SCHEDULE_SHEET_SOURCE_STORAGE_KEY = 'edudesk_schedule_sheet_source_v1';
export const SCHEDULE_SHEET_CACHE_STORAGE_KEY = 'edudesk_schedule_sheet_cache_v1';

export interface StyledTextSegment {
  text: string;
  color: string | null;
  bold: boolean;
  italic: boolean;
  strike: boolean;
  underline: boolean;
}

export interface SheetScheduleEvent {
  title: string;
  segments: StyledTextSegment[];
  dept: string;
  manager: string;
  note: string;
}

export interface SheetScheduleDay {
  dateIso: string; // YYYY-MM-DD
  dateLabel: string; // e.g. "12.9(수)"
  isPast: boolean;
  isToday: boolean;
  events: SheetScheduleEvent[];
}

export interface ParsedMonthSchedule {
  year: number;
  month: number;
  sheetName: string;
  focus: string;
  footerNotes: string[];
  eventsByDay: Record<number, SheetScheduleEvent[]>;
}

export interface SheetScheduleData {
  dateStr: string;
  weekOffset: number;
  weekRangeLabel: string;
  focus: string;
  footerNotes: string[];
  weekDays: SheetScheduleDay[];
  events: SheetScheduleEvent[];
  updatedAt: string;
  sourceLabel: string;
  monthEventsForSync: Array<Omit<CalendarEvent, 'id'>>;
  error?: string;
}

interface StoredScheduleWorkbook {
  source: string;
  fetchedAt: number;
  months: Record<string, ParsedMonthSchedule>; // key: "YYYY-M"
}

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'] as const;

let memoryWorkbookCache: StoredScheduleWorkbook | null = null;
const scheduleListeners = new Set<() => void>();

export function subscribeScheduleSheetUpdates(listener: () => void): () => void {
  scheduleListeners.add(listener);
  return () => {
    scheduleListeners.delete(listener);
  };
}

function notifyScheduleSheetUpdates() {
  scheduleListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

export function getSavedScheduleSheetSource(): string {
  try {
    const saved = window.localStorage.getItem(SCHEDULE_SHEET_SOURCE_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {
    // ignore
  }
  return DEFAULT_SCHEDULE_SPREADSHEET_ID;
}

export function saveScheduleSheetSource(source: string): string {
  const cleaned = source.trim() || DEFAULT_SCHEDULE_SPREADSHEET_ID;
  try {
    window.localStorage.setItem(SCHEDULE_SHEET_SOURCE_STORAGE_KEY, cleaned);
  } catch {
    // ignore
  }
  return cleaned;
}

/**
 * Extracts Google Spreadsheet ID from either a full Google Sheets URL or a raw ID.
 * Returns null if the input is an Apps Script Web App URL or invalid.
 */
export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^https?:\/\/script\.google\.com\//i.test(trimmed)) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{20,})/);
  if (urlMatch?.[1]) return urlMatch[1];

  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

export function isAppsScriptUrl(input: string): boolean {
  return /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9-_]+\/exec/i.test(input.trim());
}

/**
 * Matches code.gs normalizeColor:
 * 기본 검정색(#000000)은 null로 반환하여 위젯 기본 색상을 따르고,
 * 강조색(#ff0000, #0000ff, #38761d 등)만 그대로 유지합니다.
 */
export function normalizeColor(hex?: string | null): string | null {
  if (!hex || typeof hex !== 'string') return null;
  let c = hex.trim().toLowerCase();
  // OpenXML ARGB (8 hex chars like FF0000FF) -> #0000ff
  if (/^[0-9a-f]{8}$/.test(c)) {
    c = '#' + c.slice(2);
  } else if (/^[0-9a-f]{6}$/.test(c)) {
    c = '#' + c;
  }
  if (!c.startsWith('#') || c === '#000000' || c === '#000' || c === '#111111') {
    return null;
  }
  return c;
}

/**
 * Extracts styled lines from an XLSX cell's OpenXML rich text (`cell.r`),
 * mirroring Google Apps Script's `extractStyledLines(richTextVal, ...)`.
 */
function extractStyledLinesFromCell(cell: XLSX.CellObject | undefined): StyledTextSegment[][] {
  if (!cell) return [];
  const rawText = String(cell.w ?? cell.v ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!rawText.trim()) return [];

  // 1. Try OpenXML rich text runs (`cell.r`) via DOMParser
  if (typeof cell.r === 'string' && cell.r.includes('<r>') && typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(`<si>${cell.r}</si>`, 'application/xml');
      const runNodes = Array.from(xmlDoc.getElementsByTagName('r'));
      if (runNodes.length > 0 && !xmlDoc.getElementsByTagName('parsererror').length) {
        const lines: StyledTextSegment[][] = [[]];

        for (const rNode of runNodes) {
          const tNode = rNode.getElementsByTagName('t')[0];
          const txt = (tNode?.textContent ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
          if (!txt) continue;

          const rPr = rNode.getElementsByTagName('rPr')[0];
          let color: string | null = null;
          let bold = false;
          let italic = false;
          let strike = false;
          let underline = false;

          if (rPr) {
            const colorEl = rPr.getElementsByTagName('color')[0];
            if (colorEl) {
              const rgb = colorEl.getAttribute('rgb');
              if (rgb) color = normalizeColor(rgb);
            }
            const bEl = rPr.getElementsByTagName('b')[0];
            if (bEl && bEl.getAttribute('val') !== '0' && bEl.getAttribute('val') !== 'false') {
              bold = true;
            }
            const iEl = rPr.getElementsByTagName('i')[0];
            if (iEl && iEl.getAttribute('val') !== '0' && iEl.getAttribute('val') !== 'false') {
              italic = true;
            }
            const strikeEl = rPr.getElementsByTagName('strike')[0];
            if (
              strikeEl &&
              strikeEl.getAttribute('val') !== '0' &&
              strikeEl.getAttribute('val') !== 'false'
            ) {
              strike = true;
            }
            const uEl = rPr.getElementsByTagName('u')[0];
            if (uEl && uEl.getAttribute('val') !== 'none' && uEl.getAttribute('val') !== '0') {
              underline = true;
            }
          }

          const parts = txt.split('\n');
          parts.forEach((part, idx) => {
            if (idx > 0) lines.push([]);
            if (part.length > 0) {
              lines[lines.length - 1].push({
                text: part,
                color,
                bold,
                italic,
                strike,
                underline,
              });
            }
          });
        }

        const cleaned = lines
          .map((segments) => {
            if (segments.length === 0) return [];
            const copy = segments.map((s) => ({ ...s }));
            copy[0].text = copy[0].text.replace(/^\s+/, '');
            copy[copy.length - 1].text = copy[copy.length - 1].text.replace(/\s+$/, '');
            return copy.filter((s) => s.text.length > 0);
          })
          .filter((segments) => segments.length > 0);

        if (cleaned.length > 0) return cleaned;
      }
    } catch {
      // Fall through to plain text fallback
    }
  }

  // 2. Fallback: cell-level font style or plain text lines
  const fontStyle = (cell.s as { font?: { color?: { rgb?: string }; bold?: boolean; italic?: boolean; strike?: boolean; underline?: boolean } } | undefined)?.font;
  const fallbackColor = normalizeColor(fontStyle?.color?.rgb);
  const fallbackBold = Boolean(fontStyle?.bold);
  const fallbackItalic = Boolean(fontStyle?.italic);
  const fallbackStrike = Boolean(fontStyle?.strike);
  const fallbackUnderline = Boolean(fontStyle?.underline);

  return rawText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => [
      {
        text: line,
        color: fallbackColor,
        bold: fallbackBold,
        italic: fallbackItalic,
        strike: fallbackStrike,
        underline: fallbackUnderline,
      },
    ]);
}

function getCellText(sheet: XLSX.WorkSheet, r: number, c: number): string {
  if (c < 0) return '';
  const addr = XLSX.utils.encode_cell({ r, c });
  const cell = sheet[addr];
  if (!cell) return '';
  return String(cell.w ?? cell.v ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
}

function detectYearMonthFromText(
  sheetName: string,
  firstRowText: string
): { year: number; month: number } | null {
  const fromName = sheetName.match(/(\d{4})\s*년\s*(\d{1,2})\s*월/);
  if (fromName) {
    return { year: parseInt(fromName[1], 10), month: parseInt(fromName[2], 10) };
  }
  const fromTitle = firstRowText.match(/(\d{4})\s*(?:학년도|년)\s*(\d{1,2})\s*월/);
  if (fromTitle) {
    return { year: parseInt(fromTitle[1], 10), month: parseInt(fromTitle[2], 10) };
  }
  return null;
}

/**
 * Mirrors code.gs `parseMonthSheet(sheet)` exactly for an XLSX WorkSheet.
 */
export function parseMonthWorkSheet(
  sheet: XLSX.WorkSheet,
  sheetName: string,
  fallbackYear?: number,
  fallbackMonth?: number
): ParsedMonthSchedule | null {
  const ref = sheet['!ref'];
  if (!ref) return null;
  const range = XLSX.utils.decode_range(ref);
  const numRows = range.e.r + 1;
  const numCols = Math.min(range.e.c + 1, 20);

  // Build text matrix for header & focus inspection
  const data: string[][] = [];
  for (let r = 0; r < numRows; r++) {
    const rowVals: string[] = [];
    for (let c = 0; c < numCols; c++) {
      rowVals.push(getCellText(sheet, r, c));
    }
    data.push(rowVals);
  }

  const firstRowJoined = (data[0] || []).join(' ');
  const detected = detectYearMonthFromText(sheetName, firstRowJoined);
  const now = new Date();
  const year = detected?.year ?? fallbackYear ?? now.getFullYear();
  const month = detected?.month ?? fallbackMonth ?? now.getMonth() + 1;

  // 3~4행(0-indexed 2..3)의 월별 중점사항 추출 (code.gs 로직 그대로)
  const focusList: string[] = [];
  for (let r = 2; r <= 3 && r < data.length; r++) {
    const rowText = data[r]
      .filter((cell) => cell && !cell.includes('▸중점사항'))
      .map((cell) => cell.trim())
      .filter((v, i, arr) => v !== '' && arr.indexOf(v) === i);
    if (rowText.length > 0) focusList.push(rowText.join(' / '));
  }
  const focus = focusList.join(' · ');

  // 헤더 행 위치 탐색 (상위 10행 이내)
  let headerRowIdx = -1;
  const colMap = { day: 0, weekday: 1, content: 2, dept: 3, manager: 4, note: 5 };

  for (let r = 0; r < Math.min(10, data.length); r++) {
    const row = data[r].map((c) => c.trim());
    if (row.includes('일') && row.some((c) => c.includes('교육활동'))) {
      headerRowIdx = r;
      colMap.day = row.indexOf('일');
      colMap.weekday = row.indexOf('요일');
      colMap.content = row.findIndex((c) => c.includes('교육활동'));
      colMap.dept = row.findIndex((c) => c.includes('관련업무'));
      colMap.manager = row.findIndex((c) => c.includes('담당자'));
      colMap.note = row.findIndex((c) => c.includes('기타'));
      break;
    }
  }

  if (headerRowIdx === -1) return null;

  const eventsByDay: Record<number, SheetScheduleEvent[]> = {};
  const footerNotes: string[] = [];

  for (let r = headerRowIdx + 1; r < data.length; r++) {
    const row = data[r];
    const dayStr = (row[colMap.day] || '').trim();
    const cellDay = parseInt(dayStr, 10);

    if (Number.isNaN(cellDay) || cellDay < 1 || cellDay > 31) {
      // Capture bottom notice lines like "★ 2026. 4~12월 교육복지안전망사업..."
      const nonEmpty = row.filter((v) => v.trim().length > 0);
      if (nonEmpty.length > 0 && nonEmpty.some((v) => v.includes('★') || v.includes('※') || v.length >= 10)) {
        const line = nonEmpty.join(' ').trim();
        if (line && !footerNotes.includes(line)) footerNotes.push(line);
      }
      continue;
    }

    const contentCell = sheet[XLSX.utils.encode_cell({ r, c: colMap.content })];
    const rawContent = (row[colMap.content] || '').trim();
    const rawDept = colMap.dept > -1 ? (row[colMap.dept] || '').trim() : '';
    const rawManager = colMap.manager > -1 ? (row[colMap.manager] || '').trim() : '';
    const rawNote = colMap.note > -1 ? (row[colMap.note] || '').trim() : '';

    const dayEvents: SheetScheduleEvent[] = [];
    if (rawContent) {
      const styledLines = extractStyledLinesFromCell(contentCell);
      const depts = rawDept ? rawDept.split('\n').map((s) => s.trim()) : [];
      const managers = rawManager ? rawManager.split('\n').map((s) => s.trim()) : [];

      styledLines.forEach((segments, idx) => {
        const plainTitle = segments.map((s) => s.text).join('').trim();
        if (!plainTitle) return;
        dayEvents.push({
          title: plainTitle,
          segments,
          dept: depts[idx] || depts[0] || '',
          manager: managers[idx] || managers[0] || '',
          note: idx === 0 ? rawNote : '',
        });
      });
    }

    eventsByDay[cellDay] = dayEvents;
  }

  return {
    year,
    month,
    sheetName,
    focus,
    footerNotes,
    eventsByDay,
  };
}

/**
 * Parses an entire XLSX/XLS/CSV ArrayBuffer (all monthly sheets like '2026년 12월', '2026년 8월(여름방학)').
 */
export function parseScheduleWorkbookBuffer(
  buf: ArrayBuffer,
  sourceLabel: string,
  fileName?: string
): StoredScheduleWorkbook {
  const isCsv = fileName ? /\.(csv|txt)$/i.test(fileName) : false;
  let wb: XLSX.WorkBook;

  if (isCsv) {
    let decoded = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    if (decoded.includes('\uFFFD')) {
      try {
        decoded = new TextDecoder('euc-kr').decode(buf);
      } catch {
        // ignore
      }
    }
    wb = XLSX.read(decoded.replace(/^\uFEFF/, ''), { type: 'string' });
  } else {
    wb = XLSX.read(buf, { type: 'array', cellHTML: true, cellStyles: true });
  }

  const months: Record<string, ParsedMonthSchedule> = {};
  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    // Parse sheets matching "YYYY년 M월..." OR single-sheet CSV uploads
    const nameMatch = sheetName.match(/(\d{4})\s*년\s*(\d{1,2})\s*월/);
    if (!nameMatch && wb.SheetNames.length > 1) continue;

    const parsed = parseMonthWorkSheet(
      ws,
      sheetName,
      nameMatch ? parseInt(nameMatch[1], 10) : undefined,
      nameMatch ? parseInt(nameMatch[2], 10) : undefined
    );
    if (parsed) {
      months[`${parsed.year}-${parsed.month}`] = parsed;
    }
  }

  return {
    source: sourceLabel,
    fetchedAt: Date.now(),
    months,
  };
}

function getKstToday(now: Date): Date {
  // Convert to KST calendar date (UTC+9)
  const kstMs = now.getTime() + (now.getTimezoneOffset() + 9 * 60) * 60 * 1000;
  const kst = new Date(kstMs);
  return new Date(kst.getFullYear(), kst.getMonth(), kst.getDate(), 0, 0, 0, 0);
}

function formatIsoDate(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function inferCalendarCategory(title: string, dept: string): CalendarEvent['category'] {
  const combined = `${title} ${dept}`;
  if (/연수|워크숍|포럼|장학/.test(combined)) return '연수';
  if (/협의회|회의/.test(combined)) return '학년회의';
  if (/공개수업|수업공개/.test(combined)) return '공개수업';
  if (/외부|방문|학부모|면접|초청/.test(combined)) return '외부방문';
  if (/과학실|도서관|학습도움반|특별실/.test(combined)) return '특별실';
  return '학교행사';
}

function extractTimeHint(title: string): string | undefined {
  const m = title.match(/(\d{1,2}:\d{2}(?:~\d{1,2}:\d{2}|~)?|\d{1,2}시~?)/);
  return m?.[1]?.slice(0, 20);
}

function buildMonthEventsForSync(
  monthData: ParsedMonthSchedule | undefined
): Array<Omit<CalendarEvent, 'id'>> {
  if (!monthData) return [];
  const results: Array<Omit<CalendarEvent, 'id'>> = [];
  const dayNums = Object.keys(monthData.eventsByDay)
    .map((n) => parseInt(n, 10))
    .filter((n) => !Number.isNaN(n))
    .sort((a, b) => a - b);

  for (const dayNum of dayNums) {
    const dateIso = formatIsoDate(monthData.year, monthData.month, dayNum);
    const list = monthData.eventsByDay[dayNum] || [];
    for (const evt of list) {
      const locationParts = [evt.dept, evt.manager, evt.note].filter(Boolean);
      results.push({
        title: evt.title.slice(0, 120),
        date: dateIso,
        time: extractTimeHint(evt.title),
        category: inferCalendarCategory(evt.title, evt.dept),
        location: locationParts.join(' · ').slice(0, 80) || undefined,
        source: 'manual',
      });
    }
  }
  return results;
}

/**
 * Mirrors code.gs `getScheduleData(weekOffset)` exactly using the parsed workbook!
 */
export function buildScheduleDataFromWorkbook(
  wb: StoredScheduleWorkbook,
  weekOffset: number,
  now: Date = new Date()
): SheetScheduleData {
  const offset = parseInt(String(weekOffset), 10) || 0;
  const today = getKstToday(now);
  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  const day = today.getDate();
  const dayOfWeek = DAY_NAMES[today.getDay()];
  const formattedDate = `${year}년 ${month}월 ${day}일 (${dayOfWeek})`;

  const currentDow = today.getDay();
  const diffToMonday = currentDow === 0 ? -6 : 1 - currentDow;
  const monday = new Date(today);
  monday.setDate(today.getDate() + diffToMonday + offset * 7);

  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);
  const weekRangeLabel = `${monday.getMonth() + 1}.${monday.getDate()}~${friday.getMonth() + 1}.${friday.getDate()}`;

  const updatedAt = new Date(wb.fetchedAt).toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const currentMonthKey = `${year}-${month}`;
  const currentMonthData = wb.months[currentMonthKey];

  // Focus month follows the Monday of the viewed week if available, else current month
  const viewedMonthKey = `${monday.getFullYear()}-${monday.getMonth() + 1}`;
  const activeMonthData = wb.months[viewedMonthKey] || currentMonthData;

  if (!currentMonthData && !activeMonthData) {
    return {
      dateStr: formattedDate,
      weekOffset: offset,
      weekRangeLabel,
      focus: '',
      footerNotes: [],
      weekDays: [],
      events: [],
      updatedAt,
      sourceLabel: wb.source,
      monthEventsForSync: [],
      error: `'${year}년 ${month}월' 시트를 찾을 수 없습니다.`,
    };
  }

  const weekDays: SheetScheduleDay[] = [];
  for (let i = 0; i <= 5; i++) {
    const targetDate = new Date(monday);
    targetDate.setDate(monday.getDate() + i);
    targetDate.setHours(0, 0, 0, 0);

    const tYear = targetDate.getFullYear();
    const tMonth = targetDate.getMonth() + 1;
    const tDay = targetDate.getDate();
    const tDowName = DAY_NAMES[targetDate.getDay()];

    const mData = wb.months[`${tYear}-${tMonth}`];
    const events = mData ? mData.eventsByDay[tDay] || [] : [];

    // 토요일(i===5)은 일정이 없을 때 생략 (code.gs 동일)
    if (i === 5 && events.length === 0) continue;

    weekDays.push({
      dateIso: formatIsoDate(tYear, tMonth, tDay),
      dateLabel: `${tMonth}.${tDay}(${tDowName})`,
      isPast: targetDate.getTime() < today.getTime(),
      isToday: targetDate.getTime() === today.getTime(),
      events,
    });
  }

  const todayEvents = currentMonthData?.eventsByDay[day] || [];

  return {
    dateStr: formattedDate,
    weekOffset: offset,
    weekRangeLabel,
    focus: activeMonthData?.focus || currentMonthData?.focus || '',
    footerNotes: activeMonthData?.footerNotes || currentMonthData?.footerNotes || [],
    weekDays,
    events: todayEvents,
    updatedAt,
    sourceLabel: wb.source,
    monthEventsForSync: buildMonthEventsForSync(activeMonthData || currentMonthData),
  };
}

function loadCachedWorkbookFromStorage(expectedSource: string): StoredScheduleWorkbook | null {
  if (memoryWorkbookCache && memoryWorkbookCache.source === expectedSource) {
    return memoryWorkbookCache;
  }
  try {
    const raw = window.localStorage.getItem(SCHEDULE_SHEET_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredScheduleWorkbook;
    if (parsed && parsed.source === expectedSource && parsed.months && typeof parsed.months === 'object') {
      memoryWorkbookCache = parsed;
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function persistWorkbookCache(wb: StoredScheduleWorkbook) {
  memoryWorkbookCache = wb;
  try {
    window.localStorage.setItem(SCHEDULE_SHEET_CACHE_STORAGE_KEY, JSON.stringify(wb));
  } catch {
    // ignore quota error
  }
  notifyScheduleSheetUpdates();
}

export function getCachedScheduleData(
  weekOffset = 0,
  now: Date = new Date()
): SheetScheduleData | null {
  const source = getSavedScheduleSheetSource();
  const cached = loadCachedWorkbookFromStorage(source);
  if (!cached) return null;
  return buildScheduleDataFromWorkbook(cached, weekOffset, now);
}

/**
 * Fetches live schedule data from Google Sheets (export?format=xlsx -> gviz CSV fallback)
 * OR a deployed Apps Script Web App JSON URL (`?mode=json&offset=...`).
 */
export async function fetchSchoolSheetSchedule(
  weekOffset = 0,
  options?: { forceRefresh?: boolean; sourceOverride?: string; now?: Date }
): Promise<SheetScheduleData> {
  const source = (options?.sourceOverride ?? getSavedScheduleSheetSource()).trim() || DEFAULT_SCHEDULE_SPREADSHEET_ID;
  const now = options?.now ?? new Date();

  // Case 1: Deployed Google Apps Script Web App URL (?mode=json&offset=...)
  if (isAppsScriptUrl(source)) {
    const sep = source.includes('?') ? '&' : '?';
    const res = await fetch(`${source}${sep}mode=json&offset=${weekOffset}`);
    if (!res.ok) {
      throw new Error(`Apps Script 응답 오류 (HTTP ${res.status})`);
    }
    const json = (await res.json()) as {
      dateStr?: string;
      weekOffset?: number;
      weekRangeLabel?: string;
      focus?: string;
      weekDays?: Array<{
        dateLabel: string;
        isPast: boolean;
        isToday: boolean;
        events: SheetScheduleEvent[];
      }>;
      events?: SheetScheduleEvent[];
      updatedAt?: string;
      error?: string;
    };
    const today = getKstToday(now);
    const weekDays: SheetScheduleDay[] = (json.weekDays || []).map((wd) => {
      const m = wd.dateLabel.match(/(\d{1,2})\.(\d{1,2})/);
      const dateIso = m
        ? formatIsoDate(today.getFullYear(), parseInt(m[1], 10), parseInt(m[2], 10))
        : formatIsoDate(today.getFullYear(), today.getMonth() + 1, today.getDate());
      return {
        ...wd,
        dateIso,
      };
    });
    const monthEventsForSync: Array<Omit<CalendarEvent, 'id'>> = [];
    for (const wd of weekDays) {
      for (const evt of wd.events) {
        const loc = [evt.dept, evt.manager, evt.note].filter(Boolean).join(' · ');
        monthEventsForSync.push({
          title: evt.title.slice(0, 120),
          date: wd.dateIso,
          time: extractTimeHint(evt.title),
          category: inferCalendarCategory(evt.title, evt.dept),
          location: loc.slice(0, 80) || undefined,
          source: 'manual',
        });
      }
    }
    return {
      dateStr: json.dateStr || '',
      weekOffset: json.weekOffset ?? weekOffset,
      weekRangeLabel: json.weekRangeLabel || '',
      focus: json.focus || '',
      footerNotes: [],
      weekDays,
      events: json.events || [],
      updatedAt: json.updatedAt || '',
      sourceLabel: 'Apps Script 웹앱',
      monthEventsForSync,
      error: json.error,
    };
  }

  // Case 2: Reuse fresh cache (< 5 minutes old) unless forceRefresh
  if (!options?.forceRefresh) {
    const cached = loadCachedWorkbookFromStorage(source);
    if (cached && Date.now() - cached.fetchedAt < 5 * 60 * 1000) {
      return buildScheduleDataFromWorkbook(cached, weekOffset, now);
    }
  }

  const spreadsheetId = extractSpreadsheetId(source);
  if (!spreadsheetId) {
    throw new Error('올바른 구글 스프레드시트 링크(또는 ID)가 아닙니다.');
  }

  // Primary: Download full XLSX workbook (preserves ALL monthly sheets + RichText colors/styles!)
  try {
    const xlsxUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=xlsx`;
    const res = await fetch(xlsxUrl);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const buf = await res.arrayBuffer();
    const parsedWb = parseScheduleWorkbookBuffer(buf, source);
    if (Object.keys(parsedWb.months).length === 0) {
      throw new Error('월별 행사 시트(예: 2026년 12월)를 찾지 못했습니다.');
    }
    persistWorkbookCache(parsedWb);
    return buildScheduleDataFromWorkbook(parsedWb, weekOffset, now);
  } catch (xlsxErr) {
    // Fallback: Google Visualization CSV export for current month sheet
    const today = getKstToday(now);
    const targetSheet = `${today.getFullYear()}년 ${today.getMonth() + 1}월`;
    const csvUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
      targetSheet
    )}`;
    const csvRes = await fetch(csvUrl);
    if (!csvRes.ok) {
      throw new Error(
        `구글 시트를 불러오지 못했습니다 (${xlsxErr instanceof Error ? xlsxErr.message : '네트워크 오류'}). 시트가 '링크가 있는 모든 사용자 보기 가능'으로 공개되어 있는지 확인해 주세요.`
      );
    }
    const csvBuf = await csvRes.arrayBuffer();
    const parsedCsvWb = parseScheduleWorkbookBuffer(csvBuf, source, `${targetSheet}.csv`);
    persistWorkbookCache(parsedCsvWb);
    return buildScheduleDataFromWorkbook(parsedCsvWb, weekOffset, now);
  }
}

/**
 * Loads a user-selected local Excel (.xlsx/.xls) or CSV schedule file and caches it.
 */
export async function importLocalScheduleFile(
  file: File,
  weekOffset = 0,
  now: Date = new Date()
): Promise<SheetScheduleData> {
  const buf = await file.arrayBuffer();
  const sourceLabel = `로컬 파일: ${file.name}`;
  const parsedWb = parseScheduleWorkbookBuffer(buf, sourceLabel, file.name);
  if (Object.keys(parsedWb.months).length === 0) {
    throw new Error(
      '파일에서 행사계획표 헤더(일, 교육활동 내용)를 찾을 수 없습니다. 나이스·구글 시트 월간 행사계획표 파일인지 확인해 주세요.'
    );
  }
  saveScheduleSheetSource(sourceLabel);
  persistWorkbookCache(parsedWb);
  return buildScheduleDataFromWorkbook(parsedWb, weekOffset, now);
}
