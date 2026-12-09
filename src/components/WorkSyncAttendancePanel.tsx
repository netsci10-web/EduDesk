import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileUp,
  ListChecks,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  Umbrella,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  abbreviateVacationStatus,
  buildWorkSyncBackupCsv,
  calcWorkMinutes,
  clampDateToYear,
  classifyLeaveType,
  formatHHMM,
  formatIsoDate,
  formatWorkDuration,
  getLeaveTypeRank,
  getPositionRank,
  loadWorkSyncDepartments,
  loadWorkSyncEvents,
  loadWorkSyncStaff,
  loadWorkSyncVacationConfig,
  normalizePosition,
  parseNeisAttendanceUpload,
  parseNeisPeriodRange,
  parseWorkSyncBackupCsvFile,
  requiresEvidenceDoc,
  saveWorkSyncDepartments,
  saveWorkSyncEvents,
  saveWorkSyncStaff,
  saveWorkSyncVacationConfig,
  sortStaffList,
  subscribeWorkSyncUpdates,
  WORKSYNC_LEAVE_TYPES,
  WORKSYNC_TYPE_BADGE,
  WORKSYNC_TYPE_DOT,
  type WorkSyncEvent,
  type WorkSyncLeaveType,
  type WorkSyncParsedPreview,
  type WorkSyncStaff,
  type WorkSyncVacationConfig,
} from '../services/workSyncStorage';

export type WorkSyncSubView =
  | 'calendar'
  | 'list'
  | 'organization'
  | 'management'
  | 'vacation'
  | 'upload'
  | 'settings';

interface WorkSyncAttendancePanelProps {
  schoolName?: string;
  now: Date;
  onSyncEventToSubstitute?: (ev: WorkSyncEvent) => void;
}

const SUB_TABS: Array<{ id: WorkSyncSubView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'calendar', label: '근무 달력', icon: CalendarIcon },
  { id: 'list', label: '전체 목록', icon: ListChecks },
  { id: 'organization', label: '기관 복무 현황', icon: Building2 },
  { id: 'management', label: '연간 복무 관리', icon: ClipboardList },
  { id: 'vacation', label: '방학중 복무', icon: Umbrella },
  { id: 'upload', label: '복무 파일 관리', icon: FileUp },
  { id: 'settings', label: '인사·조직 설정', icon: Settings },
];

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];

