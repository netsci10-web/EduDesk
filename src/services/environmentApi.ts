import { ALL_GYEONGNAM_REGIONS, KOREAN_REGIONS } from '../data/initialData';
import type {
  CalendarEvent,
  MealDish,
  MealInfo,
  NeisConfig,
  NeisSchoolSearchResult,
  TimetablePeriod,
  WeatherAirInfo,
  WeekdayIndex,
  WeeklyMealDay,
} from '../types/widget';

const REGISTERED_NEIS_API_KEY: string = import.meta.env.VITE_NEIS_API_KEY ?? '';

export function hasRegisteredNeisKey(): boolean {
  return Boolean(REGISTERED_NEIS_API_KEY.trim());
}

function mapWmoCodeToKorean(code: number): string {
  if (code === 0) return '맑음';
  if (code === 1 || code === 2) return '구름 조금';
  if (code === 3) return '흐림';
  if (code === 45 || code === 48) return '안개';
  if (code >= 51 && code <= 57) return '이슬비';
  if (code >= 61 && code <= 67) return '비';
  if (code >= 71 && code <= 77) return '눈';
  if (code >= 80 && code <= 82) return '소나기';
  if (code >= 95) return '뇌우';
  return '구름 많음';
}

export function evaluateAirGrade(pm10: number, pm25: number): {
  pm10Grade: '좋음' | '보통' | '나쁨' | '매우나쁨';
  pm25Grade: '좋음' | '보통' | '나쁨' | '매우나쁨';
  outdoorStatus: 'safe' | 'caution' | 'indoor';
  outdoorText: string;
} {
  const pm10Grade =
    pm10 <= 30 ? '좋음' : pm10 <= 80 ? '보통' : pm10 <= 150 ? '나쁨' : '매우나쁨';
  const pm25Grade =
    pm25 <= 15 ? '좋음' : pm25 <= 35 ? '보통' : pm25 <= 75 ? '나쁨' : '매우나쁨';

  if (pm10 > 80 || pm25 > 35) {
    return {
      pm10Grade,
      pm25Grade,
      outdoorStatus: 'indoor',
      outdoorText: '실내 체육·교실 놀이 전환 권장 (미세먼지 나쁨)',
    };
  }
  if (pm10 > 30 || pm25 > 15) {
    return {
      pm10Grade,
      pm25Grade,
      outdoorStatus: 'caution',
      outdoorText: '바깥놀이 가능 · 민감 학생 마스크 착용 권고',
    };
  }
  return {
    pm10Grade,
    pm25Grade,
    outdoorStatus: 'safe',
    outdoorText: '운동장 체육 및 바깥놀이 적합',
  };
}

export async function fetchLiveWeatherAndAir(regionId: string): Promise<WeatherAirInfo | null> {
  const region = KOREAN_REGIONS.find((r) => r.id === regionId) ?? KOREAN_REGIONS[0];
  const nowStr = new Date().toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  try {
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${region.lat}&longitude=${region.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code&timezone=Asia%2FSeoul`;
    const airUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${region.lat}&longitude=${region.lon}&current=pm10,pm2_5&timezone=Asia%2FSeoul`;

    const [wRes, aRes] = await Promise.all([fetch(weatherUrl), fetch(airUrl)]);
    if (!wRes.ok || !aRes.ok) {
      return null;
    }
    const wJson = await wRes.json();
    const aJson = await aRes.json();

    const rawTemp = wJson.current?.temperature_2m;
    const rawCode = wJson.current?.weather_code;
    const rawPm10 = aJson.current?.pm10;
    const rawPm25 = aJson.current?.pm2_5;
    if (
      typeof rawTemp !== 'number' ||
      typeof rawCode !== 'number' ||
      typeof rawPm10 !== 'number' ||
      typeof rawPm25 !== 'number'
    ) {
      return null;
    }

    const temp = Math.round(rawTemp * 10) / 10;
    const apparent =
      typeof wJson.current?.apparent_temperature === 'number'
        ? Math.round(wJson.current.apparent_temperature * 10) / 10
        : temp;
    const humidity =
      typeof wJson.current?.relative_humidity_2m === 'number'
        ? Math.round(wJson.current.relative_humidity_2m)
        : 0;

    return {
      regionName: region.name,
      temperature: temp,
      apparentTemp: apparent,
      weatherCode: rawCode,
      weatherLabel: mapWmoCodeToKorean(rawCode),
      humidity,
      pm10: Math.round(rawPm10),
      pm25: Math.round(rawPm25),
      updatedAt: nowStr,
      isLive: true,
    };
  } catch {
    return null;
  }
}

export function parseNeisDishString(raw: string): MealDish[] {
  return raw
    .split(/<br\s*\/?>/i)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/\(([0-9.]+)\)\s*$/);
      if (!match) {
        return { name: line.replace(/\*+/g, '').trim(), allergens: [] };
      }
      const allergens = match[1]
        .split('.')
        .map((n) => parseInt(n, 10))
        .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 19);
      const name = line.slice(0, match.index).replace(/\*+/g, '').trim();
      return { name, allergens };
    });
}

