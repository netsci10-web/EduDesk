import gyeongnamSchoolsJson from '../data/gyeongnamSchools.json';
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

const BUNDLED_GYEONGNAM_SCHOOLS: NeisSchoolSearchResult[] =
  gyeongnamSchoolsJson as NeisSchoolSearchResult[];

export function hasRegisteredNeisKey(): boolean {
  return Boolean(REGISTERED_NEIS_API_KEY.trim()) || BUNDLED_GYEONGNAM_SCHOOLS.length > 0;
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
 * Loads all 524 Gyeongnam (S10) elementary schools classified by 창원/마산/진해 + 시/군 regions.
 * Uses the complete bundled S10 school directory so all 524 schools appear immediately even when
 * NEIS Open API sample mode caps unauthenticated requests at 5 rows.
 */
export async function loadGyeongnamElementarySchools(): Promise<NeisSchoolSearchResult[]> {
  if (gyeongnamSchoolsCache && gyeongnamSchoolsCache.length > 0) {
    return gyeongnamSchoolsCache;
  }

  if (!REGISTERED_NEIS_API_KEY.trim()) {
    gyeongnamSchoolsCache = BUNDLED_GYEONGNAM_SCHOOLS;
    return BUNDLED_GYEONGNAM_SCHOOLS;
  }

  try {
    const params = new URLSearchParams({
      Type: 'json',
      pIndex: '1',
      pSize: '1000',
      ATPT_OFCDC_SC_CODE: 'S10',
      SCHUL_KND_SC_NM: '초등학교',
      KEY: REGISTERED_NEIS_API_KEY.trim(),
    });

    const res = await fetch(`https://open.neis.go.kr/hub/schoolInfo?${params.toString()}`);
    if (!res.ok) {
      gyeongnamSchoolsCache = BUNDLED_GYEONGNAM_SCHOOLS;
      return BUNDLED_GYEONGNAM_SCHOOLS;
    }
    const data = await res.json();
    const rows: Array<Record<string, string>> = data?.schoolInfo?.[1]?.row ?? [];

    const list: NeisSchoolSearchResult[] = [];
    rows.forEach((row) => {
      const addr = `${row.ORG_RDNMA || ''} ${row.JU_ORG_NM || ''}`;
      let region = '';
      if (addr.includes('창원시') || addr.includes('창원교육지원청')) {
        region =
          addr.includes('마산합포구') || addr.includes('마산회원구')
            ? '마산'
            : addr.includes('진해구')
            ? '진해'
            : '창원';
      } else {
        for (const r of ALL_GYEONGNAM_REGIONS) {
          if (
            r !== '창원' &&
            r !== '마산' &&
            r !== '진해' &&
            (addr.includes(`${r}시`) || addr.includes(`${r}군`) || addr.includes(`${r}교육지원청`))
          ) {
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
          address: (row.ORG_RDNMA || '').trim(),
          phone: row.ORG_TELNO || '-',
          gyeongnamRegion: region,
        });
      }
    });

    if (list.length < 50) {
      gyeongnamSchoolsCache = BUNDLED_GYEONGNAM_SCHOOLS;
      return BUNDLED_GYEONGNAM_SCHOOLS;
    }

    list.sort((a, b) => a.schoolName.localeCompare(b.schoolName, 'ko'));
    gyeongnamSchoolsCache = list;
    return list;
  } catch {
    gyeongnamSchoolsCache = BUNDLED_GYEONGNAM_SCHOOLS;
    return BUNDLED_GYEONGNAM_SCHOOLS;
  }
}

export async function searchNeisSchools(
  schoolNameQuery: string,
  officeCode?: string
): Promise<NeisSchoolSearchResult[]> {
  const query = schoolNameQuery.trim();
  if (!query) return [];

  const localMatches: NeisSchoolSearchResult[] = [];
  if (!officeCode || officeCode === 'ALL' || officeCode === 'S10') {
    for (const s of BUNDLED_GYEONGNAM_SCHOOLS) {
      if (s.schoolName.includes(query) || s.address.includes(query)) {
        localMatches.push(s);
      }
    }
  }

  try {
    const params = new URLSearchParams({
      Type: 'json',
      pIndex: '1',
      pSize: '50',
      SCHUL_KND_SC_NM: '초등학교',
      SCHUL_NM: query,
    });
    if (REGISTERED_NEIS_API_KEY.trim()) {
      params.set('KEY', REGISTERED_NEIS_API_KEY.trim());
    }
    if (officeCode && officeCode !== 'ALL') {
      params.set('ATPT_OFCDC_SC_CODE', officeCode);
    }

    const res = await fetch(`https://open.neis.go.kr/hub/schoolInfo?${params.toString()}`);
    if (!res.ok) return localMatches;
    const data = await res.json();
    const rows: Array<Record<string, string>> = data?.schoolInfo?.[1]?.row ?? [];
    const seen = new Set(localMatches.map((s) => `${s.officeCode}-${s.schoolCode}`));
    const merged = [...localMatches];

    rows.forEach((r) => {
      const key = `${r.ATPT_OFCDC_SC_CODE}-${r.SD_SCHUL_CODE}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push({
          officeCode: r.ATPT_OFCDC_SC_CODE,
          officeName: r.ATPT_OFCDC_SC_NM,
          schoolCode: r.SD_SCHUL_CODE,
          schoolName: r.SCHUL_NM,
          address: r.ORG_RDNMA || '',
          phone: r.ORG_TELNO || '-',
        });
      }
    });
    return merged;
  } catch {
    return localMatches;
  }
}

async function fetchClassStructureForYear(
  officeCode: string,
  schoolCode: string,
  schoolYear: string
): Promise<Record<string, string[]>> {
  const grades = ['1', '2', '3', '4', '5', '6'];
  const map: Record<string, string[]> = {};

  await Promise.all(
    grades.map(async (grade) => {
      try {
        const params = new URLSearchParams({
          Type: 'json',
          pIndex: '1',
          pSize: '100',
          ATPT_OFCDC_SC_CODE: officeCode.trim().toUpperCase(),
          SD_SCHUL_CODE: schoolCode.trim(),
          AY: schoolYear,
          GRADE: grade,
        });
        if (REGISTERED_NEIS_API_KEY.trim()) {
          params.set('KEY', REGISTERED_NEIS_API_KEY.trim());
        }

        const res = await fetch(`https://open.neis.go.kr/hub/classInfo?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        const totalCount = Number(data?.classInfo?.[0]?.head?.[0]?.list_total_count ?? 0);
        const rows: Array<Record<string, string>> = data?.classInfo?.[1]?.row ?? [];

        const classes: string[] = [];
        rows.forEach((r) => {
          const c = (r.CLASS_NM || '').trim();
          if (c && !classes.includes(c)) {
            classes.push(c);
          }
        });

        // If NEIS sample mode capped rows at 5 while list_total_count > 5, fill numeric classes 1..totalCount
        const allNumeric = classes.length > 0 && classes.every((c) => /^\d+$/.test(c));
        if (totalCount > classes.length && (allNumeric || classes.length === 0)) {
          for (let n = 1; n <= totalCount; n++) {
            const s = String(n);
            if (!classes.includes(s)) {
              classes.push(s);
            }
          }
        }

        classes.sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));
        if (classes.length > 0) {
          map[grade] = classes;
        }
      } catch {
        // ignore individual grade error
      }
    })
  );

  return map;
}