export const WorkSyncAttendancePanel: React.FC<WorkSyncAttendancePanelProps> = ({
  schoolName,
  now,
  onSyncEventToSubstitute,
}) => {
  const [subView, setSubView] = useState<WorkSyncSubView>('calendar');
  const [departments, setDepartments] = useState<string[]>(() =>
    loadWorkSyncDepartments(schoolName)
  );
  const [staff, setStaff] = useState<WorkSyncStaff[]>(() => loadWorkSyncStaff());
  const [events, setEvents] = useState<WorkSyncEvent[]>(() => loadWorkSyncEvents());
  const [vacConfig, setVacConfig] = useState<WorkSyncVacationConfig>(() =>
    loadWorkSyncVacationConfig(now.getFullYear())
  );
  const [toast, setToast] = useState<string | null>(null);

  // Sync across tabs/widgets if updated elsewhere
  useEffect(() => {
    return subscribeWorkSyncUpdates(() => {
      setDepartments(loadWorkSyncDepartments(schoolName));
      setStaff(loadWorkSyncStaff());
      setEvents(loadWorkSyncEvents());
    });
  }, [schoolName]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3600);
  };

  const commitDepartments = (next: string[]) => {
    setDepartments(next);
    saveWorkSyncDepartments(next);
  };

  const commitStaff = (next: WorkSyncStaff[]) => {
    setStaff(next);
    saveWorkSyncStaff(next);
  };

  const commitEvents = (next: WorkSyncEvent[]) => {
    setEvents(next);
    saveWorkSyncEvents(next);
  };

  const commitVacConfig = (next: WorkSyncVacationConfig) => {
    setVacConfig(next);
    saveWorkSyncVacationConfig(next);
  };

  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  // Today's real-time KPI summary
  const todayKpi = useMemo(() => {
    const active = events.filter((ev) => {
      const s = formatIsoDate(new Date(ev.start));
      const e = formatIsoDate(new Date(ev.end));
      return s <= todayIso && todayIso <= e;
    });
    const absentSet = new Set(active.map((e) => e.name));
    const tripAndOfficial = active.filter((e) => e.type === '출장' || e.type === '공가').length;
    const leaveAbsent = active.filter((e) => e.type !== '출장' && e.type !== '공가').length;
    const missingDocs = events.filter(
      (ev) => requiresEvidenceDoc(ev.type, ev.originalStatus, ev.details) && !ev.hasAttachment
    ).length;
    return {
      totalStaff: staff.length,
      present: Math.max(0, staff.length - absentSet.size),
      leaveAbsent,
      tripAndOfficial,
      missingDocs,
    };
  }, [events, staff, todayIso]);

  // ── Create / Edit Event Modal State ─────────────────────────
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<WorkSyncLeaveType>('연가');
  const [formOrigStatus, setFormOrigStatus] = useState('');
  const [formStartDate, setFormStartDate] = useState(todayIso);
  const [formEndDate, setFormEndDate] = useState(todayIso);
  const [formStartTime, setFormStartTime] = useState('09:00');
  const [formEndTime, setFormEndTime] = useState('17:00');
  const [formDetails, setFormDetails] = useState('');
  const [formTripType, setFormTripType] = useState('관내출장');
  const [formTripPlace, setFormTripPlace] = useState('');
  const [formHasAttachment, setFormHasAttachment] = useState(false);

  // Event Detail Inspection Modal
  const [detailEvent, setDetailEvent] = useState<WorkSyncEvent | null>(null);
  const [annualDetailModal, setAnnualDetailModal] = useState<{
    title: string;
    items: Array<WorkSyncEvent & { clampedMins: number }>;
  } | null>(null);

  const openCreateModal = (presetDate?: string) => {
    const targetDate = presetDate || todayIso;
    setEditingEventId(null);
    setFormName(staff[0]?.name || '');
    setFormType('연가');
    setFormOrigStatus('');
    setFormStartDate(targetDate);
    setFormEndDate(targetDate);
    setFormStartTime('09:00');
    setFormEndTime('17:00');
    setFormDetails('');
    setFormTripType('관내출장');
    setFormTripPlace('');
    setFormHasAttachment(false);
    setEventModalOpen(true);
  };

  const openEditModal = (ev: WorkSyncEvent) => {
    const s = new Date(ev.start);
    const e = new Date(ev.end);
    setEditingEventId(ev.id);
    setFormName(ev.name);
    setFormType(ev.type);
    setFormOrigStatus(ev.originalStatus || ev.type);
    setFormStartDate(formatIsoDate(s));
    setFormEndDate(formatIsoDate(e));
    setFormStartTime(formatHHMM(s) || '09:00');
    setFormEndTime(formatHHMM(e) || '17:00');
    setFormDetails(ev.details || '');
    setFormTripType(ev.tripType || '관내출장');
    setFormTripPlace(ev.tripPlace || '');
    setFormHasAttachment(ev.hasAttachment);
    setDetailEvent(null);
    setEventModalOpen(true);
  };

  const handleSaveEventForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (!cleanName) return;
    const [sy, sm, sd] = formStartDate.split('-').map(Number);
    const [ey, em, ed] = (formEndDate || formStartDate).split('-').map(Number);
    const [sh, smin] = (formStartTime || '09:00').split(':').map(Number);
    const [eh, emin] = (formEndTime || '17:00').split(':').map(Number);
    const startDt = new Date(sy, (sm || 1) - 1, sd || 1, sh || 0, smin || 0);
    const endDt = new Date(ey, (em || 1) - 1, ed || 1, eh || 0, emin || 0);
    if (endDt < startDt) {
      endDt.setTime(startDt.getTime());
    }

    const matchedStaff = staff.find((st) => st.name === cleanName);
    const record: WorkSyncEvent = {
      id: editingEventId || `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      position: matchedStaff?.position || '교사',
      start: startDt.toISOString(),
      end: endDt.toISOString(),
      type: formType,
      originalStatus: formOrigStatus.trim() || (formType === '출장' ? formTripType : formType),
      details: formDetails.trim() || '-',
      hasAttachment: formHasAttachment,
      tripType: formType === '출장' ? formTripType : undefined,
      tripPlace: formType === '출장' ? formTripPlace.trim() || undefined : undefined,
    };

    if (editingEventId) {
      commitEvents(events.map((item) => (item.id === editingEventId ? record : item)));
      showToast(`${cleanName} 님의 복무가 수정되었습니다.`);
    } else {
      commitEvents([record, ...events]);
      // Auto-register staff if missing
      if (!matchedStaff) {
        const nextStaff = sortStaffList(
          [
            ...staff,
            {
              id: `st-${Date.now()}`,
              department: departments[0] || schoolName || '마산중앙초등학교',
              position: '교사',
              name: cleanName,
            },
          ],
          'position'
        );
        commitStaff(nextStaff);
      }
      if (requiresEvidenceDoc(record.type, record.originalStatus, record.details) && !record.hasAttachment) {
        showToast(`${cleanName} 님 ${record.originalStatus} 등록됨 (주의: 증빙서류 미제출 상태)`);
      } else {
        showToast(`${cleanName} 님의 ${record.type} 일정이 등록되었습니다.`);
      }
    }
    setEventModalOpen(false);
  };

  const handleDeleteEvent = (id: string) => {
    commitEvents(events.filter((ev) => ev.id !== id));
    if (detailEvent?.id === id) setDetailEvent(null);
    showToast('복무 기록이 삭제되었습니다.');
  };

  const handleToggleAttachment = (id: string) => {
    commitEvents(
      events.map((ev) => (ev.id === id ? { ...ev, hasAttachment: !ev.hasAttachment } : ev))
    );
    if (detailEvent?.id === id) {
      setDetailEvent({ ...detailEvent, hasAttachment: !detailEvent.hasAttachment });
    }
  };

  // ── 1. Calendar View State ──────────────────────────────────
  const [calYear, setCalYear] = useState(() => now.getFullYear());
  const [calMonth, setCalMonth] = useState(() => now.getMonth());
  const [calSelectedStaff, setCalSelectedStaff] = useState<string[]>([]);
  const [calStaffDropdownOpen, setCalStaffDropdownOpen] = useState(false);
  const [calStaffSearch, setCalStaffSearch] = useState('');

  const calendarDays = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const startDow = firstDay.getDay();
    const lastDate = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ date: Date; iso: string; isCurrentMonth: boolean }> = [];

    for (let i = startDow - 1; i >= 0; i--) {
      const d = new Date(calYear, calMonth, -i);
      cells.push({ date: d, iso: formatIsoDate(d), isCurrentMonth: false });
    }
    for (let dNum = 1; dNum <= lastDate; dNum++) {
      const d = new Date(calYear, calMonth, dNum);
      cells.push({ date: d, iso: formatIsoDate(d), isCurrentMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const nextIdx = cells.length - (startDow + lastDate) + 1;
      const d = new Date(calYear, calMonth + 1, nextIdx);
      cells.push({ date: d, iso: formatIsoDate(d), isCurrentMonth: false });
    }
    return cells;
  }, [calYear, calMonth]);

  const calendarEventsByIso = useMemo(() => {
    const map = new Map<string, WorkSyncEvent[]>();
    const filterSet = calSelectedStaff.length > 0 ? new Set(calSelectedStaff) : null;
    events.forEach((ev) => {
      if (filterSet && !filterSet.has(ev.name)) return;
      const s = new Date(ev.start);
      const e = new Date(ev.end);
      const cursor = new Date(s.getFullYear(), s.getMonth(), s.getDate());
      const endDay = new Date(e.getFullYear(), e.getMonth(), e.getDate());
      let guard = 0;
      while (cursor <= endDay && guard < 120) {
        const key = formatIsoDate(cursor);
        const list = map.get(key) ?? [];
        list.push(ev);
        map.set(key, list);
        cursor.setDate(cursor.getDate() + 1);
        guard++;
      }
    });
    map.forEach((arr, k) => {
      arr.sort((a, b) => {
        const ra = getLeaveTypeRank(a.type);
        const rb = getLeaveTypeRank(b.type);
        return ra !== rb ? ra - rb : a.name.localeCompare(b.name, 'ko');
      });
      map.set(k, arr);
    });
    return map;
  }, [events, calSelectedStaff]);

  // ── 2. List View State ──────────────────────────────────────
  const [listSearchName, setListSearchName] = useState('');
  const [listTypeFilter, setListTypeFilter] = useState<string>('전체');
  const [listStartDate, setListStartDate] = useState('');
  const [listEndDate, setListEndDate] = useState('');

  const filteredListEvents = useMemo(() => {
    const q = listSearchName.trim().toLowerCase();
    return [...events]
      .filter((ev) => {
        if (q && !ev.name.toLowerCase().includes(q) && !ev.details.toLowerCase().includes(q)) {
          return false;
        }
        if (listTypeFilter !== '전체' && ev.type !== listTypeFilter) return false;
        const sIso = formatIsoDate(new Date(ev.start));
        const eIso = formatIsoDate(new Date(ev.end));
        if (listStartDate && eIso < listStartDate) return false;
        if (listEndDate && sIso > listEndDate) return false;
        return true;
      })
      .sort((a, b) => new Date(b.start).getTime() - new Date(a.start).getTime());
  }, [events, listSearchName, listTypeFilter, listStartDate, listEndDate]);

  const filteredListTotalMins = useMemo(() => {
    return filteredListEvents.reduce(
      (sum, ev) => sum + calcWorkMinutes(new Date(ev.start), new Date(ev.end)),
      0
    );
  }, [filteredListEvents]);

  // ── 3. Organization Status View State ───────────────────────
  const [orgDate, setOrgDate] = useState(todayIso);
  const [orgDeptFilter, setOrgDeptFilter] = useState('전체');

  const orgRows = useMemo(() => {
    const sortedStaff = sortStaffList(
      staff.filter((s) => orgDeptFilter === '전체' || s.department === orgDeptFilter),
      'position'
    );
    return sortedStaff.map((st) => {
      const matched = events.filter((ev) => {
        if (ev.name !== st.name) return false;
        const s = formatIsoDate(new Date(ev.start));
        const e = formatIsoDate(new Date(ev.end));
        return s <= orgDate && orgDate <= e;
      });
      return { staff: st, activeEvents: matched };
    });
  }, [staff, events, orgDate, orgDeptFilter]);

  const orgCounts = useMemo(() => {
    const total = orgRows.length;
    const absent = orgRows.filter((r) => r.activeEvents.length > 0).length;
    const trip = orgRows.filter((r) =>
      r.activeEvents.some((e) => e.type === '출장' || e.type === '공가')
    ).length;
    return {
      total,
      present: total - absent,
      absent,
      trip,
    };
  }, [orgRows]);

  // ── 4. Annual Management View State ─────────────────────────
  const [mgmtYear, setMgmtYear] = useState(() => now.getFullYear());

  const annualSummary = useMemo(() => {
    const yearEvents = events
      .filter((ev) => {
        const sy = new Date(ev.start).getFullYear();
        const ey = new Date(ev.end).getFullYear();
        return sy <= mgmtYear && ey >= mgmtYear;
      })
      .map((ev) => {
        const cs = clampDateToYear(new Date(ev.start), mgmtYear);
        const ce = clampDateToYear(new Date(ev.end), mgmtYear);
        return { ...ev, clampedMins: calcWorkMinutes(cs, ce) };
      });

    const missingDocs = yearEvents
      .filter((ev) => requiresEvidenceDoc(ev.type, ev.originalStatus, ev.details) && !ev.hasAttachment)
      .sort((a, b) => new Date(b.start).getTime() - new Date(a.start).getTime());

    const childcareMap = new Map<
      string,
      { name: string; position: string; mins: number; items: typeof yearEvents }
    >();
    const sickMap = new Map<
      string,
      { name: string; position: string; mins: number; items: typeof yearEvents }
    >();
    const staffTotals = new Map<
      string,
      {
        name: string;
        position: string;
        byType: Record<string, number>;
        totalMins: number;
        items: typeof yearEvents;
      }
    >();

    yearEvents.forEach((ev) => {
      const pos = staff.find((s) => s.name === ev.name)?.position || ev.position || '교사';
      const labelText = `${ev.originalStatus} ${ev.details}`;
      if (labelText.includes('육아') || labelText.includes('모성보호')) {
        const cur = childcareMap.get(ev.name) ?? { name: ev.name, position: pos, mins: 0, items: [] };
        cur.mins += ev.clampedMins;
        cur.items.push(ev);
        childcareMap.set(ev.name, cur);
      }
      if (ev.type === '병가') {
        const cur = sickMap.get(ev.name) ?? { name: ev.name, position: pos, mins: 0, items: [] };
        cur.mins += ev.clampedMins;
        cur.items.push(ev);
        sickMap.set(ev.name, cur);
      }
      const stEntry = staffTotals.get(ev.name) ?? {
        name: ev.name,
        position: pos,
        byType: {},
        totalMins: 0,
        items: [],
      };
      stEntry.byType[ev.type] = (stEntry.byType[ev.type] || 0) + ev.clampedMins;
      stEntry.totalMins += ev.clampedMins;
      stEntry.items.push(ev);
      staffTotals.set(ev.name, stEntry);
    });

    const sortByPosAndName = <T extends { position: string; name: string }>(arr: T[]) =>
      arr.sort((a, b) => {
        const ra = getPositionRank(a.position);
        const rb = getPositionRank(b.position);
        return ra !== rb ? ra - rb : a.name.localeCompare(b.name, 'ko');
      });

    return {
      missingDocs,
      childcareStats: sortByPosAndName(Array.from(childcareMap.values())),
      sickStats: sortByPosAndName(Array.from(sickMap.values())),
      allStats: sortByPosAndName(Array.from(staffTotals.values())),
    };
  }, [events, mgmtYear, staff]);

  // ── 5. Vacation Status View State ───────────────────────────
  const [vacSearch, setVacSearch] = useState('');
  const [vacDept, setVacDept] = useState('전체');
  const [vacEditOpen, setVacEditOpen] = useState(false);

  const vacationDates = useMemo(() => {
    const out: Date[] = [];
    if (!vacConfig.activeStart || !vacConfig.activeEnd) return out;
    const s = new Date(vacConfig.activeStart);
    const e = new Date(vacConfig.activeEnd);
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || s > e) return out;
    const cursor = new Date(s.getFullYear(), s.getMonth(), s.getDate());
    let guard = 0;
    while (cursor <= e && guard < 90) {
      out.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
      guard++;
    }
    return out;
  }, [vacConfig.activeStart, vacConfig.activeEnd]);

  const vacationStaff = useMemo(() => {
    const q = vacSearch.trim().toLowerCase();
    return sortStaffList(
      staff.filter((s) => {
        if (vacDept !== '전체' && s.department !== vacDept) return false;
        if (!q) return true;
        return s.name.toLowerCase().includes(q) || s.position.toLowerCase().includes(q);
      }),
      'position'
    );
  }, [staff, vacDept, vacSearch]);

  // ── 6. Upload / Backup View State ───────────────────────────
  const [uploadTab, setUploadTab] = useState<'period' | 'trip' | 'backup'>('period');
  const [parsedPreview, setParsedPreview] = useState<WorkSyncParsedPreview[]>([]);
  const [uploadStatusMsg, setUploadStatusMsg] = useState('');
  const [uploadBusy, setUploadBusy] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const handleUploadFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadBusy(true);
    setUploadStatusMsg('파일 분석 중…');
    try {
      const mode = uploadTab === 'trip' ? 'trip' : 'period';
      const { items, error } = await parseNeisAttendanceUpload(file, mode, staff, departments);
      if (error) {
        setParsedPreview([]);
        setUploadStatusMsg(error);
      } else {
        setParsedPreview(items);
        setUploadStatusMsg(`결재 완결 데이터 ${items.length}건 분석 완료 (아래 [최종 반영]을 눌러주세요)`);
      }
    } catch {
      setParsedPreview([]);
      setUploadStatusMsg('파일을 읽는 중 오류가 발생했습니다. CSV 또는 엑셀(.xlsx/.xls) 파일을 확인해 주세요.');
    } finally {
      setUploadBusy(false);
      e.target.value = '';
    }
  };

  const handleApplyParsedUpload = () => {
    if (parsedPreview.length === 0) return;
    const nextDepts = [...departments];
    const staffNameSet = new Set(staff.map((s) => s.name.replace(/\s+/g, '').trim()));
    const newStaffItems: WorkSyncStaff[] = [];

    parsedPreview.forEach((row) => {
      const dept = row.department && row.department !== '-' ? row.department : nextDepts[0] || '마산중앙초등학교';
      if (dept && !nextDepts.includes(dept)) nextDepts.push(dept);
      const compactName = row.name.replace(/\s+/g, '').trim();
      if (!staffNameSet.has(compactName)) {
        staffNameSet.add(compactName);
        newStaffItems.push({
          id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: row.name.trim(),
          position: normalizePosition(row.position),
          department: dept,
        });
      }
    });

    const nextStaff =
      newStaffItems.length > 0 ? sortStaffList([...staff, ...newStaffItems], 'position') : staff;

    if (nextDepts.length > departments.length) commitDepartments(nextDepts);
    if (newStaffItems.length > 0) commitStaff(nextStaff);

    const createdEvents: WorkSyncEvent[] = parsedPreview.map((row, idx) => {
      const { start, end } = parseNeisPeriodRange(row.period);
      const matched = nextStaff.find(
        (s) => s.name.replace(/\s+/g, '').trim() === row.name.replace(/\s+/g, '').trim()
      );
      return {
        id: `ws-imp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        name: matched ? matched.name : row.name.trim(),
        position: matched ? matched.position : normalizePosition(row.position),
        start: start.toISOString(),
        end: end.toISOString(),
        type: classifyLeaveType(row.status),
        originalStatus: row.status,
        details: row.reason || '-',
        hasAttachment: Boolean(row.hasAttachment),
        tripType: row.tripType,
        tripPlace: row.tripPlace,
        tripDuration: row.tripDuration,
      };
    });

    // Deduplicate same name + start date + type
    let merged = [...events];
    createdEvents.forEach((ev) => {
      const evStartIso = formatIsoDate(new Date(ev.start));
      merged = merged.filter(
        (old) =>
          !(
            old.name === ev.name &&
            formatIsoDate(new Date(old.start)) === evStartIso &&
            old.type === ev.type
          )
      );
    });
    commitEvents([...createdEvents, ...merged]);

    const missingCount = createdEvents.filter(
      (ev) => requiresEvidenceDoc(ev.type, ev.originalStatus, ev.details) && !ev.hasAttachment
    ).length;

    setParsedPreview([]);
    setUploadStatusMsg('');
    if (missingCount > 0) {
      showToast(
        `${createdEvents.length}건 반영 완료! (신규 직원 ${newStaffItems.length}명 추가 · 증빙서류 미제출 ${missingCount}건 확인 필요)`
      );
    } else {
      showToast(
        `${createdEvents.length}건의 NEIS 복무 데이터가 반영되었습니다.${
          newStaffItems.length > 0 ? ` (신규 근무자 ${newStaffItems.length}명 자동 등록)` : ''
        }`
      );
    }
    setSubView('calendar');
  };

  const handleDownloadBackupCsv = () => {
    const csv = buildWorkSyncBackupCsv(departments, staff, events);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = `${formatIsoDate(new Date())}_${String(new Date().getHours()).padStart(2, '0')}${String(
      new Date().getMinutes()
    ).padStart(2, '0')}`;
    a.href = url;
    a.download = `WorkSync_Backup_${stamp}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('WorkSync 백업 CSV 파일이 다운로드되었습니다.');
  };

  const handleRestoreBackupCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseWorkSyncBackupCsvFile(file);
      if (parsed.departments.length === 0 && parsed.staff.length === 0 && parsed.events.length === 0) {
        showToast('백업 파일에서 유효한 WorkSync 데이터를 찾지 못했습니다.');
        return;
      }
      commitDepartments(
        parsed.departments.length > 0
          ? parsed.departments
          : [schoolName && schoolName !== '학교를 선택하세요' ? schoolName : '마산중앙초등학교']
      );
      commitStaff(parsed.staff);
      commitEvents(parsed.events);
      showToast(
        `백업 복원 완료: 부서 ${parsed.departments.length}개 · 근무자 ${parsed.staff.length}명 · 복무 ${parsed.events.length}건`
      );
    } catch {
      showToast('백업 CSV 복원에 실패했습니다.');
    } finally {
      e.target.value = '';
    }
  };

  // ── 7. Settings (Org & Staff) View State ────────────────────
  const [newDeptName, setNewDeptName] = useState('');
  const [newStaffDept, setNewStaffDept] = useState(() => departments[0] || '마산중앙초등학교');
  const [newStaffPos, setNewStaffPos] = useState('교사');
  const [newStaffName, setNewStaffName] = useState('');
  const [staffSettingsSearch, setStaffSettingsSearch] = useState('');

  useEffect(() => {
    if (departments.length > 0 && !departments.includes(newStaffDept)) {
      setNewStaffDept(departments[0]);
    }
  }, [departments, newStaffDept]);

  const handleAddDepartment = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newDeptName.trim();
    if (!trimmed || departments.includes(trimmed)) return;
    commitDepartments([...departments, trimmed]);
    setNewDeptName('');
    showToast(`부서 '${trimmed}'이(가) 추가되었습니다.`);
  };

  const handleDeleteDepartment = (dept: string) => {
    const nextDepts = departments.filter((d) => d !== dept);
    const affectedNames = new Set(staff.filter((s) => s.department === dept).map((s) => s.name));
    commitDepartments(nextDepts.length > 0 ? nextDepts : [schoolName || '마산중앙초등학교']);
    if (affectedNames.size > 0) {
      commitStaff(staff.filter((s) => s.department !== dept));
      commitEvents(events.filter((ev) => !affectedNames.has(ev.name)));
    }
    showToast(`부서 '${dept}'이(가) 삭제되었습니다.`);
  };

  const handleAddStaffMember = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newStaffName.trim();
    if (!cleanName) return;
    const item: WorkSyncStaff = {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      department: newStaffDept || departments[0] || '마산중앙초등학교',
      position: normalizePosition(newStaffPos.trim() || '교사'),
      name: cleanName,
    };
    commitStaff(sortStaffList([...staff, item], 'position'));
    setNewStaffName('');
    showToast(`${cleanName} (${item.position})님이 명단에 추가되었습니다.`);
  };

  const handleDeleteStaffMember = (member: WorkSyncStaff) => {
    commitStaff(staff.filter((s) => s.id !== member.id));
    commitEvents(events.filter((ev) => ev.name !== member.name));
    showToast(`${member.name}님과 관련 복무 기록이 삭제되었습니다.`);
  };

  return (
    <div className="space-y-3.5 text-xs">
      {/* Top KPI Strip + Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">전체 인원</div>
          <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {todayKpi.totalStaff}명
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-emerald-50/50 dark:bg-emerald-950/25 px-3 py-2">
          <div className="text-[11px] text-emerald-700 dark:text-emerald-400">오늘 출근</div>
          <div className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5">
            {todayKpi.present}명
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-blue-50/50 dark:bg-blue-950/25 px-3 py-2">
          <div className="text-[11px] text-blue-700 dark:text-blue-400">휴가 · 부재</div>
          <div className="text-base font-bold font-mono tabular-nums text-blue-700 dark:text-blue-300 mt-0.5">
            {todayKpi.leaveAbsent}건
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-teal-50/50 dark:bg-teal-950/25 px-3 py-2">
          <div className="text-[11px] text-teal-700 dark:text-teal-400">출장 · 공가</div>
          <div className="text-base font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300 mt-0.5">
            {todayKpi.tripAndOfficial}건
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSubView('management')}
          className={`col-span-2 sm:col-span-1 text-left rounded-xl border px-3 py-2 transition-colors ${
            todayKpi.missingDocs > 0
              ? 'border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100/70'
              : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" />
            증빙 미제출
          </div>
          <div className="text-base font-bold font-mono tabular-nums text-rose-700 dark:text-rose-300 mt-0.5">
            {todayKpi.missingDocs}건
          </div>
        </button>
      </div>

      {/* Sub-Navigation Bar (7 WorkSync Pro views + Quick Buttons) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center flex-wrap gap-1">
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'bg-slate-100/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            복무 신청
          </button>
          <button
            type="button"
            onClick={() => setSubView('upload')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 font-semibold text-[11px] whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            NEIS 업로드
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            title="현재 화면 인쇄"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Toast Feedback */}
      {toast && (
        <div className="px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200 font-medium flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {toast}
          </span>
          <button type="button" onClick={() => setToast(null)} className="text-blue-500 hover:text-blue-700">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ═══════════════════ 1. 근무 달력 ═══════════════════ */}
      {subView === 'calendar' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const prev = new Date(calYear, calMonth - 1, 1);
                  setCalYear(prev.getFullYear());
                  setCalMonth(prev.getMonth());
                }}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="이전 달"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-bold text-sm text-slate-900 dark:text-slate-100 tabular-nums">
                {calYear}년 {calMonth + 1}월
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = new Date(calYear, calMonth + 1, 1);
                  setCalYear(next.getFullYear());
                  setCalMonth(next.getMonth());
                }}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="다음 달"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCalYear(now.getFullYear());
                  setCalMonth(now.getMonth());
                }}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                오늘
              </button>
            </div>

            {/* Staff Multi-Select Filter */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setCalStaffDropdownOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-400"
              >
                <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span className="font-semibold">
                  {calSelectedStaff.length === 0
                    ? `전체 근무자 (${staff.length}명)`
                    : `${calSelectedStaff.length}명 선택됨`}
                </span>
              </button>

              {calStaffDropdownOpen && (
                <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-2.5 z-30 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      달력 표시 근무자 선택
                    </span>
                    <button
                      type="button"
                      onClick={() => setCalStaffDropdownOpen(false)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    value={calStaffSearch}
                    onChange={(e) => setCalStaffSearch(e.target.value)}
                    placeholder="이름, 직위 검색…"
                    className="w-full px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                  />
                  <div className="max-h-44 overflow-y-auto widget-scroll divide-y divide-slate-100 dark:divide-slate-800">
                    {sortStaffList(staff, 'position')
                      .filter(
                        (s) =>
                          !calStaffSearch.trim() ||
                          s.name.includes(calStaffSearch.trim()) ||
                          s.position.includes(calStaffSearch.trim())
                      )
                      .map((st) => {
                        const checked = calSelectedStaff.includes(st.name);
                        return (
                          <label
                            key={st.id}
                            className="flex items-center gap-2 py-1.5 px-1 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setCalSelectedStaff((prev) =>
                                  checked ? prev.filter((n) => n !== st.name) : [...prev, st.name]
                                );
                              }}
                              className="accent-blue-600"
                            />
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {st.name}
                            </span>
                            <span className="text-[10px] text-slate-400">{st.position}</span>
                          </label>
                        );
                      })}
                    {staff.length === 0 && (
                      <p className="py-3 text-center text-slate-400">등록된 근무자가 없습니다.</p>
                    )}
                  </div>
                  {calSelectedStaff.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCalSelectedStaff([])}
                      className="w-full py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-200"
                    >
                      전체 선택 초기화
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-slate-500 dark:text-slate-400">
            {WORKSYNC_LEAVE_TYPES.map((t) => (
              <span key={t} className="inline-flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${WORKSYNC_TYPE_DOT[t]}`} />
                {t}
              </span>
            ))}
          </div>

          {/* Monthly Grid */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="grid grid-cols-7 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 text-center">
              {WEEKDAYS_KO.map((w, idx) => (
                <div
                  key={w}
                  className={`py-1.5 text-[11px] font-bold ${
                    idx === 0
                      ? 'text-rose-500'
                      : idx === 6
                      ? 'text-blue-500'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {w}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-200/80 dark:divide-slate-800 bg-white dark:bg-slate-950">
              {calendarDays.map((cell) => {
                const dayEvents = calendarEventsByIso.get(cell.iso) ?? [];
                const isToday = cell.iso === todayIso;
                const dow = cell.date.getDay();
                return (
                  <div
                    key={cell.iso}
                    className={`min-h-[82px] p-1 flex flex-col gap-0.5 transition-colors ${
                      !cell.isCurrentMonth
                        ? 'bg-slate-50/70 dark:bg-slate-900/40 opacity-50'
                        : isToday
                        ? 'bg-blue-50/45 dark:bg-blue-950/30'
                        : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 px-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setOrgDate(cell.iso);
                          setSubView('organization');
                        }}
                        title={`${cell.iso} 기관 복무 현황 보기`}
                        className={`text-[11px] font-mono font-bold px-1 rounded hover:underline ${
                          isToday
                            ? 'bg-blue-600 text-white'
                            : dow === 0
                            ? 'text-rose-500'
                            : dow === 6
                            ? 'text-blue-500'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cell.date.getDate()}
                      </button>
                      {cell.isCurrentMonth && (
                        <button
                          type="button"
                          onClick={() => openCreateModal(cell.iso)}
                          title={`${cell.iso} 복무 등록`}
                          className="opacity-0 hover:opacity-100 focus:opacity-100 text-slate-400 hover:text-blue-600"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <div className="flex flex-col gap-0.5 overflow-y-auto max-h-[86px] widget-scroll">
                      {dayEvents.slice(0, 5).map((ev) => (
                        <button
                          key={`${cell.iso}-${ev.id}`}
                          type="button"
                          onClick={() => setDetailEvent(ev)}
                          title={`${ev.name} (${ev.originalStatus || ev.type}) · ${ev.details}`}
                          className={`w-full text-left px-1 py-0.5 rounded border text-[10px] font-semibold truncate flex items-center gap-1 ${
                            WORKSYNC_TYPE_BADGE[ev.type] || WORKSYNC_TYPE_BADGE['기타']
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${WORKSYNC_TYPE_DOT[ev.type]}`} />
                          <span className="truncate">
                            {ev.name} · {ev.type}
                          </span>
                        </button>
                      ))}
                      {dayEvents.length > 5 && (
                        <button
                          type="button"
                          onClick={() => {
                            setOrgDate(cell.iso);
                            setSubView('organization');
                          }}
                          className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 text-left px-1 hover:underline"
                        >
                          +{dayEvents.length - 5}건 더보기
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════ 2. 전체 목록 ═══════════════════ */}
      {subView === 'list' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                value={listSearchName}
                onChange={(e) => setListSearchName(e.target.value)}
                placeholder="성명·사유 검색"
                className="w-full pl-7 pr-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <select
              value={listTypeFilter}
              onChange={(e) => setListTypeFilter(e.target.value)}
              className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="전체">종류: 전체 보기</option>
              {WORKSYNC_LEAVE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={listStartDate}
              onChange={(e) => setListStartDate(e.target.value)}
              title="시작일 필터"
              className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
            />
            <input
              type="date"
              value={listEndDate}
              onChange={(e) => setListEndDate(e.target.value)}
              title="종료일 필터"
              className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
            />
            <button
              type="button"
              onClick={() => {
                setListSearchName('');
                setListTypeFilter('전체');
                setListStartDate('');
                setListEndDate('');
              }}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 font-semibold"
            >
              <RotateCcw className="w-3 h-3" />
              필터 초기화
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="font-bold text-slate-800 dark:text-slate-100">
              복무 기록 내역 ({filteredListEvents.length}건)
            </span>
            <span className="text-blue-700 dark:text-blue-300 font-semibold font-mono tabular-nums">
              조회 합계: {formatWorkDuration(filteredListTotalMins)}
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/90 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-2.5 py-2 text-left font-semibold">성명</th>
                  <th className="px-2.5 py-2 text-left font-semibold">종류 · 세부상황</th>
                  <th className="px-2.5 py-2 text-left font-semibold">기간</th>
                  <th className="px-2.5 py-2 text-left font-semibold">일수/시간</th>
                  <th className="px-2.5 py-2 text-left font-semibold">사유·용무</th>
                  <th className="px-2.5 py-2 text-center font-semibold">증빙</th>
                  <th className="px-2.5 py-2 text-right font-semibold">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 bg-white dark:bg-slate-950">
                {filteredListEvents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      조회된 복무 기록이 없습니다. [복무 신청] 또는 [NEIS 업로드]로 등록해 주세요.
                    </td>
                  </tr>
                ) : (
                  filteredListEvents.map((ev) => {
                    const s = new Date(ev.start);
                    const e = new Date(ev.end);
                    const sameDay = formatIsoDate(s) === formatIsoDate(e);
                    const periodStr = sameDay
                      ? `${formatIsoDate(s)} ${formatHHMM(s)}~${formatHHMM(e)}`
                      : `${formatIsoDate(s)} ~ ${formatIsoDate(e)}`;
                    const needsDoc = requiresEvidenceDoc(ev.type, ev.originalStatus, ev.details);
                    return (
                      <tr key={ev.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50">
                        <td className="px-2.5 py-2 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {ev.name}
                          {ev.position && (
                            <span className="ml-1 text-[10px] font-normal text-slate-400">
                              {ev.position}
                            </span>
                          )}
                        </td>
                        <td className="px-2.5 py-2 whitespace-nowrap">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                              WORKSYNC_TYPE_BADGE[ev.type] || WORKSYNC_TYPE_BADGE['기타']
                            }`}
                          >
                            {ev.originalStatus || ev.type}
                          </span>
                        </td>
                        <td className="px-2.5 py-2 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {periodStr}
                        </td>
                        <td className="px-2.5 py-2 font-mono tabular-nums text-[11px] text-blue-700 dark:text-blue-300 whitespace-nowrap">
                          {formatWorkDuration(calcWorkMinutes(s, e))}
                        </td>
                        <td className="px-2.5 py-2 text-slate-700 dark:text-slate-300 max-w-[220px] truncate">
                          {ev.tripPlace ? `[${ev.tripPlace}] ` : ''}
                          {ev.details || '-'}
                        </td>
                        <td className="px-2.5 py-2 text-center whitespace-nowrap">
                          {needsDoc ? (
                            <button
                              type="button"
                              onClick={() => handleToggleAttachment(ev.id)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                ev.hasAttachment
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300'
                                  : 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-300'
                              }`}
                            >
                              {ev.hasAttachment ? '제출' : '미제출'}
                            </button>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-700">-</span>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {onSyncEventToSubstitute && (
                              <button
                                type="button"
                                onClick={() => {
                                  onSyncEventToSubstitute(ev);
                                  showToast(`${ev.name}님 복무를 보결 배정 목록에 연동했습니다.`);
                                }}
                                title="보결 배정 목록에 추가"
                                className="px-1.5 py-0.5 rounded border border-teal-200 dark:border-teal-800 text-[10px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50"
                              >
                                보결연동
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(ev)}
                              title="수정"
                              className="p-1 text-slate-400 hover:text-blue-600"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEvent(ev.id)}
                              title="삭제"
                              className="p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════ 3. 기관 복무 현황 ═══════════════════ */}
      {subView === 'organization' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-slate-600 dark:text-slate-300">조회 일자</span>
                <input
                  type="date"
                  value={orgDate}
                  onChange={(e) => setOrgDate(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                />
              </label>
              <button
                type="button"
                onClick={() => setOrgDate(todayIso)}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-[11px] hover:bg-slate-100"
              >
                오늘
              </button>
              <select
                value={orgDeptFilter}
                onChange={(e) => setOrgDeptFilter(e.target.value)}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="전체">부서: 전체</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]">
              <span>전체 <strong>{orgCounts.total}</strong>명</span>
              <span className="text-emerald-700 dark:text-emerald-400">
                출근 <strong>{orgCounts.present}</strong>명
              </span>
              <span className="text-rose-600 dark:text-rose-400">
                부재/출장 <strong>{orgCounts.absent}</strong>명
              </span>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/90 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">소속 · 직위</th>
                  <th className="px-3 py-2 text-left font-semibold">성명</th>
                  <th className="px-3 py-2 text-left font-semibold">근무 상태</th>
                  <th className="px-3 py-2 text-left font-semibold">세부 내용 · 시간</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 bg-white dark:bg-slate-950">
                {orgRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      등록된 근무자가 없습니다. [복무 파일 관리]에서 NEIS 파일을 올리거나 [인사·조직 설정]에서 인원을 등록해 주세요.
                    </td>
                  </tr>
                ) : (
                  orgRows.map(({ staff: st, activeEvents }) => (
                    <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50">
                      <td className="px-3 py-2 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {st.department} · <strong className="text-slate-700 dark:text-slate-200">{st.position}</strong>
                      </td>
                      <td className="px-3 py-2 font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {st.name}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {activeEvents.length === 0 ? (
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${WORKSYNC_TYPE_BADGE['정상근무']}`}
                          >
                            정상근무
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {activeEvents.map((ev) => (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => setDetailEvent(ev)}
                                className={`px-2 py-0.5 rounded border text-[11px] font-bold ${
                                  WORKSYNC_TYPE_BADGE[ev.type] || WORKSYNC_TYPE_BADGE['기타']
                                }`}
                              >
                                {ev.originalStatus || ev.type}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                        {activeEvents.length === 0
                          ? '-'
                          : activeEvents
                              .map((ev) => {
                                const s = new Date(ev.start);
                                const e = new Date(ev.end);
                                return `${formatHHMM(s)}~${formatHHMM(e)} ${
                                  ev.tripPlace ? `[${ev.tripPlace}] ` : ''
                                }${ev.details || ''}`;
                              })
                              .join(' / ')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════ 4. 연간 복무 관리 ═══════════════════ */}
      {subView === 'management' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-bold text-slate-900 dark:text-slate-100">
                {mgmtYear}년 연간 복무 관리 · 증빙서류 점검
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                1월 1일 기준 연도별 누적 사용 현황입니다. 성명을 클릭하면 상세 내역을 확인할 수 있습니다.
              </p>
            </div>
            <select
              value={mgmtYear}
              onChange={(e) => setMgmtYear(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-xs"
            >
              {Array.from({ length: 6 }, (_, i) => now.getFullYear() - 3 + i).map((yr) => (
                <option key={yr} value={yr}>
                  {yr}년
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* 증빙서류 누락 목록 */}
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-white dark:bg-slate-950 overflow-hidden">
              <div className="px-3 py-2 bg-rose-50/70 dark:bg-rose-950/40 border-b border-rose-200/80 dark:border-rose-900/70 flex items-center justify-between">
                <span className="font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  증빙서류 누락 목록 (공가·가족돌봄·경조사)
                </span>
                <span className="font-mono font-bold text-rose-700 dark:text-rose-300">
                  {annualSummary.missingDocs.length}건
                </span>
              </div>
              <div className="max-h-52 overflow-y-auto widget-scroll divide-y divide-slate-100 dark:divide-slate-800">
                {annualSummary.missingDocs.length === 0 ? (
                  <p className="py-6 text-center text-slate-400">미제출 증빙서류가 없습니다.</p>
                ) : (
                  annualSummary.missingDocs.map((ev) => (
                    <div
                      key={ev.id}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                          {ev.name}{' '}
                          <span className="font-semibold text-rose-600 dark:text-rose-400">
                            ({ev.originalStatus || ev.type})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                          {formatIsoDate(new Date(ev.start))} · {ev.details}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          handleToggleAttachment(ev.id);
                          showToast(`${ev.name}님 증빙서류 제출 확인 처리되었습니다.`);
                        }}
                        className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold whitespace-nowrap shrink-0"
                      >
                        제출 확인
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* 육아시간 및 모성보호시간 */}
            <div className="rounded-xl border border-pink-200 dark:border-pink-900/70 bg-white dark:bg-slate-950 overflow-hidden">
              <div className="px-3 py-2 bg-pink-50/70 dark:bg-pink-950/35 border-b border-pink-200/80 dark:border-pink-900/70 flex items-center justify-between">
                <span className="font-bold text-pink-800 dark:text-pink-300">
                  육아시간 및 모성보호시간 누적
                </span>
                <span className="font-mono font-bold text-pink-700 dark:text-pink-300">
                  {annualSummary.childcareStats.length}명
                </span>
              </div>
              <div className="max-h-52 overflow-y-auto widget-scroll divide-y divide-slate-100 dark:divide-slate-800">
                {annualSummary.childcareStats.length === 0 ? (
                  <p className="py-6 text-center text-slate-400">해당 내역이 없습니다.</p>
                ) : (
                  annualSummary.childcareStats.map((row) => (
                    <button
                      key={row.name}
                      type="button"
                      onClick={() =>
                        setAnnualDetailModal({
                          title: `${row.name} - 육아·모성보호시간 (${mgmtYear}년)`,
                          items: row.items,
                        })
                      }
                      className="w-full px-3 py-2 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-900 text-left"
                    >
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        {row.name}{' '}
                        <span className="text-[10px] font-normal text-slate-400">{row.position}</span>
                      </span>
                      <span className="font-mono font-semibold text-pink-700 dark:text-pink-300">
                        {formatWorkDuration(row.mins)} ({row.items.length}건)
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* 연간 직원별 전체 복무 누계표 */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-800 dark:text-slate-100">
              {mgmtYear}년 근무자별 복무 사용 누계 ({annualSummary.allStats.length}명)
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                <thead className="bg-slate-50/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-2.5 py-2 text-left font-semibold">성명</th>
                    <th className="px-2.5 py-2 text-left font-semibold">연가</th>
                    <th className="px-2.5 py-2 text-left font-semibold">병가</th>
                    <th className="px-2.5 py-2 text-left font-semibold">출장</th>
                    <th className="px-2.5 py-2 text-left font-semibold">공가·특휴·41조</th>
                    <th className="px-2.5 py-2 text-right font-semibold">총 사용 누계</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 bg-white dark:bg-slate-950">
                  {annualSummary.allStats.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        {mgmtYear}년 등록된 복무 데이터가 없습니다.
                      </td>
                    </tr>
                  ) : (
                    annualSummary.allStats.map((st) => {
                      const otherMins =
                        (st.byType['공가'] || 0) +
                        (st.byType['특별휴가'] || 0) +
                        (st.byType['41조'] || 0) +
                        (st.byType['조퇴'] || 0) +
                        (st.byType['외출'] || 0);
                      return (
                        <tr key={st.name} className="hover:bg-slate-50 dark:hover:bg-slate-900/50">
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setAnnualDetailModal({
                                  title: `${st.name} (${st.position}) - ${mgmtYear}년 전체 복무 내역`,
                                  items: st.items,
                                })
                              }
                              className="font-bold text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              {st.name}
                            </button>
                            <span className="ml-1 text-[10px] text-slate-400">{st.position}</span>
                          </td>
                          <td className="px-2.5 py-2 font-mono tabular-nums text-[11px] whitespace-nowrap">
                            {st.byType['연가'] ? formatWorkDuration(st.byType['연가']) : '-'}
                          </td>
                          <td className="px-2.5 py-2 font-mono tabular-nums text-[11px] text-red-600 dark:text-red-400 whitespace-nowrap">
                            {st.byType['병가'] ? formatWorkDuration(st.byType['병가']) : '-'}
                          </td>
                          <td className="px-2.5 py-2 font-mono tabular-nums text-[11px] text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {st.byType['출장'] ? formatWorkDuration(st.byType['출장']) : '-'}
                          </td>
                          <td className="px-2.5 py-2 font-mono tabular-nums text-[11px] whitespace-nowrap">
                            {otherMins ? formatWorkDuration(otherMins) : '-'}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatWorkDuration(st.totalMins)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════ 5. 방학중 복무 현황 ═══════════════════ */}
      {subView === 'vacation' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  commitVacConfig({
                    ...vacConfig,
                    activeStart: vacConfig.summerStart,
                    activeEnd: vacConfig.summerEnd,
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-semibold text-[11px]"
              >
                여름방학 ({vacConfig.summerStart.slice(5)}~{vacConfig.summerEnd.slice(5)})
              </button>
              <button
                type="button"
                onClick={() =>
                  commitVacConfig({
                    ...vacConfig,
                    activeStart: vacConfig.winterStart,
                    activeEnd: vacConfig.winterEnd,
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px]"
              >
                겨울방학 ({vacConfig.winterStart.slice(5)}~{vacConfig.winterEnd.slice(5)})
              </button>
              <button
                type="button"
                onClick={() => setVacEditOpen((v) => !v)}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-[11px]"
              >
                기간 설정
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={vacConfig.defaultStatus}
                onChange={(e) =>
                  commitVacConfig({
                    ...vacConfig,
                    defaultStatus: e.target.value as '근무' | '41조' | '없음',
                  })
                }
                title="복무 미등록 평일 기본 표시"
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
              >
                <option value="근무">평일 기본: 근무</option>
                <option value="41조">평일 기본: 41조</option>
                <option value="없음">평일 기본: 공백</option>
              </select>
              <select
                value={vacDept}
                onChange={(e) => setVacDept(e.target.value)}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
              >
                <option value="전체">전체 부서</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                value={vacSearch}
                onChange={(e) => setVacSearch(e.target.value)}
                placeholder="이름·직위 필터"
                className="w-28 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
              />
            </div>
          </div>

          {vacEditOpen && (
            <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/30 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-amber-700 dark:text-amber-300 w-14 shrink-0">
                  여름방학
                </span>
                <input
                  type="date"
                  value={vacConfig.summerStart}
                  onChange={(e) => commitVacConfig({ ...vacConfig, summerStart: e.target.value })}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
                />
                <span>~</span>
                <input
                  type="date"
                  value={vacConfig.summerEnd}
                  onChange={(e) => commitVacConfig({ ...vacConfig, summerEnd: e.target.value })}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-blue-700 dark:text-blue-300 w-14 shrink-0">
                  겨울방학
                </span>
                <input
                  type="date"
                  value={vacConfig.winterStart}
                  onChange={(e) => commitVacConfig({ ...vacConfig, winterStart: e.target.value })}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
                />
                <span>~</span>
                <input
                  type="date"
                  value={vacConfig.winterEnd}
                  onChange={(e) => commitVacConfig({ ...vacConfig, winterEnd: e.target.value })}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
                />
              </div>
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="min-w-full border-collapse text-[11px]">
              <thead className="bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-left border-b border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
                    성명 (직위)
                  </th>
                  {vacationDates.map((d) => {
                    const dow = d.getDay();
                    const isWeekend = dow === 0 || dow === 6;
                    return (
                      <th
                        key={formatIsoDate(d)}
                        className={`px-1 py-1.5 border-b border-r border-slate-200/70 dark:border-slate-800 text-center font-mono min-w-[36px] ${
                          isWeekend ? 'bg-slate-100/80 dark:bg-slate-800/70' : ''
                        } ${dow === 0 ? 'text-rose-500' : dow === 6 ? 'text-blue-500' : ''}`}
                      >
                        <div>{d.getMonth() + 1}/{d.getDate()}</div>
                        <div className="text-[9px] font-sans">{WEEKDAYS_KO[dow]}</div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-950">
                {vacationStaff.length === 0 ? (
                  <tr>
                    <td colSpan={vacationDates.length + 1} className="py-6 text-center text-slate-400">
                      표시할 근무자가 없습니다.
                    </td>
                  </tr>
                ) : (
                  vacationStaff.map((st) => {
                    const isAdminStaff =
                      st.position.includes('행정') ||
                      st.position.includes('주무관') ||
                      st.position.includes('실무원') ||
                      st.position.includes('공무직') ||
                      st.position.includes('조리');
                    return (
                      <tr key={st.id}>
                        <td className="sticky left-0 z-10 bg-white dark:bg-slate-950 px-2.5 py-1.5 border-r border-slate-200 dark:border-slate-800 font-semibold whitespace-nowrap">
                          {st.name}{' '}
                          <span className="text-[10px] font-normal text-slate-400">{st.position}</span>
                        </td>
                        {vacationDates.map((d) => {
                          const iso = formatIsoDate(d);
                          const isWeekend = d.getDay() === 0 || d.getDay() === 6;
                          const hit = events.find((ev) => {
                            if (ev.name !== st.name) return false;
                            const s = formatIsoDate(new Date(ev.start));
                            const e = formatIsoDate(new Date(ev.end));
                            return s <= iso && iso <= e;
                          });
                          if (hit) {
                            return (
                              <td
                                key={iso}
                                onClick={() => setDetailEvent(hit)}
                                title={`${st.name} ${iso}: ${hit.originalStatus || hit.type} (${hit.details})`}
                                className={`px-0.5 py-1 text-center border-r border-slate-100 dark:border-slate-800/70 cursor-pointer font-bold ${
                                  WORKSYNC_TYPE_BADGE[hit.type] || ''
                                }`}
                              >
                                {abbreviateVacationStatus(hit.originalStatus || hit.type)}
                              </td>
                            );
                          }
                          const fallbackText = isWeekend
                            ? ''
                            : isAdminStaff
                            ? '근무'
                            : vacConfig.defaultStatus === '없음'
                            ? ''
                            : vacConfig.defaultStatus;
                          return (
                            <td
                              key={iso}
                              className={`px-0.5 py-1 text-center border-r border-slate-100 dark:border-slate-800/70 text-[10px] ${
                                isWeekend
                                  ? 'bg-slate-100/60 dark:bg-slate-900/60'
                                  : fallbackText === '41조'
                                  ? 'text-teal-600 dark:text-teal-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              {fallbackText}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════ 6. 복무 파일 관리 (NEIS + 백업/복원) ═══════════════════ */}
      {subView === 'upload' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              {(
                [
                  { id: 'period', label: '기간별 현황 (근무상황목록)' },
                  { id: 'trip', label: '출장 현황 (출장목록)' },
                  { id: 'backup', label: 'WorkSync 백업/복원' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setUploadTab(t.id);
                    setParsedPreview([]);
                    setUploadStatusMsg('');
                  }}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-colors ${
                    uploadTab === t.id
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                commitEvents([]);
                showToast('모든 복무 기록이 초기화되었습니다. (조직 및 명단은 유지)');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-semibold"
            >
              <Trash2 className="w-3 h-3" />
              복무 기록만 초기화
            </button>
          </div>

          {uploadTab !== 'backup' ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 space-y-3">
              <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {uploadTab === 'period' ? (
                  <>
                    <strong className="text-slate-900 dark:text-slate-100">
                      나이스 [복무 &gt; 근무상황관리]
                    </strong>{' '}
                    에서 결재상태 <strong>완결</strong> 조회 후 내려받은{' '}
                    <code className="px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800">
                      근무상황목록.csv / .xls / .xlsx
                    </code>{' '}
                    파일을 업로드하세요.
                  </>
                ) : (
                  <>
                    <strong className="text-slate-900 dark:text-slate-100">
                      나이스 [복무 &gt; 출장상황조회]
                    </strong>{' '}
                    에서 결재상태 <strong>완결</strong>(미삭제·부서 일치) 항목을 내려받은{' '}
                    <code className="px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800">
                      출장목록.csv / .xls / .xlsx
                    </code>{' '}
                    파일을 업로드하세요.
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept=".csv,.xls,.xlsx"
                  onChange={(e) => void handleUploadFileChange(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadBusy}
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadBusy ? '분석 중…' : 'NEIS 복무 파일 선택 (.csv / .xlsx / .xls)'}
                </button>
                {uploadStatusMsg && (
                  <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                    {uploadStatusMsg}
                  </span>
                )}
              </div>

              {parsedPreview.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      미리보기 ({parsedPreview.length}건)
                    </span>
                    <button
                      type="button"
                      onClick={handleApplyParsedUpload}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
                    >
                      <Check className="w-3.5 h-3.5" />
                      최종 반영하기
                    </button>
                  </div>
                  <div className="max-h-56 overflow-y-auto widget-scroll border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
                    <table className="min-w-full divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
                      <thead className="bg-slate-50 dark:bg-slate-800/80">
                        <tr>
                          <th className="px-2 py-1.5 text-left">성명</th>
                          <th className="px-2 py-1.5 text-left">직위·부서</th>
                          <th className="px-2 py-1.5 text-left">종별</th>
                          <th className="px-2 py-1.5 text-left">기간</th>
                          <th className="px-2 py-1.5 text-left">사유</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {parsedPreview.slice(0, 40).map((item, idx) => (
                          <tr key={idx}>
                            <td className="px-2 py-1.5 font-semibold whitespace-nowrap">{item.name}</td>
                            <td className="px-2 py-1.5 text-slate-500 whitespace-nowrap">
                              {item.position} ({item.department})
                            </td>
                            <td className="px-2 py-1.5 whitespace-nowrap font-semibold text-blue-600 dark:text-blue-400">
                              {item.status}
                            </td>
                            <td className="px-2 py-1.5 font-mono whitespace-nowrap">{item.period}</td>
                            <td className="px-2 py-1.5 truncate max-w-[200px]">
                              {item.tripPlace ? `[${item.tripPlace}] ` : ''}
                              {item.reason}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  데이터 백업 (WorkSync 호환 CSV)
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  현재 부서({departments.length}개), 근무자({staff.length}명), 복무({events.length}건) 데이터를{' '}
                  <strong>neis_att2(WorkSync Pro)</strong>와 100% 호환되는 CSV 파일로 저장합니다.
                </p>
                <button
                  type="button"
                  onClick={handleDownloadBackupCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  백업 CSV 다운로드
                </button>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  데이터 복원 (WorkSync_Backup_*.csv)
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  기존 <strong>neis_att2</strong> 웹에서 백업한 CSV 파일을 불러와 조직·인원·복무 기록을 그대로 복원합니다.
                </p>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept=".csv"
                  onChange={(e) => void handleRestoreBackupCsv(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs"
                >
                  <Upload className="w-3.5 h-3.5" />
                  백업 CSV 불러오기
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════ 7. 인사 및 조직 설정 ═══════════════════ */}
      {subView === 'settings' && (
        <div className="space-y-4">
          {/* 부서 관리 */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-2.5">
            <div className="font-bold text-slate-900 dark:text-slate-100">
              부서 관리 ({departments.length}개)
            </div>
            <form onSubmit={handleAddDepartment} className="flex gap-1.5">
              <input
                value={newDeptName}
                onChange={(e) => setNewDeptName(e.target.value)}
                placeholder="새 부서 명칭 입력 (예: 교무실, 행정실)"
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs"
              >
                부서 추가
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {departments.map((d) => (
                <span
                  key={d}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200"
                >
                  {d}
                  {departments.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteDepartment(d)}
                      title="부서 삭제"
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>

          {/* 근무자 등록 및 정렬 */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-slate-100">
                교직원 명단 ({staff.length}명)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    commitStaff(sortStaffList(staff, 'position'));
                    showToast('직위순 정렬이 완료되었습니다.');
                  }}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  직위순 정렬
                </button>
                <button
                  type="button"
                  onClick={() => {
                    commitStaff(sortStaffList(staff, 'name'));
                    showToast('이름순 정렬이 완료되었습니다.');
                  }}
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  이름순 정렬
                </button>
              </div>
            </div>

            <form onSubmit={handleAddStaffMember} className="grid grid-cols-1 sm:grid-cols-4 gap-1.5">
              <select
                value={newStaffDept}
                onChange={(e) => setNewStaffDept(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                value={newStaffPos}
                onChange={(e) => setNewStaffPos(e.target.value)}
                placeholder="직위 (교장, 교사, 주무관 등)"
                className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <input
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="성명 입력"
                className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs"
              >
                <UserPlus className="w-3.5 h-3.5" />
                인원 추가
              </button>
            </form>

            <input
              value={staffSettingsSearch}
              onChange={(e) => setStaffSettingsSearch(e.target.value)}
              placeholder="등록된 교직원 이름·직위 검색…"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
            />

            <div className="max-h-60 overflow-y-auto widget-scroll divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-lg">
              {staff
                .filter(
                  (s) =>
                    !staffSettingsSearch.trim() ||
                    s.name.includes(staffSettingsSearch.trim()) ||
                    s.position.includes(staffSettingsSearch.trim()) ||
                    s.department.includes(staffSettingsSearch.trim())
                )
                .map((member) => (
                  <div
                    key={member.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-900/60"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {member.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        {member.position}
                      </span>
                      <span className="text-[11px] text-slate-400 truncate">{member.department}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteStaffMember(member)}
                      title="삭제 (관련 복무 포함)"
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              {staff.length === 0 && (
                <p className="py-6 text-center text-slate-400">
                  아직 등록된 교직원이 없습니다. 위에서 추가하거나 NEIS 복무 파일을 업로드하면 자동 등록됩니다.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════ 수동 복무 등록/수정 모달 ═══════════════════ */}
      {eventModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEventModalOpen(false)}
        >
          <form
            onSubmit={handleSaveEventForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {editingEventId ? '수동 복무 수정' : '수동 복무 등록'}
              </h3>
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">성명</span>
                <input
                  list="worksync-staff-datalist"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="성명 입력 또는 선택"
                  required
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <datalist id="worksync-staff-datalist">
                  {staff.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.position} ({s.department})
                    </option>
                  ))}
                </datalist>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">복무 종류</span>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as WorkSyncLeaveType)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  {WORKSYNC_LEAVE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">시작 날짜</span>
                <input
                  type="date"
                  value={formStartDate}
                  onChange={(e) => {
                    setFormStartDate(e.target.value);
                    if (!formEndDate || formEndDate < e.target.value) {
                      setFormEndDate(e.target.value);
                    }
                  }}
                  required
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">종료 날짜</span>
                <input
                  type="date"
                  min={formStartDate}
                  value={formEndDate}
                  onChange={(e) => setFormEndDate(e.target.value)}
                  required
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">시작 시간</span>
                <input
                  type="time"
                  value={formStartTime}
                  onChange={(e) => setFormStartTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">종료 시간</span>
                <input
                  type="time"
                  value={formEndTime}
                  onChange={(e) => setFormEndTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
                />
              </label>
            </div>

            {formType === '출장' ? (
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">출장 종류</span>
                  <select
                    value={formTripType}
                    onChange={(e) => setFormTripType(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  >
                    <option value="관내출장">관내출장</option>
                    <option value="관외출장">관외출장</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">출장지</span>
                  <input
                    value={formTripPlace}
                    onChange={(e) => setFormTripPlace(e.target.value)}
                    placeholder="예: 교육지원청 대회의실"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </label>
              </div>
            ) : (
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  세부 근무상황 (선택)
                </span>
                <input
                  value={formOrigStatus}
                  onChange={(e) => setFormOrigStatus(e.target.value)}
                  placeholder="예: 반일연가, 가족돌봄휴가, 경조사휴가, 육아시간"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                구체적 사유 및 용무
              </span>
              <input
                value={formDetails}
                onChange={(e) => setFormDetails(e.target.value)}
                placeholder="사유 또는 용무를 입력하세요"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </label>

            <label className="flex items-center gap-2 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={formHasAttachment}
                onChange={(e) => setFormHasAttachment(e.target.checked)}
                className="accent-blue-600"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300">
                이 복무는 증빙서류 제출이 완료되었습니다.
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold"
              >
                취소
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                {editingEventId ? '수정하기' : '저장하기'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ═══════════════════ 복무 상세 모달 ═══════════════════ */}
      {detailEvent && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDetailEvent(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {detailEvent.name}
                </span>
                <span
                  className={`px-2 py-0.5 rounded border text-[11px] font-bold ${
                    WORKSYNC_TYPE_BADGE[detailEvent.type] || WORKSYNC_TYPE_BADGE['기타']
                  }`}
                >
                  {detailEvent.originalStatus || detailEvent.type}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDetailEvent(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
              <div>
                <strong className="text-slate-800 dark:text-slate-100">일시:</strong>{' '}
                <span className="font-mono">
                  {formatIsoDate(new Date(detailEvent.start))} {formatHHMM(new Date(detailEvent.start))} ~{' '}
                  {formatIsoDate(new Date(detailEvent.end))} {formatHHMM(new Date(detailEvent.end))}
                </span>
              </div>
              <div>
                <strong className="text-slate-800 dark:text-slate-100">일수/기간:</strong>{' '}
                <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">
                  {formatWorkDuration(
                    calcWorkMinutes(new Date(detailEvent.start), new Date(detailEvent.end))
                  )}
                </span>
              </div>
              {detailEvent.tripPlace && (
                <div>
                  <strong className="text-slate-800 dark:text-slate-100">출장지:</strong>{' '}
                  {detailEvent.tripPlace}
                </div>
              )}
              <div>
                <strong className="text-slate-800 dark:text-slate-100">사유/용무:</strong>{' '}
                {detailEvent.details || '-'}
              </div>
              {requiresEvidenceDoc(detailEvent.type, detailEvent.originalStatus, detailEvent.details) && (
                <div className="flex items-center justify-between pt-1">
                  <strong className="text-slate-800 dark:text-slate-100">증빙서류:</strong>
                  <button
                    type="button"
                    onClick={() => handleToggleAttachment(detailEvent.id)}
                    className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                      detailEvent.hasAttachment
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    {detailEvent.hasAttachment ? '제출 확인됨' : '미제출 상태 (클릭해 확인)'}
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-1.5 pt-1">
              {onSyncEventToSubstitute && (
                <button
                  type="button"
                  onClick={() => {
                    onSyncEventToSubstitute(detailEvent);
                    showToast(`${detailEvent.name}님 복무를 보결 배정 목록에 연동했습니다.`);
                    setDetailEvent(null);
                  }}
                  className="mr-auto px-2.5 py-1.5 rounded-lg border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 font-semibold"
                >
                  보결 배정에 등록
                </button>
              )}
              <button
                type="button"
                onClick={() => openEditModal(detailEvent)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
              >
                수정
              </button>
              <button
                type="button"
                onClick={() => handleDeleteEvent(detailEvent.id)}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                삭제
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════ 연간 상세 내역 모달 ═══════════════════ */}
      {annualDetailModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setAnnualDetailModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[80vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {annualDetailModal.title}
              </h3>
              <button
                type="button"
                onClick={() => setAnnualDetailModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto widget-scroll space-y-2">
              {annualDetailModal.items.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                      {formatIsoDate(new Date(item.start))} {formatHHMM(new Date(item.start))} ~{' '}
                      {formatIsoDate(new Date(item.end))} {formatHHMM(new Date(item.end))}
                    </span>
                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                      [{formatWorkDuration(item.clampedMins)}]
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                        WORKSYNC_TYPE_BADGE[item.type] || WORKSYNC_TYPE_BADGE['기타']
                      }`}
                    >
                      {item.originalStatus || item.type}
                    </span>
                    <span className="text-slate-600 dark:text-slate-300 truncate">
                      사유: {item.details || '-'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