// Cache Gyeongnam elementary school list (S10) in memory during session
let gyeongnamSchoolsCache: NeisSchoolSearchResult[] | null = null;

/**
 * Mirrors neis_time (https://netsci10-web.github.io/neis_time/) dynamic Gyeongnam school loader:
 * Fetches all S10 elementary schools and classifies 창원/마산/진해 + 시/군 regions from ORG_RDNMA.
 */
export async function loadGyeongnamElementarySchools(): Promise<NeisSchoolSearchResult[]> {
  if (gyeongnamSchoolsCache) return gyeongnamSchoolsCache;

  const params = new URLSearchParams({
    Type: 'json',
    pIndex: '1',
    pSize: '1000',
    ATPT_OFCDC_SC_CODE: 'S10',
    SCHUL_KND_SC_NM: '초등학교',
  });
  if (REGISTERED_NEIS_API_KEY) {
    params.set('KEY', REGISTERED_NEIS_API_KEY);
  }

  const res = await fetch(`https://open.neis.go.kr/hub/schoolInfo?${params.toString()}`);
  if (!res.ok) {
    throw new Error('경남 초등학교 목록을 불러오지 못했습니다.');
  }
  const data = await res.json();
  const rows: Array<Record<string, string>> = data?.schoolInfo?.[1]?.row ?? [];

  const list: NeisSchoolSearchResult[] = [];
  rows.forEach((row) => {
    const addr = row.ORG_RDNMA || '';
    let region = '';
    if (addr.includes('창원시')) {
      region =
        addr.includes('마산합포구') || addr.includes('마산회원구')
          ? '마산'
          : addr.includes('진해구')
          ? '진해'
          : '창원';
    } else {
      for (const r of ALL_GYEONGNAM_REGIONS) {
        if (r !== '창원' && r !== '마산' && r !== '진해' && (addr.includes(`${r}시`) || addr.includes(`${r}군`))) {
          region = r;
          break;
        }
      }
    }
    if (region) {
      list.push({
        officeCode: row.ATPT_OFCDC_SC_CODE,
        officeName: row.ATPT_OFCDC_SC_NM,
        schoolCode: row.SD_SCHUL_CODE,
        schoolName: row.SCHUL_NM,
        address: addr,
        phone: row.ORG_TELNO || '-',
        gyeongnamRegion: region,
      });
    }
  });

  list.sort((a, b) => a.schoolName.localeCompare(b.schoolName, 'ko'));
  gyeongnamSchoolsCache = list;
  return list;
}

export async function searchNeisSchools(
  schoolNameQuery: string,
  officeCode?: string
): Promise<NeisSchoolSearchResult[]> {
  const query = schoolNameQuery.trim();
  if (!query) return [];

  const params = new URLSearchParams({
    Type: 'json',
    pIndex: '1',
    pSize: '30',
    SCHUL_KND_SC_NM: '초등학교',
    SCHUL_NM: query,
  });
  if (REGISTERED_NEIS_API_KEY) {
    params.set('KEY', REGISTERED_NEIS_API_KEY);
  }
  if (officeCode && officeCode !== 'ALL') {
    params.set('ATPT_OFCDC_SC_CODE', officeCode);
  }

  const res = await fetch(`https://open.neis.go.kr/hub/schoolInfo?${params.toString()}`);
  if (!res.ok) {
    throw new Error('NEIS 학교 검색 요청에 실패했습니다.');
  }
  const data = await res.json();
  const rows: Array<Record<string, string>> = data?.schoolInfo?.[1]?.row ?? [];
  return rows.map((r) => ({
    officeCode: r.ATPT_OFCDC_SC_CODE,
    officeName: r.ATPT_OFCDC_SC_NM,
    schoolCode: r.SD_SCHUL_CODE,
    schoolName: r.SCHUL_NM,
    address: r.ORG_RDNMA || '',
    phone: r.ORG_TELNO || '-',
  }));
}

