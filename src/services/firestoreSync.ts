import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_DASHBOARD_VISIBILITY, INITIAL_WEEKLY_TIMETABLE } from '../data/initialData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdminTask,
  CalendarEvent,
  DashboardVisibility,
  NeisConfig,
  SchoolBoardCategory,
  SchoolBoardPost,
  SchoolMemberAssignment,
  Student,
  StudentNote,
  TimetablePeriod,
  WeekdayIndex,
  WeeklyTimetable,
  WidgetSettings,
} from '../types/widget';

function clamp(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function normalizeDate(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  return new Date().toISOString().slice(0, 10);
}

function sanitizeVisibleWidgets(vw?: Partial<DashboardVisibility>): DashboardVisibility {
  return {
    statusBar: Boolean(vw?.statusBar ?? DEFAULT_DASHBOARD_VISIBILITY.statusBar),
    clock: Boolean(vw?.clock ?? DEFAULT_DASHBOARD_VISIBILITY.clock),
    stickyMemo: Boolean(vw?.stickyMemo ?? DEFAULT_DASHBOARD_VISIBILITY.stickyMemo),
    timetable: Boolean(vw?.timetable ?? DEFAULT_DASHBOARD_VISIBILITY.timetable),
    dailySchedule: Boolean(vw?.dailySchedule ?? DEFAULT_DASHBOARD_VISIBILITY.dailySchedule),
    miniTools: Boolean(vw?.miniTools ?? DEFAULT_DASHBOARD_VISIBILITY.miniTools),
    todaySchedule: Boolean(vw?.todaySchedule ?? DEFAULT_DASHBOARD_VISIBILITY.todaySchedule),
    schedule: Boolean(vw?.schedule ?? DEFAULT_DASHBOARD_VISIBILITY.schedule),
    board: Boolean(vw?.board ?? DEFAULT_DASHBOARD_VISIBILITY.board),
    meal: Boolean(vw?.meal ?? DEFAULT_DASHBOARD_VISIBILITY.meal),
    weeklyMeal: Boolean(vw?.weeklyMeal ?? DEFAULT_DASHBOARD_VISIBILITY.weeklyMeal),
    attendanceNotes: Boolean(vw?.attendanceNotes ?? DEFAULT_DASHBOARD_VISIBILITY.attendanceNotes),
    tasks: Boolean(vw?.tasks ?? DEFAULT_DASHBOARD_VISIBILITY.tasks),
    portals: Boolean(vw?.portals ?? DEFAULT_DASHBOARD_VISIBILITY.portals),
    adminKpi: Boolean(vw?.adminKpi ?? DEFAULT_DASHBOARD_VISIBILITY.adminKpi),
    adminTimetable: Boolean(vw?.adminTimetable ?? DEFAULT_DASHBOARD_VISIBILITY.adminTimetable),
    adminSchedule: Boolean(vw?.adminSchedule ?? DEFAULT_DASHBOARD_VISIBILITY.adminSchedule),
    adminStaff: Boolean(vw?.adminStaff ?? DEFAULT_DASHBOARD_VISIBILITY.adminStaff),
    adminDocs: Boolean(vw?.adminDocs ?? DEFAULT_DASHBOARD_VISIBILITY.adminDocs),
    adminOps: Boolean(vw?.adminOps ?? DEFAULT_DASHBOARD_VISIBILITY.adminOps),
  };
}

export interface HydratedCloudWorkspace {
  hasConfig: boolean;
  settingsPatch?: Partial<WidgetSettings>;
  neisConfig?: NeisConfig;
  weeklyTimetable?: WeeklyTimetable;
  specialistWeeklyTimetable?: WeeklyTimetable;
  studentNotes?: StudentNote[];
  students?: Student[];
  events?: CalendarEvent[];
  tasks?: AdminTask[];
}

/**
 * One-time bounded reads (getDoc / getDocs with limit) to hydrate the signed-in teacher's workspace.
 */
export async function loadTeacherWorkspaceFromCloud(uid: string): Promise<HydratedCloudWorkspace> {
  const configPath = `users/${uid}/configs/main`;
  const slotsPath = `users/${uid}/timetableSlots`;
  const notesPath = `users/${uid}/studentNotes`;
  const studentsPath = `users/${uid}/students`;
  const eventsPath = `users/${uid}/calendarEvents`;
  const tasksPath = `users/${uid}/tasks`;

  let configSnap;
  try {
    configSnap = await getDoc(doc(db, 'users', uid, 'configs', 'main'));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, configPath);
  }

  const [slotsSnap, notesSnap, studentsSnap, eventsSnap, tasksSnap] = await Promise.all([
    getDocs(query(collection(db, slotsPath), where('ownerId', '==', uid), limit(60))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, slotsPath)
    ),
    getDocs(query(collection(db, notesPath), where('ownerId', '==', uid), limit(100))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, notesPath)
    ),
    getDocs(query(collection(db, studentsPath), where('ownerId', '==', uid), limit(60))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, studentsPath)
    ),
    getDocs(query(collection(db, eventsPath), where('ownerId', '==', uid), limit(100))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, eventsPath)
    ),
    getDocs(query(collection(db, tasksPath), where('ownerId', '==', uid), limit(100))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, tasksPath)
    ),
  ]);

  const result: HydratedCloudWorkspace = { hasConfig: configSnap.exists() };

  if (configSnap.exists()) {
    const d = configSnap.data();
    result.settingsPatch = {
      role: d.role === 'admin' ? 'admin' : 'homeroom',
      teacherType: d.teacherType === 'specialist' ? 'specialist' : 'homeroom',
      schoolYear: String(d.schoolYear || '2026'),
      semester: d.semester === '1' ? '1' : '2',
      gyeongnamRegion: String(d.gyeongnamRegion || '마산'),
      grade: String(d.grade || '5'),
      classNm: String(d.classNm || '2'),
      specialistSubject: String(d.specialistSubject || '영어'),
      specialistGrades: String(d.specialistGrades || '5~6학년'),
      dockSide: d.dockSide === 'left' ? 'left' : 'right',
      alwaysOnTop: Boolean(d.alwaysOnTop),
      opacity: typeof d.opacity === 'number' ? d.opacity : 0.96,
      vibrancyBlur: Boolean(d.vibrancyBlur),
      themeMode:
        d.themeMode === 'dark' || d.themeMode === 'system' || d.themeMode === 'light'
          ? d.themeMode
          : 'light',
      shortcut: String(d.shortcut || 'Alt + Space'),
      privacyBlurDefault: Boolean(d.privacyBlurDefault),
      privacyBlur: Boolean(d.privacyBlurDefault),
      regionId: String(d.regionId || 'changwon'),
      neisSynced: Boolean(d.neisSynced),
      neisSyncedAt: d.neisSyncedAt ? String(d.neisSyncedAt) : undefined,
      visibleWidgets: sanitizeVisibleWidgets(d.visibleWidgets),
    };
    result.neisConfig = {
      officeCode: String(d.neisOfficeCode || 'S10'),
      schoolCode: String(d.neisSchoolCode || ''),
      schoolName: String(d.neisSchoolName || '학교를 선택하세요'),
      address: d.neisAddress ? String(d.neisAddress) : undefined,
      phone: d.neisPhone ? String(d.neisPhone) : undefined,
    };
  }

  if (!slotsSnap.empty) {
    const homeroomGrid: WeeklyTimetable = {
      0: INITIAL_WEEKLY_TIMETABLE[0].map((p) => ({ ...p })),
      1: INITIAL_WEEKLY_TIMETABLE[1].map((p) => ({ ...p })),
      2: INITIAL_WEEKLY_TIMETABLE[2].map((p) => ({ ...p })),
      3: INITIAL_WEEKLY_TIMETABLE[3].map((p) => ({ ...p })),
      4: INITIAL_WEEKLY_TIMETABLE[4].map((p) => ({ ...p })),
    };
    const specGrid: WeeklyTimetable = {
      0: INITIAL_WEEKLY_TIMETABLE[0].map((p) => ({ ...p, subject: '' })),
      1: INITIAL_WEEKLY_TIMETABLE[1].map((p) => ({ ...p, subject: '' })),
      2: INITIAL_WEEKLY_TIMETABLE[2].map((p) => ({ ...p, subject: '' })),
      3: INITIAL_WEEKLY_TIMETABLE[3].map((p) => ({ ...p, subject: '' })),
      4: INITIAL_WEEKLY_TIMETABLE[4].map((p) => ({ ...p, subject: '' })),
    };
    let hasHomeroomSlots = false;
    let hasSpecialistSlots = false;

    slotsSnap.forEach((docSnap) => {
      const d = docSnap.data();
      const dayIdx = d.dayIdx as WeekdayIndex;
      const period = Number(d.period);
      if (dayIdx < 0 || dayIdx > 4 || period < 1 || period > 6) return;
      const item: TimetablePeriod = {
        period,
        startTime: String(d.startTime || '09:00'),
        endTime: String(d.endTime || '09:40'),
        subject: String(d.subject || ''),
        originalSubject: d.originalSubject ? String(d.originalSubject) : undefined,
        isSpecialist: Boolean(d.isSpecialist),
        specialistName: d.specialistName ? String(d.specialistName) : undefined,
        room: d.room ? String(d.room) : undefined,
        note: d.note ? String(d.note) : undefined,
      };
      if (d.mode === 'specialist') {
        specGrid[dayIdx][period - 1] = item;
        hasSpecialistSlots = true;
      } else {
        homeroomGrid[dayIdx][period - 1] = item;
        hasHomeroomSlots = true;
      }
    });

    if (hasHomeroomSlots) result.weeklyTimetable = homeroomGrid;
    if (hasSpecialistSlots) result.specialistWeeklyTimetable = specGrid;
  }

  if (!notesSnap.empty) {
    result.studentNotes = notesSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        studentName: String(d.studentName || ''),
        studentNumber: Number(d.studentNumber || 0),
        category: d.category,
        content: String(d.content || ''),
        timeLabel: d.timeLabel ? String(d.timeLabel) : undefined,
        resolved: Boolean(d.resolved),
      } as StudentNote;
    });
  }

  if (!studentsSnap.empty) {
    result.students = studentsSnap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          number: Number(d.number || 1),
          name: String(d.name || ''),
          gender: d.gender === '남' || d.gender === '여' ? d.gender : undefined,
          birthDate: d.birthDate ? String(d.birthDate) : undefined,
          studentPhone: d.studentPhone ? String(d.studentPhone) : undefined,
          address: d.address ? String(d.address) : undefined,
          parentName: d.parentName ? String(d.parentName) : undefined,
          parentPhone: d.parentPhone ? String(d.parentPhone) : undefined,
          guardians: Array.isArray(d.guardians)
            ? d.guardians
                .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === 'object'))
                .map((g) => ({
                  name: String(g.name || '').trim(),
                  phone: String(g.phone || '').trim(),
                }))
                .filter((g) => g.name || g.phone)
                .slice(0, 6)
            : undefined,
          schoolSiblings: d.schoolSiblings ? String(d.schoolSiblings) : undefined,
          memo: d.memo ? String(d.memo) : undefined,
          attendance: d.attendance,
          allergies: Array.isArray(d.allergies) ? d.allergies.map(Number) : [],
        } as Student;
      })
      .sort((a, b) => a.number - b.number);
  }

  if (!eventsSnap.empty) {
    result.events = eventsSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        title: String(d.title || ''),
        date: String(d.date || ''),
        time: d.time ? String(d.time) : undefined,
        category: d.category,
        location: d.location ? String(d.location) : undefined,
        targetGrade: d.targetGrade ? String(d.targetGrade) : undefined,
      } as CalendarEvent;
    });
  }

  if (!tasksSnap.empty) {
    result.tasks = tasksSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        title: String(d.title || ''),
        department: String(d.department || ''),
        assignee: String(d.assignee || ''),
        type: d.type,
        dueDate: String(d.dueDate || ''),
        dueTime: d.dueTime ? String(d.dueTime) : undefined,
        completed: Boolean(d.completed),
        status: d.status,
        priority: d.priority,
        progressPct: typeof d.progressPct === 'number' ? d.progressPct : undefined,
      } as AdminTask;
    });
  }

  return result;
}