/**
 * Fetches real grade (1~6학년) -> class list for a school & academic year from NEIS classInfo API.
 * Queries per grade (GRADE=1..6) so NEIS sample mode never truncates grades 2~6, and falls back
 * to the previous academic year if the school hasn't registered classInfo for the new year yet.
 */
export async function fetchNeisClassStructure(
  officeCode: string,
  schoolCode: string,
  schoolYear: string
): Promise<Record<string, string[]>> {
  let map = await fetchClassStructureForYear(officeCode, schoolCode, schoolYear);

  if (Object.keys(map).length === 0) {
    const prevYear = String((parseInt(schoolYear, 10) || 2026) - 1);
    map = await fetchClassStructureForYear(officeCode, schoolCode, prevYear);
  }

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
  if (REGISTERED_NEIS_API_KEY.trim()) {
    params.set('KEY', REGISTERED_NEIS_API_KEY.trim());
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
  if (REGISTERED_NEIS_API_KEY.trim()) {
    params.set('KEY', REGISTERED_NEIS_API_KEY.trim());
  }

  const res = await fetch(`https://open.neis.go.kr/hub/mealServiceDietInfo?${params.toString()}`);
  if (!res.ok) return [];
  const data = await res.json();
  const rows: Array<Record<string, string>> = data?.mealServiceDietInfo?.[1]?.row ?? [];
  if (rows.length === 0) return weekSkeleton;

  rows.forEach((row) => {
    const idx = dateToIdx.get(row.MLSV_YMD || '');
    if (idx === undefined) return;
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

async function fetchNeisSingleDayTimetableRows(
  config: NeisConfig,
  ymd: string,
  grade: string,
  classNm: string,
  schoolYear?: string,
  semester?: '1' | '2'
): Promise<Array<Record<string, string>>> {
  const buildParams = (perio?: string) => {
    const params = new URLSearchParams({
      Type: 'json',
      pIndex: '1',
      pSize: '50',
      ATPT_OFCDC_SC_CODE: config.officeCode.trim().toUpperCase(),
      SD_SCHUL_CODE: config.schoolCode.trim(),
      ALL_TI_YMD: ymd,
      GRADE: grade.trim(),
      CLASS_NM: classNm.trim(),
    });
    if (schoolYear) params.set('AY', schoolYear);
    if (semester) params.set('SEM', semester);
    if (perio) params.set('PERIO', perio);
    if (REGISTERED_NEIS_API_KEY.trim()) {
      params.set('KEY', REGISTERED_NEIS_API_KEY.trim());
    }
    return params;
  };

  try {
    const res = await fetch(`https://open.neis.go.kr/hub/elsTimetable?${buildParams().toString()}`);
    if (!res.ok) return [];
    const data = await res.json();
    const totalCount = Number(data?.elsTimetable?.[0]?.head?.[0]?.list_total_count ?? 0);
    const rows: Array<Record<string, string>> = [...(data?.elsTimetable?.[1]?.row ?? [])];

    // If NEIS sample mode capped at 5 rows and 6th period exists, fetch period 6 explicitly
    if (totalCount > rows.length && !rows.some((r) => String(r.PERIO) === '6')) {
      const p6Res = await fetch(
        `https://open.neis.go.kr/hub/elsTimetable?${buildParams('6').toString()}`
      );
      if (p6Res.ok) {
        const p6Data = await p6Res.json();
        const p6Rows: Array<Record<string, string>> = p6Data?.elsTimetable?.[1]?.row ?? [];
        rows.push(...p6Rows);
      }
    }
    return rows;
  } catch {
    return [];
  }
}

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

  const rows = await fetchNeisSingleDayTimetableRows(
    config,
    ymd,
    grade,
    classNm,
    schoolYear,
    semester
  );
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

async function fetchWeekTimetableForBaseDate(
  baseMonday: Date,
  config: NeisConfig,
  grade: string,
  classNm: string,
  schoolYear?: string,
  semester?: '1' | '2'
): Promise<Record<0 | 1 | 2 | 3 | 4, TimetablePeriod[]> | null> {
  const fmt = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

  const dayOffsets = [0, 1, 2, 3, 4] as const;
  const dayResults = await Promise.all(
    dayOffsets.map(async (offset) => {
      const d = new Date(baseMonday);
      d.setDate(baseMonday.getDate() + offset);
      const rows = await fetchNeisSingleDayTimetableRows(
        config,
        fmt(d),
        grade,
        classNm,
        schoolYear,
        semester
      );
      return { offset, rows };
    })
  );

  const totalFetchedRows = dayResults.reduce((acc, item) => acc + item.rows.length, 0);
  if (totalFetchedRows === 0) return null;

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

  dayResults.forEach(({ offset, rows }) => {
    rows.forEach((r) => {
      const period = parseInt(r.PERIO, 10);
      if (Number.isNaN(period) || period < 1 || period > 6) return;
      const subject = (r.ITRT_CNTNT || '').replace(/\*/g, '').trim();
      const isSpecialist =
        subject.includes('영어') || subject.includes('체육') || subject.includes('음악');
      weekly[offset][period - 1] = {
        period,
        startTime: ELEMENTARY_PERIOD_TIMES[period].start,
        endTime: ELEMENTARY_PERIOD_TIMES[period].end,
        subject,
        isSpecialist,
        note: 'NEIS 실시간 시간표',
      };
    });
  });

  return weekly;
}

/**
 * Fetches full Mon-Fri weekly elementary timetable by querying each weekday (Mon~Fri) in parallel
 * so NEIS sample mode never truncates Tuesday~Friday.
 */
export async function fetchNeisWeekTimetable(
  config: NeisConfig,
  grade: string,
  classNm: string,
  schoolYear?: string,
  semester?: '1' | '2'
): Promise<Record<0 | 1 | 2 | 3 | 4, TimetablePeriod[]> | null> {
  const now = new Date();
  const targetYear = parseInt(schoolYear || String(now.getFullYear()), 10) || now.getFullYear();

  const refDate = new Date(now);
  refDate.setFullYear(targetYear);
  const diffToMon = refDate.getDay() === 0 ? -6 : 1 - refDate.getDay();
  const mon = new Date(refDate);
  mon.setDate(refDate.getDate() + diffToMon);

  let weekly = await fetchWeekTimetableForBaseDate(
    mon,
    config,
    grade,
    classNm,
    String(targetYear),
    semester
  );

  // If the current week has no NEIS timetable registered (e.g. 2026 not uploaded yet or vacation), try corresponding week in 2025
  if (!weekly && targetYear >= 2026) {
    const fallbackDate = new Date(now);
    fallbackDate.setFullYear(2025);
    const fbDiff = fallbackDate.getDay() === 0 ? -6 : 1 - fallbackDate.getDay();
    const fbMon = new Date(fallbackDate);
    fbMon.setDate(fallbackDate.getDate() + fbDiff);
    weekly = await fetchWeekTimetableForBaseDate(
      fbMon,
      config,
      grade,
      classNm,
      '2025',
      semester
    );
  }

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
  sun.setDate(mon.getDate() + 13);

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
  if (REGISTERED_NEIS_API_KEY.trim()) {
    params.set('KEY', REGISTERED_NEIS_API_KEY.trim());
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

export interface SchoolClassDailyTimetable {
  grade: string;
  classNm: string;
  label: string; // e.g. "5-1"
  periods: Record<number, string>; // 1..6 -> subject name
}

export interface SchoolWideDailyTimetableResult {
  requestedDate: string; // YYYY-MM-DD
  resolvedDate: string; // YYYY-MM-DD (actual NEIS date fetched)
  fallbackNotice?: string;
  schoolName: string;
  grades: string[];
  classes: SchoolClassDailyTimetable[];
  fetchedAt: string;
}

const schoolWideTimetableCache = new Map<
  string,
  { timestamp: number; data: SchoolWideDailyTimetableResult }
>();

function formatDateCompact(dateIso: string): string {
  return dateIso.replace(/-/g, '').slice(0, 8);
}

function shiftIsoDate(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

async function fetchSchoolWideForExactDate(
  config: NeisConfig,
  dateIso: string,
  classStructure: Record<string, string[]>,
  schoolYear?: string,
  semester?: '1' | '2'
): Promise<SchoolClassDailyTimetable[]> {
  const ymd = formatDateCompact(dateIso);
  const classPairs: Array<{ grade: string; classNm: string }> = [];
  const sortedGrades = Object.keys(classStructure).sort((a, b) =>
    a.localeCompare(b, 'ko', { numeric: true })
  );

  for (const g of sortedGrades) {
    for (const c of classStructure[g] || []) {
      classPairs.push({ grade: g, classNm: c });
    }
  }

  // Fast path: when a registered NEIS API key exists, fetch all classes in one call
  if (REGISTERED_NEIS_API_KEY.trim()) {
    try {
      const params = new URLSearchParams({
        Type: 'json',
        pIndex: '1',
        pSize: '1000',
        ATPT_OFCDC_SC_CODE: config.officeCode.trim().toUpperCase(),
        SD_SCHUL_CODE: config.schoolCode.trim(),
        ALL_TI_YMD: ymd,
        KEY: REGISTERED_NEIS_API_KEY.trim(),
      });
      if (schoolYear) params.set('AY', schoolYear);
      if (semester) params.set('SEM', semester);

      const res = await fetch(`https://open.neis.go.kr/hub/elsTimetable?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const rows: Array<Record<string, string>> = data?.elsTimetable?.[1]?.row ?? [];
        if (rows.length > 0) {
          const map = new Map<string, SchoolClassDailyTimetable>();
          classPairs.forEach(({ grade, classNm }) => {
            const key = `${grade}-${classNm}`;
            map.set(key, { grade, classNm, label: key, periods: {} });
          });
          rows.forEach((r) => {
            const g = (r.GRADE || '').trim();
            const c = (r.CLASS_NM || '').trim();
            const p = parseInt(r.PERIO, 10);
            if (!g || !c || Number.isNaN(p) || p < 1 || p > 7) return;
            const key = `${g}-${c}`;
            const entry = map.get(key) ?? { grade: g, classNm: c, label: key, periods: {} };
            entry.periods[p] = (r.ITRT_CNTNT || '').replace(/\*/g, '').trim();
            map.set(key, entry);
          });
          return Array.from(map.values()).sort(
            (a, b) =>
              a.grade.localeCompare(b.grade, 'ko', { numeric: true }) ||
              a.classNm.localeCompare(b.classNm, 'ko', { numeric: true })
          );
        }
      }
    } catch {
      // Fall through to per-class fetch
    }
  }

  // Public sample mode (or fallback): fetch per class with bounded concurrency (6 at a time)
  const results: SchoolClassDailyTimetable[] = [];
  const BATCH_SIZE = 6;

  for (let i = 0; i < classPairs.length; i += BATCH_SIZE) {
    const batch = classPairs.slice(i, i + BATCH_SIZE);
    const batchOut = await Promise.all(
      batch.map(async ({ grade, classNm }) => {
        const rows = await fetchNeisSingleDayTimetableRows(
          config,
          ymd,
          grade,
          classNm,
          schoolYear,
          semester
        );
        const periods: Record<number, string> = {};
        rows.forEach((r) => {
          const p = parseInt(r.PERIO, 10);
          if (Number.isNaN(p) || p < 1 || p > 7) return;
          const subj = (r.ITRT_CNTNT || '').replace(/\*/g, '').trim();
          if (subj) periods[p] = subj;
        });
        return {
          grade,
          classNm,
          label: `${grade}-${classNm}`,
          periods,
        };
      })
    );
    results.push(...batchOut);
  }

  return results;
}

/**
 * Fetches school-wide daily timetable across all grades and classes from NEIS Open API.
 * Includes weekend/unregistered-year fallback so administrators always see real school data with clear date badges.
 */
export async function fetchNeisSchoolWideDailyTimetable(
  config: NeisConfig,
  dateIso: string,
  schoolYear?: string,
  semester?: '1' | '2',
  forceRefresh = false
): Promise<SchoolWideDailyTimetableResult> {
  const officeCode = config.officeCode.trim().toUpperCase();
  const schoolCode = config.schoolCode.trim();
  const cacheKey = `${officeCode}_${schoolCode}_${dateIso}`;

  if (!forceRefresh) {
    const cached = schoolWideTimetableCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < 10 * 60 * 1000) {
      return cached.data;
    }
  }

  const fetchedAt = new Date().toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  if (!officeCode || !schoolCode) {
    return {
      requestedDate: dateIso,
      resolvedDate: dateIso,
      schoolName: config.schoolName || '',
      grades: [],
      classes: [],
      fetchedAt,
    };
  }

  const targetYear = schoolYear || dateIso.slice(0, 4);
  const classStructure = await fetchNeisClassStructure(officeCode, schoolCode, targetYear);
  const grades = Object.keys(classStructure).sort((a, b) =>
    a.localeCompare(b, 'ko', { numeric: true })
  );

  if (grades.length === 0) {
    return {
      requestedDate: dateIso,
      resolvedDate: dateIso,
      schoolName: config.schoolName,
      grades: [],
      classes: [],
      fetchedAt,
    };
  }

  const hasAnyPeriods = (list: SchoolClassDailyTimetable[]) =>
    list.some((cls) => Object.keys(cls.periods).length > 0);

  // 1. Try exact requested date
  let resolvedDate = dateIso;
  let fallbackNotice: string | undefined;
  let classes = await fetchSchoolWideForExactDate(
    config,
    dateIso,
    classStructure,
    targetYear,
    semester
  );

  // 2. If weekend and empty, try preceding Friday
  if (!hasAnyPeriods(classes)) {
    const [y, m, d] = dateIso.split('-').map(Number);
    const dow = new Date(y, (m || 1) - 1, d || 1).getDay();
    if (dow === 0 || dow === 6) {
      const friDate = shiftIsoDate(dateIso, dow === 6 ? -1 : -2);
      const friClasses = await fetchSchoolWideForExactDate(
        config,
        friDate,
        classStructure,
        targetYear,
        semester
      );
      if (hasAnyPeriods(friClasses)) {
        classes = friClasses;
        resolvedDate = friDate;
        fallbackNotice = `주말로 인해 직전 등교일(${friDate}) 시간표를 표시 중`;
      }
    }
  }

  // 3. If requested year >= 2026 has no NEIS timetable yet, try corresponding weekday in previous year (2025)
  if (!hasAnyPeriods(classes) && parseInt(dateIso.slice(0, 4), 10) >= 2026) {
    const [y, m, d] = dateIso.split('-').map(Number);
    const reqDt = new Date(y, (m || 1) - 1, d || 1);
    const prevYr = y - 1;
    const prevBase = new Date(prevYr, (m || 1) - 1, d || 1);
    // Align weekday to match the requested weekday (or Friday if weekend)
    const desiredDow = reqDt.getDay() === 0 || reqDt.getDay() === 6 ? 5 : reqDt.getDay();
    const diffDow = desiredDow - prevBase.getDay();
    prevBase.setDate(prevBase.getDate() + diffDow);
    const prevDateIso = `${prevBase.getFullYear()}-${String(prevBase.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(prevBase.getDate()).padStart(2, '0')}`;

    const prevClasses = await fetchSchoolWideForExactDate(
      config,
      prevDateIso,
      classStructure,
      String(prevYr),
      semester
    );
    if (hasAnyPeriods(prevClasses)) {
      classes = prevClasses;
      resolvedDate = prevDateIso;
      fallbackNotice = `${dateIso} NEIS 미등록으로 전년 동일 요일(${prevDateIso}) 기준 표시`;
    }
  }

  const data: SchoolWideDailyTimetableResult = {
    requestedDate: dateIso,
    resolvedDate,
    fallbackNotice,
    schoolName: config.schoolName,
    grades,
    classes,
    fetchedAt,
  };

  schoolWideTimetableCache.set(cacheKey, { timestamp: Date.now(), data });
  return data;
}