/**
 * Mirrors neis_time `fetchAndUpdateSchoolStructure`:
 * Fetches real grade -> class list for a school & academic year from NEIS classInfo API.
 */
export async function fetchNeisClassStructure(
  officeCode: string,
  schoolCode: string,
  schoolYear: string
): Promise<Record<string, string[]>> {
  const params = new URLSearchParams({
    Type: 'json',
    pIndex: '1',
    pSize: '1000',
    ATPT_OFCDC_SC_CODE: officeCode.trim().toUpperCase(),
    SD_SCHUL_CODE: schoolCode.trim(),
    AY: schoolYear,
  });
  if (REGISTERED_NEIS_API_KEY) {
    params.set('KEY', REGISTERED_NEIS_API_KEY);
  }

  const res = await fetch(`https://open.neis.go.kr/hub/classInfo?${params.toString()}`);
  if (!res.ok) return {};
  const data = await res.json();
  const rows: Array<Record<string, string>> = data?.classInfo?.[1]?.row ?? [];

  const map: Record<string, string[]> = {};
  rows.forEach((r) => {
    const g = String(parseInt(r.GRADE, 10));
    const c = (r.CLASS_NM || '').trim();
    if (!g || g === 'NaN' || !c) return;
    if (!map[g]) map[g] = [];
    if (!map[g].includes(c)) map[g].push(c);
  });

  Object.keys(map).forEach((g) => {
    map[g].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));
  });
  return map;
}

export async function fetchNeisTodayMeal(config: NeisConfig): Promise<MealInfo | null> {
  const today = new Date();
  const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(
    today.getDate()
  ).padStart(2, '0')}`;

  const params = new URLSearchParams({
    Type: 'json',
    ATPT_OFCDC_SC_CODE: config.officeCode.trim().toUpperCase(),
    SD_SCHUL_CODE: config.schoolCode.trim(),
    MLSV_YMD: ymd,
  });
  if (REGISTERED_NEIS_API_KEY) {
    params.set('KEY', REGISTERED_NEIS_API_KEY);
  }

  const res = await fetch(`https://open.neis.go.kr/hub/mealServiceDietInfo?${params.toString()}`);
  if (!res.ok) return null;
  const data = await res.json();
  const row = data?.mealServiceDietInfo?.[1]?.row?.[0];
  if (!row) return null;

  return {
    date: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate()
    ).padStart(2, '0')}`,
    schoolName: row.SCHUL_NM || config.schoolName,
    calories: row.CAL_INFO || '-',
    dishes: parseNeisDishString(row.DDISH_NM || ''),
    source: 'neis-live',
  };
}

/**
 * Fetches Monday-Friday lunch menus for the current week in one NEIS mealServiceDietInfo call.
 */
export async function fetchNeisWeekMeals(config: NeisConfig): Promise<WeeklyMealDay[]> {
  if (!config.officeCode.trim() || !config.schoolCode.trim()) return [];

  const now = new Date();
  const diffToMon = now.getDay() === 0 ? -6 : 1 - now.getDay();
  const mon = new Date(now);
  mon.setDate(now.getDate() + diffToMon);
  const fri = new Date(mon);
  fri.setDate(mon.getDate() + 4);

  const fmtCompact = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const fmtIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const dayLabels = ['월', '화', '수', '목', '금'] as const;
  const weekSkeleton: WeeklyMealDay[] = ([0, 1, 2, 3, 4] as WeekdayIndex[]).map((offset) => {
    const d = new Date(mon);
    d.setDate(mon.getDate() + offset);
    return {
      dayIdx: offset,
      date: fmtIso(d),
      dayLabel: dayLabels[offset],
      calories: '',
      dishes: [],
    };
  });

  const dateToIdx = new Map<string, number>();
  weekSkeleton.forEach((day, idx) => {
    dateToIdx.set(day.date.replace(/-/g, ''), idx);
  });

  const params = new URLSearchParams({
    Type: 'json',
    pIndex: '1',
    pSize: '50',
    ATPT_OFCDC_SC_CODE: config.officeCode.trim().toUpperCase(),
    SD_SCHUL_CODE: config.schoolCode.trim(),
    MLSV_FROM_YMD: fmtCompact(mon),
    MLSV_TO_YMD: fmtCompact(fri),
  });
  if (REGISTERED_NEIS_API_KEY) {
    params.set('KEY', REGISTERED_NEIS_API_KEY);
  }

  const res = await fetch(`https://open.neis.go.kr/hub/mealServiceDietInfo?${params.toString()}`);
  if (!res.ok) return [];
  const data = await res.json();
  const rows: Array<Record<string, string>> = data?.mealServiceDietInfo?.[1]?.row ?? [];
  if (rows.length === 0) return weekSkeleton;

  rows.forEach((row) => {
    const idx = dateToIdx.get(row.MLSV_YMD || '');
    if (idx === undefined) return;
    // Prefer lunch ('2') if multiple meal types exist for the same day
    const isLunch = row.MMEAL_SC_CODE === '2';
    if (weekSkeleton[idx].dishes.length > 0 && !isLunch) return;
    weekSkeleton[idx] = {
      ...weekSkeleton[idx],
      calories: row.CAL_INFO || '',
      dishes: parseNeisDishString(row.DDISH_NM || ''),
    };
  });

  return weekSkeleton;
}