/**
 * Save TeacherConfig (settings + NEIS config) to /users/{uid}/configs/main
 */
export async function saveTeacherConfigToCloud(
  uid: string,
  settings: WidgetSettings,
  neisConfig: NeisConfig
): Promise<void> {
  const path = `users/${uid}/configs/main`;
  const ref = doc(db, 'users', uid, 'configs', 'main');
  const clampedOpacity = Math.min(1, Math.max(0.45, Number(settings.opacity) || 0.96));

  const mutableFields: Record<string, unknown> = {
    role: settings.role === 'admin' ? 'admin' : 'homeroom',
    teacherType: settings.teacherType === 'specialist' ? 'specialist' : 'homeroom',
    schoolYear: clamp(settings.schoolYear, 10) || '2026',
    semester: settings.semester === '1' ? '1' : '2',
    gyeongnamRegion: clamp(settings.gyeongnamRegion, 30) || '마산',
    grade: clamp(settings.grade, 10) || '5',
    classNm: clamp(settings.classNm, 10) || '2',
    specialistSubject: clamp(settings.specialistSubject, 40) || '영어',
    specialistGrades: clamp(settings.specialistGrades, 40) || '5~6학년',
    dockSide: settings.dockSide === 'left' ? 'left' : 'right',
    alwaysOnTop: Boolean(settings.alwaysOnTop),
    opacity: clampedOpacity,
    vibrancyBlur: Boolean(settings.vibrancyBlur),
    themeMode:
      settings.themeMode === 'dark' || settings.themeMode === 'system'
        ? settings.themeMode
        : 'light',
    shortcut: clamp(settings.shortcut, 30) || 'Alt + Space',
    privacyBlurDefault: Boolean(settings.privacyBlurDefault),
    regionId: clamp(settings.regionId, 30) || 'changwon',
    neisSynced: Boolean(settings.neisSynced),
    neisOfficeCode: clamp(neisConfig.officeCode, 10) || 'S10',
    neisSchoolCode: clamp(neisConfig.schoolCode, 20),
    neisSchoolName: clamp(neisConfig.schoolName, 100) || '학교를 선택하세요',
    visibleWidgets: sanitizeVisibleWidgets(settings.visibleWidgets),
    updatedAt: serverTimestamp(),
  };

  if (settings.neisSyncedAt) mutableFields.neisSyncedAt = clamp(settings.neisSyncedAt, 20);
  if (neisConfig.address) mutableFields.neisAddress = clamp(neisConfig.address, 200);
  if (neisConfig.phone) mutableFields.neisPhone = clamp(neisConfig.phone, 40);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...mutableFields,
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutableFields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function buildSlotPayload(
  uid: string,
  mode: 'homeroom' | 'specialist',
  dayIdx: WeekdayIndex,
  slot: TimetablePeriod,
  isCreate: boolean
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    startTime: clamp(slot.startTime, 10) || '09:00',
    endTime: clamp(slot.endTime, 10) || '09:40',
    subject: clamp(slot.subject, 40),
    isSpecialist: Boolean(slot.isSpecialist),
    updatedAt: serverTimestamp(),
  };
  if (slot.originalSubject) payload.originalSubject = clamp(slot.originalSubject, 40);
  if (slot.specialistName) payload.specialistName = clamp(slot.specialistName, 40);
  if (slot.room) payload.room = clamp(slot.room, 40);
  if (slot.note) payload.note = clamp(slot.note, 120);

  if (isCreate) {
    payload.ownerId = uid;
    payload.mode = mode;
    payload.dayIdx = dayIdx;
    payload.period = slot.period;
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

export async function saveTimetableSlotToCloud(
  uid: string,
  mode: 'homeroom' | 'specialist',
  dayIdx: WeekdayIndex,
  slot: TimetablePeriod
): Promise<void> {
  const slotId = `${mode}_d${dayIdx}_p${slot.period}`;
  const path = `users/${uid}/timetableSlots/${slotId}`;
  const ref = doc(db, 'users', uid, 'timetableSlots', slotId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, buildSlotPayload(uid, mode, dayIdx, slot, true));
    } else {
      await updateDoc(ref, buildSlotPayload(uid, mode, dayIdx, slot, false));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveWeeklyTimetableToCloud(
  uid: string,
  mode: 'homeroom' | 'specialist',
  weekly: WeeklyTimetable
): Promise<void> {
  const path = `users/${uid}/timetableSlots`;
  try {
    const existingSnap = await getDocs(
      query(collection(db, path), where('ownerId', '==', uid), limit(60))
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const batch = writeBatch(db);

    ([0, 1, 2, 3, 4] as WeekdayIndex[]).forEach((dayIdx) => {
      weekly[dayIdx].forEach((slot) => {
        const slotId = `${mode}_d${dayIdx}_p${slot.period}`;
        const ref = doc(db, 'users', uid, 'timetableSlots', slotId);
        if (existingIds.has(slotId)) {
          batch.update(ref, buildSlotPayload(uid, mode, dayIdx, slot, false));
        } else {
          batch.set(ref, buildSlotPayload(uid, mode, dayIdx, slot, true));
        }
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveStudentNoteToCloud(uid: string, note: StudentNote): Promise<void> {
  const docId = sanitizeDocId(note.id);
  const path = `users/${uid}/studentNotes/${docId}`;
  const ref = doc(db, 'users', uid, 'studentNotes', docId);
  const base: Record<string, unknown> = {
    studentName: clamp(note.studentName, 40) || '학생',
    studentNumber: Math.max(0, Math.min(99, Math.floor(note.studentNumber || 0))),
    category: note.category,
    content: clamp(note.content, 300) || '-',
    resolved: Boolean(note.resolved),
    updatedAt: serverTimestamp(),
  };
  if (note.timeLabel) base.timeLabel = clamp(note.timeLabel, 20);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { ...base, ownerId: uid, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, base);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudentNoteFromCloud(uid: string, noteId: string): Promise<void> {
  const docId = sanitizeDocId(noteId);
  const path = `users/${uid}/studentNotes/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'studentNotes', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveStudentToCloud(uid: string, student: Student): Promise<void> {
  const docId = `student_${student.number}`;
  const path = `users/${uid}/students/${docId}`;
  const ref = doc(db, 'users', uid, 'students', docId);
  const safeAllergies = student.allergies
    .map((n) => Math.floor(Number(n)))
    .filter((n) => n >= 1 && n <= 19)
    .slice(0, 19);

  const mutable: Record<string, unknown> = {
    name: clamp(student.name, 40) || `학생${student.number}`,
    attendance: student.attendance,
    allergies: safeAllergies,
    updatedAt: serverTimestamp(),
  };
  if (student.gender === '남' || student.gender === '여') mutable.gender = student.gender;
  mutable.birthDate = student.birthDate ? clamp(student.birthDate, 20) : '';
  mutable.studentPhone = student.studentPhone ? clamp(student.studentPhone, 30) : '';
  mutable.address = student.address ? clamp(student.address, 120) : '';
  if (Array.isArray(student.guardians)) {
    const normalizedGuardians = student.guardians
      .map((g) => ({
        name: clamp(g.name, 40),
        phone: clamp(g.phone, 30),
      }))
      .filter((g) => g.name || g.phone)
      .slice(0, 6);
    mutable.guardians = normalizedGuardians;
    mutable.parentName = normalizedGuardians[0]?.name ?? '';
    mutable.parentPhone = normalizedGuardians[0]?.phone ?? '';
  } else {
    if (student.parentName) mutable.parentName = clamp(student.parentName, 40);
    if (student.parentPhone) mutable.parentPhone = clamp(student.parentPhone, 30);
  }
  mutable.schoolSiblings = student.schoolSiblings ? clamp(student.schoolSiblings, 80) : '';
  mutable.memo = student.memo ? clamp(student.memo, 120) : '';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...mutable,
        ownerId: uid,
        number: Math.max(1, Math.min(99, Math.floor(student.number))),
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutable);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudentFromCloud(uid: string, studentNumber: number): Promise<void> {
  const docId = `student_${studentNumber}`;
  const path = `users/${uid}/students/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'students', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_CALENDAR_CATEGORIES: CalendarEvent['category'][] = [
  '학교행사',
  '학년회의',
  '공개수업',
  '연수',
  '외부방문',
  '특별실',
];

function normalizeCalendarCategory(cat?: string): CalendarEvent['category'] {
  return VALID_CALENDAR_CATEGORIES.includes(cat as CalendarEvent['category'])
    ? (cat as CalendarEvent['category'])
    : '학교행사';
}

export async function saveCalendarEventToCloud(uid: string, evt: CalendarEvent): Promise<void> {
  const docId = sanitizeDocId(evt.id);
  const path = `users/${uid}/calendarEvents/${docId}`;
  const ref = doc(db, 'users', uid, 'calendarEvents', docId);
  const base: Record<string, unknown> = {
    title: clamp(evt.title, 120) || '일정',
    date: normalizeDate(evt.date),
    category: normalizeCalendarCategory(evt.category),
    updatedAt: serverTimestamp(),
  };
  const safeTime = clamp(evt.time, 20);
  const safeLocation = clamp(evt.location, 80);
  const safeTargetGrade = clamp(evt.targetGrade, 40);
  if (safeTime) base.time = safeTime;
  if (safeLocation) base.location = safeLocation;
  if (safeTargetGrade) base.targetGrade = safeTargetGrade;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, { ...base, ownerId: uid, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, base);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveTaskToCloud(uid: string, task: AdminTask): Promise<void> {
  const docId = sanitizeDocId(task.id);
  const path = `users/${uid}/tasks/${docId}`;
  const ref = doc(db, 'users', uid, 'tasks', docId);
  const base: Record<string, unknown> = {
    title: clamp(task.title, 150) || '업무',
    department: clamp(task.department, 50) || '담임업무',
    assignee: clamp(task.assignee, 50) || '담당자',
    dueDate: normalizeDate(task.dueDate),
    completed: Boolean(task.completed),
    status: task.status,
    priority: task.priority,
    updatedAt: serverTimestamp(),
  };
  if (task.dueTime) base.dueTime = clamp(task.dueTime, 20);
  if (typeof task.progressPct === 'number') {
    base.progressPct = Math.max(0, Math.min(100, Math.floor(task.progressPct)));
  }

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...base,
        ownerId: uid,
        type: task.type,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, base);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTaskFromCloud(uid: string, taskId: string): Promise<void> {
  const docId = sanitizeDocId(taskId);
  const path = `users/${uid}/tasks/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Explicit user-triggered snapshot backup of current local workspace to Firestore.
 */
export async function uploadCurrentWorkspaceToCloud(
  uid: string,
  payload: {
    settings: WidgetSettings;
    neisConfig: NeisConfig;
    weeklyTimetable: WeeklyTimetable;
    specialistWeeklyTimetable: WeeklyTimetable;
    students: Student[];
    studentNotes: StudentNote[];
    events: CalendarEvent[];
    tasks: AdminTask[];
  }
): Promise<void> {
  await saveTeacherConfigToCloud(uid, payload.settings, payload.neisConfig);
  await saveWeeklyTimetableToCloud(uid, 'homeroom', payload.weeklyTimetable);
  await saveWeeklyTimetableToCloud(uid, 'specialist', payload.specialistWeeklyTimetable);

  for (const s of payload.students.slice(0, 40)) {
    await saveStudentToCloud(uid, s);
  }
  for (const n of payload.studentNotes.slice(0, 20)) {
    await saveStudentNoteToCloud(uid, n);
  }
  for (const e of payload.events.slice(0, 20)) {
    await saveCalendarEventToCloud(uid, e);
  }
  for (const t of payload.tasks.slice(0, 20)) {
    await saveTaskToCloud(uid, t);
  }
}

/**
 * Derive a deterministic Firestore-safe school ID from NEIS officeCode + schoolCode.
 */
export function buildSchoolId(officeCode?: string, schoolCode?: string): string | null {
  const o = (officeCode ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const s = (schoolCode ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!o || !s) return null;
  const combined = `${o}_${s}`.slice(0, 40);
  return combined.length >= 3 ? combined : null;
}

/**
 * Subscribe in real time to shared school-wide academic calendar events for all teachers at the same school.
 */
export function subscribeSchoolCalendarEvents(
  schoolId: string,
  onEvents: (events: CalendarEvent[]) => void
): () => void {
  const path = `schools/${schoolId}/calendarEvents`;
  const q = query(
    collection(db, 'schools', schoolId, 'calendarEvents'),
    where('schoolId', '==', schoolId),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: CalendarEvent[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            title: String(d.title || ''),
            date: String(d.date || ''),
            time: d.time ? String(d.time) : undefined,
            category: d.category,
            location: d.location ? String(d.location) : undefined,
            targetGrade: d.targetGrade ? String(d.targetGrade) : undefined,
            createdByName: d.createdByName ? String(d.createdByName) : undefined,
            source: d.source === 'neis' ? 'neis' : 'manual',
          } as CalendarEvent;
        })
        .sort((a, b) => a.date.localeCompare(b.date));
      onEvents(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/**
 * Save a single calendar event to the school-wide shared collection.
 */
export async function saveSchoolCalendarEventToCloud(
  schoolId: string,
  uid: string,
  authorName: string,
  evt: CalendarEvent
): Promise<void> {
  const docId = sanitizeDocId(evt.id);
  const path = `schools/${schoolId}/calendarEvents/${docId}`;
  const ref = doc(db, 'schools', schoolId, 'calendarEvents', docId);

  const mutable: Record<string, unknown> = {
    title: clamp(evt.title, 120) || '학사일정',
    date: normalizeDate(evt.date),
    category: normalizeCalendarCategory(evt.category),
    updatedAt: serverTimestamp(),
  };
  const safeTime = clamp(evt.time, 20);
  const safeLocation = clamp(evt.location, 80);
  const safeTargetGrade = clamp(evt.targetGrade, 40);
  if (safeTime) mutable.time = safeTime;
  if (safeLocation) mutable.location = safeLocation;
  if (safeTargetGrade) mutable.targetGrade = safeTargetGrade;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...mutable,
        schoolId,
        createdByUid: uid,
        createdByName: clamp(authorName, 60) || '교직원',
        source: evt.source === 'neis' ? 'neis' : 'manual',
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutable);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Batch-share multiple academic calendar events to the school-wide collection (skipping duplicates).
 */
export async function saveSchoolCalendarEventsBatchToCloud(
  schoolId: string,
  uid: string,
  authorName: string,
  eventsToShare: CalendarEvent[]
): Promise<void> {
  if (eventsToShare.length === 0) return;
  const path = `schools/${schoolId}/calendarEvents`;
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, 'schools', schoolId, 'calendarEvents'),
        where('schoolId', '==', schoolId),
        limit(100)
      )
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const existingKeys = new Set(
      existingSnap.docs.map((d) => {
        const data = d.data();
        return `${String(data.date || '')}::${String(data.title || '').trim()}`;
      })
    );

    const pendingToCreate: Array<{ docId: string; payload: Record<string, unknown> }> = [];
    const seenBatchIds = new Set<string>();

    for (const evt of eventsToShare.slice(0, 100)) {
      const safeTitle = clamp(evt.title, 120) || '학사일정';
      const safeDate = normalizeDate(evt.date);
      const dedupKey = `${safeDate}::${safeTitle}`;
      const docId = sanitizeDocId(evt.id);

      if (existingIds.has(docId) || seenBatchIds.has(docId) || existingKeys.has(dedupKey)) {
        continue;
      }
      seenBatchIds.add(docId);
      existingKeys.add(dedupKey);

      const payload: Record<string, unknown> = {
        schoolId,
        createdByUid: uid,
        createdByName: clamp(authorName, 60) || '교직원',
        title: safeTitle,
        date: safeDate,
        category: normalizeCalendarCategory(evt.category),
        source: evt.source === 'neis' ? 'neis' : 'manual',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const safeTime = clamp(evt.time, 20);
      const safeLocation = clamp(evt.location, 80);
      const safeTargetGrade = clamp(evt.targetGrade, 40);
      if (safeTime) payload.time = safeTime;
      if (safeLocation) payload.location = safeLocation;
      if (safeTargetGrade) payload.targetGrade = safeTargetGrade;

      pendingToCreate.push({ docId, payload });
    }

    for (let i = 0; i < pendingToCreate.length; i += 40) {
      const chunk = pendingToCreate.slice(i, i + 40);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const ref = doc(db, 'schools', schoolId, 'calendarEvents', item.docId);
        batch.set(ref, item.payload);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Delete a shared school calendar event.
 */
export async function deleteSchoolCalendarEventFromCloud(
  schoolId: string,
  eventId: string
): Promise<void> {
  const docId = sanitizeDocId(eventId);
  const path = `schools/${schoolId}/calendarEvents/${docId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'calendarEvents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Derive a deterministic key and readable Korean label for the teacher's active class or specialist assignment.
 */
export function buildAssignmentMeta(settings: WidgetSettings): {
  assignmentKey: string;
  assignmentLabel: string;
} {
  if (settings.role === 'admin') {
    return {
      assignmentKey: 'admin',
      assignmentLabel: '교무·관리자',
    };
  }
  if (settings.teacherType === 'specialist') {
    const subj = clamp(settings.specialistSubject, 40) || '전담';
    const grades = clamp(settings.specialistGrades, 40);
    return {
      assignmentKey: clamp(`specialist_${subj}`, 60),
      assignmentLabel: clamp(grades ? `${subj} 전담 (${grades})` : `${subj} 전담`, 80),
    };
  }
  const g = clamp(settings.grade, 10) || '1';
  const c = clamp(settings.classNm, 10) || '1';
  return {
    assignmentKey: clamp(`homeroom_${g}_${c}`, 60),
    assignmentLabel: clamp(`${g}학년 ${c}반 담임`, 80),
  };
}

/**
 * Link the signed-in teacher's master user profile (/users/{uid}) with their active class or specialist assignment and school.
 */
export async function syncUserAssignmentProfileToCloud(
  uid: string,
  settings: WidgetSettings,
  neisConfig: NeisConfig
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const { assignmentKey, assignmentLabel } = buildAssignmentMeta(settings);
  const schoolId = buildSchoolId(neisConfig.officeCode, neisConfig.schoolCode) ?? '';
  const schoolName =
    neisConfig.schoolName && neisConfig.schoolName !== '학교를 선택하세요'
      ? clamp(neisConfig.schoolName, 100)
      : '';

  const patch: Record<string, unknown> = {
    role: settings.role === 'admin' ? 'admin' : 'homeroom',
    teacherType: settings.teacherType === 'specialist' ? 'specialist' : 'homeroom',
    grade: clamp(settings.grade, 10),
    classNm: clamp(settings.classNm, 10),
    specialistSubject: clamp(settings.specialistSubject, 40),
    specialistGrades: clamp(settings.specialistGrades, 40),
    schoolId,
    schoolName,
    assignmentKey,
    assignmentLabel,
    lastSyncedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(ref, patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Sync the signed-in teacher's non-PII class/specialist assignment record under /schools/{schoolId}/members/{uid}.
 * Must be called after saveTeacherConfigToCloud so isConnectedToSchool(schoolId) succeeds.
 */
export async function syncSchoolMemberAssignmentToCloud(
  schoolId: string,
  uid: string,
  displayName: string,
  settings: WidgetSettings,
  neisConfig: NeisConfig
): Promise<void> {
  const path = `schools/${schoolId}/members/${uid}`;
  const ref = doc(db, 'schools', schoolId, 'members', uid);
  const { assignmentKey, assignmentLabel } = buildAssignmentMeta(settings);

  const mutable: Record<string, unknown> = {
    displayName: clamp(displayName, 100) || '교사',
    schoolName: clamp(neisConfig.schoolName, 100) || '학교',
    role: settings.role === 'admin' ? 'admin' : 'homeroom',
    teacherType: settings.teacherType === 'specialist' ? 'specialist' : 'homeroom',
    grade: clamp(settings.grade, 10),
    classNm: clamp(settings.classNm, 10),
    specialistSubject: clamp(settings.specialistSubject, 40),
    specialistGrades: clamp(settings.specialistGrades, 40),
    assignmentKey,
    assignmentLabel,
    lastSyncedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...mutable,
        uid,
        schoolId,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutable);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Subscribe in real time to linked teachers (class/specialist assignments) connected to the same school.
 */
export function subscribeSchoolMembers(
  schoolId: string,
  onMembers: (members: SchoolMemberAssignment[]) => void
): () => void {
  const path = `schools/${schoolId}/members`;
  const q = query(
    collection(db, 'schools', schoolId, 'members'),
    where('schoolId', '==', schoolId),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: SchoolMemberAssignment[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const ts = d.lastSyncedAt && typeof d.lastSyncedAt.toDate === 'function'
            ? (d.lastSyncedAt.toDate() as Date)
            : null;
          return {
            uid: String(d.uid || docSnap.id),
            schoolId: String(d.schoolId || schoolId),
            schoolName: String(d.schoolName || ''),
            displayName: String(d.displayName || '교사'),
            role: (d.role === 'admin' ? 'admin' : 'homeroom') as SchoolMemberAssignment['role'],
            teacherType: (d.teacherType === 'specialist' ? 'specialist' : 'homeroom') as SchoolMemberAssignment['teacherType'],
            grade: d.grade ? String(d.grade) : undefined,
            classNm: d.classNm ? String(d.classNm) : undefined,
            specialistSubject: d.specialistSubject ? String(d.specialistSubject) : undefined,
            specialistGrades: d.specialistGrades ? String(d.specialistGrades) : undefined,
            assignmentKey: String(d.assignmentKey || ''),
            assignmentLabel: String(d.assignmentLabel || ''),
            lastSyncedAtLabel: ts
              ? ts.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })
              : undefined,
          };
        })
        .sort((a, b) => a.assignmentLabel.localeCompare(b.assignmentLabel, 'ko', { numeric: true }));
      onMembers(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

const VALID_BOARD_CATEGORIES: SchoolBoardCategory[] = ['공지', '협조', '자료', '자유'];

function normalizeBoardCategory(cat: string): SchoolBoardCategory {
  return VALID_BOARD_CATEGORIES.includes(cat as SchoolBoardCategory)
    ? (cat as SchoolBoardCategory)
    : '공지';
}

/**
 * Subscribe in real time to the school-wide staff bulletin board posts for teachers connected to the same school.
 */
export function subscribeSchoolBoardPosts(
  schoolId: string,
  onPosts: (posts: SchoolBoardPost[]) => void
): () => void {
  const path = `schools/${schoolId}/boardPosts`;
  const q = query(
    collection(db, 'schools', schoolId, 'boardPosts'),
    where('schoolId', '==', schoolId),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: SchoolBoardPost[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const createdTs =
            d.createdAt && typeof d.createdAt.toMillis === 'function'
              ? (d.createdAt.toMillis() as number)
              : Date.now();
          const updatedTs =
            d.updatedAt && typeof d.updatedAt.toMillis === 'function'
              ? (d.updatedAt.toMillis() as number)
              : createdTs;
          return {
            id: docSnap.id,
            schoolId: String(d.schoolId || schoolId),
            authorUid: String(d.authorUid || ''),
            authorName: String(d.authorName || '교직원'),
            authorRoleLabel: d.authorRoleLabel ? String(d.authorRoleLabel) : undefined,
            category: normalizeBoardCategory(String(d.category || '공지')),
            title: String(d.title || ''),
            content: String(d.content || ''),
            pinned: Boolean(d.pinned),
            createdAtMs: createdTs,
            updatedAtMs: updatedTs,
          };
        })
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.createdAtMs - a.createdAtMs;
        });
      onPosts(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/**
 * Create a new post on the school-wide shared staff bulletin board.
 */
export async function createSchoolBoardPostInCloud(
  schoolId: string,
  uid: string,
  authorName: string,
  authorRoleLabel: string | undefined,
  draft: {
    category: SchoolBoardCategory;
    title: string;
    content: string;
    pinned: boolean;
  }
): Promise<string> {
  const docId = sanitizeDocId(`post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const path = `schools/${schoolId}/boardPosts/${docId}`;
  const ref = doc(db, 'schools', schoolId, 'boardPosts', docId);

  const payload: Record<string, unknown> = {
    schoolId,
    authorUid: uid,
    authorName: clamp(authorName, 60) || '교직원',
    category: normalizeBoardCategory(draft.category),
    title: clamp(draft.title, 120) || '제목 없음',
    content: clamp(draft.content, 2000) || '-',
    pinned: Boolean(draft.pinned),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const roleTrimmed = clamp(authorRoleLabel, 80);
  if (roleTrimmed) {
    payload.authorRoleLabel = roleTrimmed;
  }

  try {
    await setDoc(ref, payload);
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Update an existing post (author only: title, content, category, pinned).
 */
export async function updateSchoolBoardPostInCloud(
  schoolId: string,
  postId: string,
  patch: {
    category: SchoolBoardCategory;
    title: string;
    content: string;
    pinned: boolean;
  }
): Promise<void> {
  const docId = sanitizeDocId(postId);
  const path = `schools/${schoolId}/boardPosts/${docId}`;
  const ref = doc(db, 'schools', schoolId, 'boardPosts', docId);

  try {
    await updateDoc(ref, {
      category: normalizeBoardCategory(patch.category),
      title: clamp(patch.title, 120) || '제목 없음',
      content: clamp(patch.content, 2000) || '-',
      pinned: Boolean(patch.pinned),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Toggle pin status on a school bulletin board post (allowed for same-school colleagues).
 */
export async function togglePinSchoolBoardPostInCloud(
  schoolId: string,
  postId: string,
  pinned: boolean
): Promise<void> {
  const docId = sanitizeDocId(postId);
  const path = `schools/${schoolId}/boardPosts/${docId}`;
  const ref = doc(db, 'schools', schoolId, 'boardPosts', docId);

  try {
    await updateDoc(ref, {
      pinned: Boolean(pinned),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Delete a school bulletin board post (author only).
 */
export async function deleteSchoolBoardPostFromCloud(
  schoolId: string,
  postId: string
): Promise<void> {
  const docId = sanitizeDocId(postId);
  const path = `schools/${schoolId}/boardPosts/${docId}`;
  try {
    await deleteDoc(doc(db, 'schools', schoolId, 'boardPosts', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