const ELEMENTARY_PERIOD_TIMES: Record<number, { start: string; end: string }> = {
  1: { start: '09:00', end: '09:40' },
  2: { start: '09:50', end: '10:30' },
  3: { start: '10:40', end: '11:20' },
  4: { start: '11:30', end: '12:10' },
  5: { start: '13:00', end: '13:40' },
  6: { start: '13:50', end: '14:30' },
};

export async function fetchNeisTodayTimetable(
  config: NeisConfig,
  grade: string,
  classNm: string,
  schoolYear?: string,
  semester?: '1' | '2'
): Promise<TimetablePeriod[] | null> {
  const today = new Date();
  const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(
    today.getDate()
  ).padStart(2, '0')}`;

  const params = new URLSearchParams({
    Type: 'json',
    pIndex: '1',
    pSize: '100',
    ATPT_OFCDC_SC_CODE: config.officeCode.trim().toUpperCase(),
    SD_SCHUL_CODE: config.schoolCode.trim(),
    ALL_TI_YMD: ymd,
    GRADE: grade.trim(),
    CLASS_NM: classNm.trim(),
  });
  if (schoolYear) params.set('AY', schoolYear);
  if (semester) params.set('SEM', semester);
  if (REGISTERED_NEIS_API_KEY) {
    params.set('KEY', REGISTERED_NEIS_API_KEY);
  }

  const res = await fetch(`https://open.neis.go.kr/hub/elsTimetable?${params.toString()}`);
  if (!res.ok) return null;
  const data = await res.json();
  const rows: Array<Record<string, string>> = data?.elsTimetable?.[1]?.row ?? [];
  if (rows.length === 0) return null;

  return rows
    .map((r) => {
      const period = parseInt(r.PERIO, 10) || 1;
      const times = ELEMENTARY_PERIOD_TIMES[period] ?? { start: '14:50', end: '15:30' };
      const subject = (r.ITRT_CNTNT || '').replace(/\*/g, '').trim();
      const isSpecialist = subject.includes('영어') || subject.includes('체육') || subject.includes('음악');
      return {
        period,
        startTime: times.start,
        endTime: times.end,
        subject,
        isSpecialist,
        note: 'NEIS 실시간 시간표',
      };
    })
    .sort((a, b) => a.period - b.period);
}

/**
 * Fetches full Mon-Fri weekly elementary timetable in one NEIS elsTimetable call.
 */
export async function fetchNeisWeekTimetable(
  config: NeisConfig,
  grade: string,
  classNm: string,
  schoolYear?: string,
  semester?: '1' | '2'
): Promise<Record<0 | 1 | 2 | 3 | 4, TimetablePeriod[]> | null> {
  const now = new Date();
  const diffToMon = now.getDay() === 0 ? -6 : 1 - now.getDay();
  const mon = new Date(now);
  mon.setDate(now.getDate() + diffToMon);
  const fri = new Date(mon);
  fri.setDate(mon.getDate() + 4);

  const fmt = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

  const dateToDayIdx = new Map<string, 0 | 1 | 2 | 3 | 4>();
  ([0, 1, 2, 3, 4] as const).forEach((offset) => {
    const d = new Date(mon);
    d.setDate(mon.getDate() + offset);
    dateToDayIdx.set(fmt(d), offset);
  });

  const params = new URLSearchParams({
    Type: 'json',
    pIndex: '1',
    pSize: '200',
    ATPT_OFCDC_SC_CODE: config.officeCode.trim().toUpperCase(),
    SD_SCHUL_CODE: config.schoolCode.trim(),
    TI_FROM_YMD: fmt(mon),
    TI_TO_YMD: fmt(fri),
    GRADE: grade.trim(),
    CLASS_NM: classNm.trim(),
  });
  if (schoolYear) params.set('AY', schoolYear);
  if (semester) params.set('SEM', semester);
  if (REGISTERED_NEIS_API_KEY) {
    params.set('KEY', REGISTERED_NEIS_API_KEY);
  }

  const res = await fetch(`https://open.neis.go.kr/hub/elsTimetable?${params.toString()}`);
  if (!res.ok) return null;
  const data = await res.json();
  const rows: Array<Record<string, string>> = data?.elsTimetable?.[1]?.row ?? [];
  if (rows.length === 0) return null;

  const emptyDay = (): TimetablePeriod[] =>
    [1, 2, 3, 4, 5, 6].map((p) => ({
      period: p,
      startTime: ELEMENTARY_PERIOD_TIMES[p].start,
      endTime: ELEMENTARY_PERIOD_TIMES[p].end,
      subject: '',
    }));

  const weekly: Record<0 | 1 | 2 | 3 | 4, TimetablePeriod[]> = {
    0: emptyDay(),
    1: emptyDay(),
    2: emptyDay(),
    3: emptyDay(),
    4: emptyDay(),
  };

  rows.forEach((r) => {
    const dayIdx = dateToDayIdx.get(r.ALL_TI_YMD);
    const period = parseInt(r.PERIO, 10);
    if (dayIdx === undefined || Number.isNaN(period) || period < 1 || period > 6) return;
    const subject = (r.ITRT_CNTNT || '').replace(/\*/g, '').trim();
    const isSpecialist = subject.includes('영어') || subject.includes('체육') || subject.includes('음악');
    weekly[dayIdx][period - 1] = {
      period,
      startTime: ELEMENTARY_PERIOD_TIMES[period].start,
      endTime: ELEMENTARY_PERIOD_TIMES[period].end,
      subject,
      isSpecialist,
      note: 'NEIS 실시간 시간표',
    };
  });

  return weekly;
}

/**
 * Mirrors neis_time `SchoolSchedule` weekly academic calendar fetch.
 */
export async function fetchNeisWeekSchedule(config: NeisConfig): Promise<CalendarEvent[]> {
  const now = new Date();
  const diffToMon = now.getDay() === 0 ? -6 : 1 - now.getDay();
  const mon = new Date(now);
  mon.setDate(now.getDate() + diffToMon);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 13); // 2-week window for D-Day visibility

  const fmt = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

  const params = new URLSearchParams({
    Type: 'json',
    pIndex: '1',
    pSize: '50',
    ATPT_OFCDC_SC_CODE: config.officeCode.trim().toUpperCase(),
    SD_SCHUL_CODE: config.schoolCode.trim(),
    AA_FROM_YMD: fmt(mon),
    AA_TO_YMD: fmt(sun),
  });
  if (REGISTERED_NEIS_API_KEY) {
    params.set('KEY', REGISTERED_NEIS_API_KEY);
  }

  const res = await fetch(`https://open.neis.go.kr/hub/SchoolSchedule?${params.toString()}`);
  if (!res.ok) return [];
  const data = await res.json();
  const rows: Array<Record<string, string>> = data?.SchoolSchedule?.[1]?.row ?? [];

  const seen = new Set<string>();
  const events: CalendarEvent[] = [];
  rows.forEach((r) => {
    const rawDate = r.AA_YMD || '';
    const title = (r.EVENT_NM || '').trim();
    if (!rawDate || !title || title === '토요휴업일') return;
    const date = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;
    const dedup = `${date}_${title}`;
    if (seen.has(dedup)) return;
    seen.add(dedup);
    events.push({
      id: `neis-evt-${dedup}`,
      title,
      date,
      category: '학교행사',
      location: config.schoolName,
    });
  });

  return events;
}
