import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowUpDown,
  Check,
  CheckSquare,
  Download,
  Edit3,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  Lock,
  Plus,
  Save,
  Search,
  Square,
  Table2,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ALLERGEN_MAP } from '../data/initialData';
import {
  getStudentMenuPasscodeStatus,
  verifyStudentMenuPasscode,
} from '../services/adminAuth';
import type {
  AttendanceStatus,
  Student,
  StudentGuardian,
  StudentNote,
  StudentNoteCategory,
} from '../types/widget';

interface StudentManagementHubProps {
  schoolName: string;
  grade: string;
  classNm: string;
  students: Student[];
  onSaveRoster: (nextStudents: Student[]) => void;
  onUpdateStudent: (studentNumber: number, patch: Partial<Student>) => void;
  onDeleteStudent: (studentNumber: number) => void;
  onCycleAttendance: (studentNumber: number) => void;
  studentNotes: StudentNote[];
  onAddStudentNote: (note: Omit<StudentNote, 'id' | 'resolved'>) => void;
  onToggleNoteResolved: (id: string) => void;
  onDeleteNote: (id: string) => void;
  lockEnabled: boolean;
  isUnlocked: boolean;
  onUnlock: () => void;
  onLock: () => void;
  onOpenSettings: () => void;
}

function parseAllergyNumbers(raw: string): number[] {
  return Array.from(
    new Set(
      raw
        .split(/[,\s./]+/)
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 19)
    )
  ).sort((a, b) => a - b);
}

const MAX_GUARDIANS_PER_STUDENT = 6;

function getStudentGuardians(s: Student): StudentGuardian[] {
  if (Array.isArray(s.guardians) && s.guardians.length > 0) {
    return s.guardians;
  }
  const name = (s.parentName || '').trim();
  const phone = (s.parentPhone || '').trim();
  if (name || phone) {
    return [{ name, phone }];
  }
  return [];
}

function normalizeGuardians(list: StudentGuardian[]): StudentGuardian[] {
  return list
    .map((g) => ({
      name: g.name.trim(),
      phone: g.phone.trim(),
    }))
    .filter((g) => g.name.length > 0 || g.phone.length > 0)
    .slice(0, MAX_GUARDIANS_PER_STUDENT);
}

function parseExtraGuardiansCell(raw: string): StudentGuardian[] {
  if (!raw.trim()) return [];
  return raw
    .split(/[\/;|]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const colonIdx = part.indexOf(':');
      if (colonIdx >= 0) {
        return {
          name: part.slice(0, colonIdx).trim(),
          phone: part.slice(colonIdx + 1).trim(),
        };
      }
      const phoneMatch = part.match(/(01[016789]-?\d{3,4}-?\d{4}|\d{2,3}-\d{3,4}-\d{4})/);
      if (phoneMatch) {
        const phone = phoneMatch[0].trim();
        const name = part.replace(phoneMatch[0], '').replace(/[()]/g, '').trim();
        return { name, phone };
      }
      return { name: part, phone: '' };
    })
    .filter((g) => g.name.length > 0 || g.phone.length > 0);
}

function normalizeGenderToken(token: string): '남' | '여' | '' {
  const t = token.trim().toUpperCase();
  if (t === '남' || t === '남자' || t === '남성' || t === 'M' || t === 'MALE') return '남';
  if (t === '여' || t === '여자' || t === '여성' || t === 'F' || t === 'FEMALE') return '여';
  return '';
}

function splitDelimitedLine(line: string, delimiter: ',' | '\t'): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

interface ParsedRosterResult {
  students: Student[];
  detectedGrade?: string;
  detectedClass?: string;
}

function parseRosterTable(rawText: string, startNumber: number): ParsedRosterResult {
  const cleanedRaw = rawText.replace(/^\uFEFF/, '');
  const lines = cleanedRaw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return { students: [] };

  // Single-line comma-separated simple names without tabs (e.g. "김민준, 이서연, 박지호")
  if (
    lines.length === 1 &&
    !lines[0].includes('\t') &&
    lines[0].split(',').length >= 2 &&
    !/\d{2,3}-\d{3,4}-\d{4}/.test(lines[0]) &&
    !/^(학년|번호|출석번호|학번|성명|이름)/.test(lines[0]) &&
    !/^\d{1,2}\s*,\s*\d{1,2}\s*,\s*\d{1,2}\s*,/.test(lines[0])
  ) {
    const names = lines[0]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      students: names.map((name, idx) => ({
        number: startNumber + idx,
        name,
        gender: '',
        attendance: '출석',
        allergies: [],
        parentName: '',
        parentPhone: '',
        studentPhone: '',
        memo: '',
      })),
    };
  }

  const rows: string[][] = lines.map((line) => {
    if (line.includes('\t')) return splitDelimitedLine(line, '\t');
    if (line.includes(',')) return splitDelimitedLine(line, ',');
    return line.split(/\s+/).map((p) => p.trim());
  });

  // Detect header row (e.g. NEIS: "학년,반,번호,성명,성별,비고" or exported EduDesk CSV)
  const firstRow = rows[0] ?? [];
  const normalizedHeaders = firstRow.map((h) => h.replace(/\s+/g, '').replace(/^\uFEFF/, ''));
  const hasHeader = normalizedHeaders.some((h) =>
    /^(학년|반|학급|번호|출석번호|학번|성명|이름|학생명|성별|생년월일|생일|비고|메모|보호자명|보호자|학부모명|보호자연락처|학생연락처|주소|집주소|거주지|형제자매|본교형제자매|본교재학생형제자매|재학생형제자매)$/.test(h)
  );

  const parsed: Student[] = [];
  let nextAutoNum = startNumber;
  let detectedGrade: string | undefined;
  let detectedClass: string | undefined;

  if (hasHeader) {
    const findCol = (regex: RegExp) => normalizedHeaders.findIndex((h) => regex.test(h));
    const gradeCol = findCol(/^학년$/);
    const classCol = findCol(/^(반|학급)$/);
    const numCol = findCol(/^(번호|출석번호|학번)$/);
    const nameCol = findCol(/^(성명|이름|학생명|학생이름)$/);
    const genderCol = findCol(/^성별$/);
    const birthDateCol = findCol(/^(생년월일|생일)$/);
    const attendanceCol = findCol(/^(출결|오늘출결)$/);
    const parentNameCol = findCol(/^(보호자명|보호자성명|보호자1|보호자1명|보호자|학부모명|학부모성명|학부모)$/);
    const parentPhoneCol = findCol(/^(보호자연락처|보호자1연락처|학부모연락처|연락처|비상연락처)$/);
    const parent2NameCol = findCol(/^(보호자2|보호자2명|보호자2성명|보조보호자명)$/);
    const parent2PhoneCol = findCol(/^(보호자2연락처|보조보호자연락처|비상연락처2)$/);
    const extraGuardiansCol = findCol(/^(추가보호자|추가보호자연락처|기타보호자)$/);
    const studentPhoneCol = findCol(/^(학생연락처|전화번호|휴대전화)$/);
    const addressCol = findCol(/^(주소|집주소|거주지)$/);
    const allergyCol = findCol(/(알레르기)/);
    const schoolSiblingsCol = findCol(/^(본교재학생형제자매|본교형제자매|재학생형제자매|형제자매|형제)$/);
    const memoCol = findCol(/^(비고|메모|특이사항|1인1역|비고\(1인1역\))$/);

    for (let r = 1; r < rows.length; r++) {
      const cols = rows[r];
      if (!cols || cols.every((c) => !c)) continue;

      if (gradeCol >= 0 && cols[gradeCol] && !detectedGrade) {
        detectedGrade = cols[gradeCol].replace(/[^0-9]/g, '') || cols[gradeCol];
      }
      if (classCol >= 0 && cols[classCol] && !detectedClass) {
        detectedClass = cols[classCol].replace(/[^0-9]/g, '') || cols[classCol];
      }

      const rawName = nameCol >= 0 ? cols[nameCol] || '' : '';
      if (!rawName.trim()) continue;

      const rawNum = numCol >= 0 ? parseInt((cols[numCol] || '').replace(/[^0-9]/g, ''), 10) : NaN;
      const num = !Number.isNaN(rawNum) && rawNum >= 1 ? rawNum : nextAutoNum;
      const gender = genderCol >= 0 ? normalizeGenderToken(cols[genderCol] || '') : '';
      const birthDate = birthDateCol >= 0 ? (cols[birthDateCol] || '').trim() : '';
      const rawAtt = attendanceCol >= 0 ? (cols[attendanceCol] || '').trim() : '';
      const attendance: AttendanceStatus =
        rawAtt === '결석' || rawAtt === '지각' || rawAtt === '조퇴' ? rawAtt : '출석';
      const parentName = parentNameCol >= 0 ? (cols[parentNameCol] || '').trim() : '';
      const parentPhone = parentPhoneCol >= 0 ? (cols[parentPhoneCol] || '').trim() : '';
      const parent2Name = parent2NameCol >= 0 ? (cols[parent2NameCol] || '').trim() : '';
      const parent2Phone = parent2PhoneCol >= 0 ? (cols[parent2PhoneCol] || '').trim() : '';
      const extraGuardians =
        extraGuardiansCol >= 0 ? parseExtraGuardiansCell(cols[extraGuardiansCol] || '') : [];
      const guardians = normalizeGuardians([
        { name: parentName, phone: parentPhone },
        { name: parent2Name, phone: parent2Phone },
        ...extraGuardians,
      ]);
      const studentPhone = studentPhoneCol >= 0 ? (cols[studentPhoneCol] || '').trim() : '';
      const address = addressCol >= 0 ? (cols[addressCol] || '').trim() : '';
      const allergies = allergyCol >= 0 ? parseAllergyNumbers(cols[allergyCol] || '') : [];
      const schoolSiblings =
        schoolSiblingsCol >= 0 ? (cols[schoolSiblingsCol] || '').trim() : '';
      const memo = memoCol >= 0 ? (cols[memoCol] || '').trim() : '';

      parsed.push({
        number: num,
        name: rawName.trim(),
        gender,
        birthDate,
        attendance,
        allergies,
        parentName: guardians[0]?.name || '',
        parentPhone: guardians[0]?.phone || '',
        guardians,
        studentPhone,
        address,
        schoolSiblings,
        memo,
      });
      nextAutoNum = Math.max(nextAutoNum, num) + 1;
    }

    return { students: parsed, detectedGrade, detectedClass };
  }

  // Headerless parsing (supports NEIS pasted rows "5,1,1,강지윤,여성," AND standard "1,강지윤,여,...")
  for (const parts of rows) {
    if (parts.length === 0 || parts.every((p) => !p)) continue;

    // NEIS 6-column format without header: [학년, 반, 번호, 성명, 성별, 비고]
    if (
      parts.length >= 4 &&
      /^\d{1,2}$/.test(parts[0]) &&
      /^\d{1,2}$/.test(parts[1]) &&
      /^\d{1,3}$/.test(parts[2]) &&
      !/^\d+$/.test(parts[3])
    ) {
      if (!detectedGrade) detectedGrade = parts[0];
      if (!detectedClass) detectedClass = parts[1];
      const num = parseInt(parts[2], 10);
      const name = parts[3].trim();
      const gender = parts[4] ? normalizeGenderToken(parts[4]) : '';
      const memo = parts.slice(5).filter(Boolean).join(' ').trim();
      if (name) {
        parsed.push({
          number: num,
          name,
          gender,
          attendance: '출석',
          allergies: [],
          parentName: '',
          parentPhone: '',
          studentPhone: '',
          memo,
        });
        nextAutoNum = Math.max(nextAutoNum, num) + 1;
      }
      continue;
    }

    let idx = 0;
    let num = nextAutoNum;
    if (/^\d{1,3}$/.test(parts[0])) {
      num = parseInt(parts[0], 10);
      idx = 1;
    }

    const name = (parts[idx] || '').trim();
    if (!name) continue;
    idx++;

    let gender: '남' | '여' | '' = '';
    let birthDate = '';
    let parentPhone = '';
    let studentPhone = '';
    let allergies: number[] = [];
    const memoTokens: string[] = [];

    for (; idx < parts.length; idx++) {
      const token = parts[idx];
      if (!token) continue;
      const g = normalizeGenderToken(token);
      if (g) {
        gender = g;
      } else if (!birthDate && /^\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2}$/.test(token)) {
        birthDate = token;
      } else if (/^01[016789]-?\d{3,4}-?\d{4}$/.test(token)) {
        if (!parentPhone) parentPhone = token;
        else if (!studentPhone) studentPhone = token;
        else memoTokens.push(token);
      } else if (/^(\d{1,2}[.\s/,-]*)+$/.test(token) && parseAllergyNumbers(token).length > 0) {
        allergies = parseAllergyNumbers(token);
      } else {
        memoTokens.push(token);
      }
    }

    parsed.push({
      number: num,
      name,
      gender,
      birthDate,
      attendance: '출석',
      allergies,
      parentName: '',
      parentPhone,
      guardians: parentPhone ? [{ name: '', phone: parentPhone }] : [],
      studentPhone,
      memo: memoTokens.join(' '),
    });
    nextAutoNum = Math.max(nextAutoNum, num) + 1;
  }

  return { students: parsed, detectedGrade, detectedClass };
}

export const StudentManagementHub: React.FC<StudentManagementHubProps> = ({
  schoolName,
  grade,
  classNm,
  students,
  onSaveRoster,
  onDeleteStudent,
  studentNotes,
  onAddStudentNote,
  onToggleNoteResolved,
  onDeleteNote,
  lockEnabled,
  isUnlocked,
  onUnlock,
  onLock,
  onOpenSettings,
}) => {
  // Password unlock gate state
  const [passcodeInput, setPasscodeInput] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const passcodeStatus = useMemo(() => getStudentMenuPasscodeStatus(), [lockEnabled, isUnlocked]);

  // Roster UI state
  const [activeSubTab, setActiveSubTab] = useState<'roster' | 'bulk' | 'notes'>('roster');
  const [searchQuery, setSearchQuery] = useState('');

  // Single student quick add state
  const nextStudentNumber = useMemo(
    () => students.reduce((max, s) => Math.max(max, s.number), 0) + 1,
    [students]
  );
  const [newNumber, setNewNumber] = useState<string>('');
  const [newName, setNewName] = useState('');
  const [newGender, setNewGender] = useState<'남' | '여' | ''>('');
  const [newBirthDate, setNewBirthDate] = useState('');
  const [newStudentPhone, setNewStudentPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newGuardians, setNewGuardians] = useState<StudentGuardian[]>([{ name: '', phone: '' }]);
  const [newAllergies, setNewAllergies] = useState('');
  const [newSchoolSiblings, setNewSchoolSiblings] = useState('');
  const [newMemo, setNewMemo] = useState('');

  // Bulk Grid Edit (전체 명렬표 한꺼번에 입력·편집) state
  interface BulkGridRowDraft {
    key: string;
    number: string;
    name: string;
    gender: '남' | '여' | '';
    birthDate: string;
    attendance: AttendanceStatus;
    guardians: StudentGuardian[];
    studentPhone: string;
    address: string;
    allergiesText: string;
    schoolSiblings: string;
    memo: string;
  }
  const [bulkGridEditMode, setBulkGridEditMode] = useState(false);
  const [bulkGridRows, setBulkGridRows] = useState<BulkGridRowDraft[]>([]);

  // Bulk roster paste state
  const [bulkText, setBulkText] = useState('');
  const [bulkMode, setBulkMode] = useState<'append' | 'replace'>('replace');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Student notes state
  const [noteCategoryFilter, setNoteCategoryFilter] = useState<'전체' | StudentNoteCategory>('전체');
  const [noteStudentName, setNoteStudentName] = useState('');
  const [noteCategory, setNoteCategory] = useState<StudentNoteCategory>('출결·상담');
  const [noteContent, setNoteContent] = useState('');

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => {
      setFeedbackMsg((cur) => (cur === msg ? null : cur));
    }, 3000);
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcodeInput.trim()) {
      setUnlockError('암호를 입력해 주세요.');
      return;
    }
    setVerifying(true);
    setUnlockError(null);
    try {
      const ok = await verifyStudentMenuPasscode(passcodeInput.trim());
      if (ok) {
        setPasscodeInput('');
        onUnlock();
      } else {
        setUnlockError('학생 관리 메뉴 암호가 일치하지 않습니다.');
      }
    } finally {
      setVerifying(false);
    }
  };

  const attendanceCounts = useMemo(() => {
    const counts: Record<AttendanceStatus, number> = { 출석: 0, 결석: 0, 지각: 0, 조퇴: 0 };
    students.forEach((s) => {
      counts[s.attendance] = (counts[s.attendance] || 0) + 1;
    });
    return counts;
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...students]
      .sort((a, b) => a.number - b.number)
      .filter((s) => {
        if (!q) return true;
        const guardians = getStudentGuardians(s);
        return (
          s.name.toLowerCase().includes(q) ||
          String(s.number).includes(q) ||
          (s.birthDate || '').toLowerCase().includes(q) ||
          (s.address || '').toLowerCase().includes(q) ||
          (s.schoolSiblings || '').toLowerCase().includes(q) ||
          (s.memo || '').toLowerCase().includes(q) ||
          guardians.some(
            (g) => g.name.toLowerCase().includes(q) || g.phone.toLowerCase().includes(q)
          ) ||
          (s.studentPhone || '').includes(q)
        );
      });
  }, [students, searchQuery]);

  const bulkParsedResult = useMemo(
    () => parseRosterTable(bulkText, bulkMode === 'replace' ? 1 : nextStudentNumber),
    [bulkText, bulkMode, nextStudentNumber]
  );
  const bulkPreviewList = bulkParsedResult.students;

  // Enter full-table batch edit mode (loads all existing students, or 5 blank rows if empty)
  const enterBulkGridEdit = (appendGuardianForStudentNumber?: number) => {
    const sorted = [...students].sort((a, b) => a.number - b.number);
    if (sorted.length > 0) {
      setBulkGridRows(
        sorted.map((s, idx) => {
          const existingGuardians = getStudentGuardians(s).map((g) => ({ ...g }));
          let draftGuardians =
            existingGuardians.length > 0 ? existingGuardians : [{ name: '', phone: '' }];
          if (
            appendGuardianForStudentNumber !== undefined &&
            s.number === appendGuardianForStudentNumber &&
            existingGuardians.length > 0 &&
            existingGuardians.length < MAX_GUARDIANS_PER_STUDENT
          ) {
            draftGuardians = [...existingGuardians, { name: '', phone: '' }];
          }
          return {
            key: `row-${s.number}-${idx}-${Date.now()}`,
            number: String(s.number),
            name: s.name,
            gender: s.gender ?? '',
            birthDate: s.birthDate ?? '',
            attendance: s.attendance,
            guardians: draftGuardians,
            studentPhone: s.studentPhone ?? '',
            address: s.address ?? '',
            allergiesText: s.allergies.join(', '),
            schoolSiblings: s.schoolSiblings ?? '',
            memo: s.memo ?? '',
          };
        })
      );
    } else {
      setBulkGridRows(
        Array.from({ length: 5 }, (_, idx) => ({
          key: `blank-${idx}-${Date.now()}`,
          number: String(idx + 1),
          name: '',
          gender: '',
          birthDate: '',
          attendance: '출석',
          guardians: [{ name: '', phone: '' }],
          studentPhone: '',
          address: '',
          allergiesText: '',
          schoolSiblings: '',
          memo: '',
        }))
      );
    }
    setActiveSubTab('roster');
    setBulkGridEditMode(true);
  };

  const addBulkGridRows = (count: number) => {
    setBulkGridRows((prev) => {
      const maxNum = prev.reduce((m, r) => Math.max(m, parseInt(r.number, 10) || 0), 0);
      const additions: BulkGridRowDraft[] = Array.from({ length: count }, (_, idx) => ({
        key: `add-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        number: String(maxNum + idx + 1),
        name: '',
        gender: '',
        birthDate: '',
        attendance: '출석',
        guardians: [{ name: '', phone: '' }],
        studentPhone: '',
        address: '',
        allergiesText: '',
        schoolSiblings: '',
        memo: '',
      }));
      return [...prev, ...additions];
    });
  };

  const updateBulkGridRow = (key: string, patch: Partial<BulkGridRowDraft>) => {
    setBulkGridRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const updateBulkGridGuardian = (
    key: string,
    guardianIdx: number,
    field: keyof StudentGuardian,
    value: string
  ) => {
    setBulkGridRows((prev) =>
      prev.map((r) => {
        if (r.key !== key) return r;
        const nextGuardians = r.guardians.map((g, idx) =>
          idx === guardianIdx ? { ...g, [field]: value } : g
        );
        return { ...r, guardians: nextGuardians };
      })
    );
  };

  const addBulkGridGuardian = (key: string) => {
    setBulkGridRows((prev) =>
      prev.map((r) => {
        if (r.key !== key || r.guardians.length >= MAX_GUARDIANS_PER_STUDENT) return r;
        return { ...r, guardians: [...r.guardians, { name: '', phone: '' }] };
      })
    );
  };

  const removeBulkGridGuardian = (key: string, guardianIdx: number) => {
    setBulkGridRows((prev) =>
      prev.map((r) => {
        if (r.key !== key) return r;
        const filtered = r.guardians.filter((_, idx) => idx !== guardianIdx);
        return {
          ...r,
          guardians: filtered.length > 0 ? filtered : [{ name: '', phone: '' }],
        };
      })
    );
  };

  const removeBulkGridRow = (key: string) => {
    setBulkGridRows((prev) => prev.filter((r) => r.key !== key));
  };

  const commitBulkGridEdit = () => {
    const validRows = bulkGridRows.filter((r) => r.name.trim().length > 0);
    const usedNumbers = new Set<number>();
    let fallbackNum = 1;
    const nextStudents: Student[] = validRows
      .map((r) => {
        let parsedNum = parseInt(r.number, 10);
        if (Number.isNaN(parsedNum) || parsedNum < 1 || usedNumbers.has(parsedNum)) {
          while (usedNumbers.has(fallbackNum)) fallbackNum++;
          parsedNum = fallbackNum++;
        }
        usedNumbers.add(parsedNum);
        const guardians = normalizeGuardians(r.guardians);
        return {
          number: parsedNum,
          name: r.name.trim(),
          gender: r.gender,
          birthDate: r.birthDate.trim() || undefined,
          attendance: r.attendance,
          allergies: parseAllergyNumbers(r.allergiesText),
          parentName: guardians[0]?.name || undefined,
          parentPhone: guardians[0]?.phone || undefined,
          guardians,
          studentPhone: r.studentPhone.trim() || undefined,
          address: r.address.trim() || undefined,
          schoolSiblings: r.schoolSiblings.trim() || undefined,
          memo: r.memo.trim() || undefined,
        };
      })
      .sort((a, b) => a.number - b.number);

    onSaveRoster(nextStudents);
    setBulkGridEditMode(false);
    showToast(`전체 명렬표 ${nextStudents.length}명이 한꺼번에 저장되었습니다.`);
  };

  const handleAddSingleStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) return;

    const targetNum =
      newNumber.trim() && !Number.isNaN(parseInt(newNumber, 10))
        ? Math.max(1, parseInt(newNumber, 10))
        : nextStudentNumber;

    const guardians = normalizeGuardians(newGuardians);
    const created: Student = {
      number: targetNum,
      name: trimmedName,
      gender: newGender,
      birthDate: newBirthDate.trim() || undefined,
      attendance: '출석',
      allergies: parseAllergyNumbers(newAllergies),
      parentName: guardians[0]?.name || undefined,
      parentPhone: guardians[0]?.phone || undefined,
      guardians,
      studentPhone: newStudentPhone.trim() || undefined,
      address: newAddress.trim() || undefined,
      schoolSiblings: newSchoolSiblings.trim() || undefined,
      memo: newMemo.trim() || undefined,
    };

    const existingWithoutSameNum = students.filter((s) => s.number !== targetNum);
    const nextList = [...existingWithoutSameNum, created].sort((a, b) => a.number - b.number);
    onSaveRoster(nextList);

    setNewNumber('');
    setNewName('');
    setNewBirthDate('');
    setNewStudentPhone('');
    setNewAddress('');
    setNewGuardians([{ name: '', phone: '' }]);
    setNewAllergies('');
    setNewSchoolSiblings('');
    setNewMemo('');
    showToast(`${targetNum}번 ${trimmedName} 학생이 명렬표에 등록되었습니다.`);
  };

  const handleApplyBulkRoster = () => {
    if (bulkPreviewList.length === 0) return;
    if (bulkMode === 'replace') {
      onSaveRoster(bulkPreviewList.sort((a, b) => a.number - b.number));
      showToast(`명렬표 ${bulkPreviewList.length}명을 새로 덮어썼습니다.`);
    } else {
      const mapByNum = new Map<number, Student>();
      students.forEach((s) => mapByNum.set(s.number, s));
      let fallbackNum = nextStudentNumber;
      bulkPreviewList.forEach((item) => {
        const num = mapByNum.has(item.number) ? fallbackNum++ : item.number;
        mapByNum.set(num, { ...item, number: num });
      });
      const merged = Array.from(mapByNum.values()).sort((a, b) => a.number - b.number);
      onSaveRoster(merged);
      showToast(`학생 ${bulkPreviewList.length}명이 명렬표에 일괄 추가되었습니다.`);
    }
    setBulkText('');
    setActiveSubTab('roster');
  };

  const handleRenumberByNameOrder = () => {
    if (students.length === 0) return;
    const sorted = [...students]
      .sort((a, b) => a.name.localeCompare(b.name, 'ko-KR'))
      .map((s, idx) => ({ ...s, number: idx + 1 }));
    onSaveRoster(sorted);
    showToast('가나다순으로 1번부터 출석번호를 자동 재정렬했습니다.');
  };

  const ROSTER_TEMPLATE_HEADERS = [
    '번호',
    '성명',
    '성별',
    '생년월일',
    '보호자명',
    '보호자연락처',
    '추가보호자',
    '학생연락처',
    '주소',
    '알레르기번호',
    '본교형제자매',
    '비고(1인1역)',
  ];

  const ROSTER_TEMPLATE_SAMPLE_ROWS = [
    [
      '1',
      '홍길동',
      '남',
      '2015-03-12',
      '홍부모',
      '010-1234-5678',
      '김어머니:010-2345-6789',
      '010-3456-7890',
      '중앙로 123, 101동 502호',
      '1, 2',
      '3-2 홍길순',
      '학급문고 담당',
    ],
    [
      '2',
      '김영희',
      '여',
      '2015-08-21',
      '김아버지',
      '010-4567-8901',
      '',
      '',
      '',
      '',
      '',
      '급식도우미',
    ],
  ];

  const escapeCsvCell = (value: string) => {
    if (/[",\r\n]/.test(value)) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadExcelTemplate = () => {
    const wb = XLSX.utils.book_new();
    const rosterSheet = XLSX.utils.aoa_to_sheet([
      ROSTER_TEMPLATE_HEADERS,
      ...ROSTER_TEMPLATE_SAMPLE_ROWS,
    ]);
    rosterSheet['!cols'] = [
      { wch: 7 },
      { wch: 12 },
      { wch: 7 },
      { wch: 13 },
      { wch: 12 },
      { wch: 16 },
      { wch: 24 },
      { wch: 16 },
      { wch: 28 },
      { wch: 14 },
      { wch: 16 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, rosterSheet, '학생명렬표');

    const guideRows: string[][] = [
      ['항목명', '입력 형식 및 안내'],
      ['번호', '숫자 (예: 1, 2, 3) — 비워두면 자동 부여'],
      ['성명', '필수 입력 (예: 홍길동)'],
      ['성별', '남 또는 여'],
      ['생년월일', 'YYYY-MM-DD 형식 권장 (예: 2015-03-12)'],
      ['보호자명', '주 보호자 성명 또는 관계 (예: 홍부모)'],
      ['보호자연락처', '010-0000-0000 형식'],
      ['추가보호자', '여러 명일 때 / 로 구분 (예: 김어머니:010-2345-6789 / 조모:010-9999-0000)'],
      ['학생연락처', '학생 휴대전화 번호 (선택)'],
      ['주소', '거주지 주소 (선택)'],
      ['알레르기번호', '1~19번 숫자를 쉼표(,)로 구분 (예: 1, 2, 5)'],
      ['본교형제자매', '학년-반 이름 형식 권장 (예: 3-2 홍길순)'],
      ['비고(1인1역)', '1인 1역, 특기, 기타 참고사항'],
      ['', ''],
      ['급식 알레르기 번호 안내', ''],
      ...Object.entries(ALLERGEN_MAP).map(([code, label]) => [`${code}번`, label]),
    ];
    const guideSheet = XLSX.utils.aoa_to_sheet(guideRows);
    guideSheet['!cols'] = [{ wch: 20 }, { wch: 62 }];
    XLSX.utils.book_append_sheet(wb, guideSheet, '작성안내');

    const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerBlobDownload(blob, `${grade}학년_${classNm}반_학생명렬표_업로드서식.xlsx`);
    showToast('명렬표 엑셀(.xlsx) 업로드 서식을 다운로드했습니다. 예시 행을 수정해 업로드해 주세요.');
  };

  const handleDownloadCsvTemplate = () => {
    const csvLines = [ROSTER_TEMPLATE_HEADERS, ...ROSTER_TEMPLATE_SAMPLE_ROWS].map((row) =>
      row.map(escapeCsvCell).join(',')
    );
    const csvContent = '\uFEFF' + csvLines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, `${grade}학년_${classNm}반_학생명렬표_업로드서식.csv`);
    showToast('명렬표 CSV(.csv) 업로드 서식을 다운로드했습니다. 예시 행을 수정해 업로드해 주세요.');
  };

  const handleExportCsv = () => {
    const rows = [...students]
      .sort((a, b) => a.number - b.number)
      .map((s) => {
        const guardians = getStudentGuardians(s);
        const primary = guardians[0];
        const extras = guardians
          .slice(1)
          .map((g) => [g.name, g.phone].filter(Boolean).join(':'))
          .join(' / ');
        return [
          String(s.number),
          s.name,
          s.gender || '',
          s.birthDate || '',
          primary?.name || '',
          primary?.phone || '',
          extras,
          s.studentPhone || '',
          s.address || '',
          s.allergies.join('/'),
          s.schoolSiblings || '',
          s.memo || '',
        ];
      });
    const csvContent =
      '\uFEFF' +
      [
        ROSTER_TEMPLATE_HEADERS.map(escapeCsvCell).join(','),
        ...rows.map((r) => r.map(escapeCsvCell).join(',')),
      ].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, `${grade}학년_${classNm}반_학생명렬표.csv`);
  };

  const handleImportRosterFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lowerName = file.name.toLowerCase();

    const applyLoadedText = (text: string, label: string) => {
      const trimmed = text.replace(/^\uFEFF/, '').trim();
      if (!trimmed) {
        showToast('파일에서 읽을 수 있는 학생 명렬표 데이터가 없습니다.');
        return;
      }
      const preview = parseRosterTable(trimmed, 1);
      setBulkText(trimmed);
      setBulkMode('replace');
      setBulkGridEditMode(false);
      setActiveSubTab('bulk');
      const classLabel =
        preview.detectedGrade && preview.detectedClass
          ? ` (${preview.detectedGrade}학년 ${preview.detectedClass}반 · ${preview.students.length}명)`
          : ` (${preview.students.length}명 인식)`;
      showToast(`${label} 불러오기 완료${classLabel}. 미리보기 확인 후 반영하기를 눌러주세요.`);
    };

    const reader = new FileReader();
    reader.onload = () => {
      const buf = reader.result;
      if (!(buf instanceof ArrayBuffer)) return;

      if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
        try {
          const wb = XLSX.read(buf, { type: 'array' });
          const firstSheetName = wb.SheetNames[0];
          const sheet = wb.Sheets[firstSheetName];
          if (!sheet) {
            showToast('엑셀 시트를 읽지 못했습니다.');
            return;
          }
          const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
          const tsvText = rows
            .map((row) =>
              Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()).join('\t') : ''
            )
            .filter((line) => line.replace(/\t/g, '').trim().length > 0)
            .join('\n');
          applyLoadedText(tsvText, '나이스 엑셀 파일');
        } catch {
          showToast('엑셀 파일 형식을 읽는 중 오류가 발생했습니다. CSV 또는 xlsx 파일을 확인해 주세요.');
        }
        return;
      }

      // CSV / TXT with UTF-8 + EUC-KR fallback (for Korean Windows NEIS downloads)
      let decoded = new TextDecoder('utf-8', { fatal: false }).decode(buf);
      if (decoded.includes('\uFFFD')) {
        try {
          decoded = new TextDecoder('euc-kr').decode(buf);
        } catch {
          // Keep utf-8 result if euc-kr unavailable
        }
      }
      applyLoadedText(decoded, '나이스 CSV 파일');
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleAddNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    const chosenName = noteStudentName.trim() || students[0]?.name || '학생';
    const found = students.find((s) => s.name === chosenName);
    onAddStudentNote({
      studentName: chosenName,
      studentNumber: found?.number ?? 0,
      category: noteCategory,
      content: noteContent.trim(),
      timeLabel: new Date().toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
    });
    setNoteContent('');
    showToast(`${chosenName} 학생 기록이 저장되었습니다.`);
  };

  const filteredNotes = useMemo(() => {
    if (noteCategoryFilter === '전체') return studentNotes;
    return studentNotes.filter((n) => n.category === noteCategoryFilter);
  }, [studentNotes, noteCategoryFilter]);

  // 1. If Password Lock is enabled in Settings and currently locked, render Password Gate
  if (lockEnabled && !isUnlocked) {
    return (
      <div className="min-h-[420px] flex items-center justify-center py-10">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-600 dark:text-blue-300 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                학생 관리 · 명렬표 암호 잠금 중
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                학생 명렬표 및 개인 연락처·특이사항 보호를 위해 암호가 설정되어 있습니다.
              </p>
            </div>
          </div>

          <form onSubmit={handleUnlockSubmit} className="space-y-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                학생 관리 메뉴 암호 입력
              </label>
              <input
                type="password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder={
                  passcodeStatus.initialized
                    ? '설정하신 학생 관리 암호 입력'
                    : '초기 암호 입력 (초기값: 1234)'
                }
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              />
              {!passcodeStatus.initialized && (
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  아직 개별 암호를 지정하지 않은 경우 초기 암호는 <span className="font-mono font-semibold">1234</span>입니다.
                </p>
              )}
            </div>

            {unlockError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {unlockError}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={verifying}
                className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {verifying ? '확인 중...' : '잠금 해제'}
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="py-2.5 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                설정에서 암호 관리
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Summary Banner & Sub-navigation */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {schoolName && schoolName !== '학교를 선택하세요' ? `${schoolName} ` : ''}
                  {grade}학년 {classNm}반 학생 명렬표 (명령표) · 학생 관리
                </h2>
                <span className="text-xs font-mono tabular-nums text-blue-600 dark:text-blue-400 font-semibold">
                  재적 {students.length}명
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                학생 명렬표 개별·일괄 입력, 연락처·알레르기·1인1역 관리 및 일일 출결·특이사항을 한곳에서 관리합니다.
              </p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2 shrink-0">
            {lockEnabled ? (
              <button
                type="button"
                onClick={onLock}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                <Lock className="w-3.5 h-3.5" />
                학생 관리 즉시 잠금
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                설정에서 메뉴 암호 걸기
              </button>
            )}
          </div>
        </div>

        {/* Attendance Quick Metrics + Sub-tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90">
            <button
              type="button"
              onClick={() => setActiveSubTab('roster')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeSubTab === 'roster'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              학생 명렬표 관리 ({students.length}명)
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('bulk')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeSubTab === 'bulk'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              명렬표 일괄 입력 · 엑셀 붙여넣기
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('notes')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeSubTab === 'notes'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              학생 특이사항 · 상담 기록 ({studentNotes.length}건)
            </button>
          </div>

          {activeSubTab === 'notes' && (
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                출석 {attendanceCounts.출석}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-rose-700 dark:text-rose-400 font-semibold">
                결석 {attendanceCounts.결석}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-amber-700 dark:text-amber-400 font-semibold">
                지각 {attendanceCounts.지각}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-slate-700 dark:text-slate-300 font-semibold">
                조퇴 {attendanceCounts.조퇴}
              </span>
            </div>
          )}
        </div>

        {feedbackMsg && (
          <div className="px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-800 dark:text-blue-200">
            {feedbackMsg}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv,.txt"
          onChange={handleImportRosterFile}
          className="hidden"
        />
      </div>

      {/* TAB 1: 학생 명렬표 (명령표) 입력 및 테이블 관리 */}
      {activeSubTab === 'roster' && (
        <div className="space-y-4">
          {/* Quick Single Student Entry Bar (hidden during full-table batch edit) */}
          {!bulkGridEditMode && (
            <form
              onSubmit={handleAddSingleStudent}
              className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-2xs space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                  <UserPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>개별 학생 명렬표 입력</span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => enterBulkGridEdit()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    전체 표 한꺼번에 입력·편집
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('bulk')}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    나이스 파일·엑셀 붙여넣기 →
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-12 gap-2">
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={newNumber}
                  onChange={(e) => setNewNumber(e.target.value)}
                  placeholder={`번호 (${nextStudentNumber})`}
                  className="col-span-1 sm:col-span-1 lg:col-span-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="학생 성명 (필수)"
                  className="col-span-1 sm:col-span-2 lg:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
                <select
                  value={newGender}
                  onChange={(e) => setNewGender(e.target.value as '남' | '여' | '')}
                  className="col-span-1 sm:col-span-1 lg:col-span-1 px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="">성별</option>
                  <option value="남">남</option>
                  <option value="여">여</option>
                </select>
                <input
                  type="text"
                  value={newBirthDate}
                  onChange={(e) => setNewBirthDate(e.target.value)}
                  placeholder="생년월일 (예: 2015-03-12)"
                  className="col-span-1 sm:col-span-2 lg:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={newStudentPhone}
                  onChange={(e) => setNewStudentPhone(e.target.value)}
                  placeholder="학생 연락처 (010-...)"
                  className="col-span-1 sm:col-span-2 lg:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="주소"
                  className="col-span-1 sm:col-span-4 lg:col-span-4 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={newAllergies}
                  onChange={(e) => setNewAllergies(e.target.value)}
                  placeholder="알레르기 번호 (예: 1, 2, 5)"
                  className="col-span-1 sm:col-span-2 lg:col-span-3 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={newSchoolSiblings}
                  onChange={(e) => setNewSchoolSiblings(e.target.value)}
                  placeholder="본교 형제자매 (예: 3-2 김민수)"
                  className="col-span-1 sm:col-span-2 lg:col-span-4 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={newMemo}
                  onChange={(e) => setNewMemo(e.target.value)}
                  placeholder="1인 1역 · 특기 · 비고"
                  className="col-span-2 sm:col-span-2 lg:col-span-5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Guardians & Submit Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  {newGuardians.map((g, idx) => (
                    <div
                      key={`new-guardian-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                    >
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        보호자{idx + 1}
                      </span>
                      <input
                        type="text"
                        value={g.name}
                        onChange={(e) =>
                          setNewGuardians((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item
                            )
                          )
                        }
                        placeholder="성명/관계"
                        className="w-24 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        value={g.phone}
                        onChange={(e) =>
                          setNewGuardians((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, phone: e.target.value } : item
                            )
                          )
                        }
                        placeholder="010-0000-0000"
                        className="w-32 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs text-slate-900 dark:text-slate-100"
                      />
                      {newGuardians.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setNewGuardians((prev) => prev.filter((_, i) => i !== idx))
                          }
                          title="보호자 항목 삭제"
                          className="p-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {newGuardians.length < MAX_GUARDIANS_PER_STUDENT && (
                    <button
                      type="button"
                      onClick={() =>
                        setNewGuardians((prev) => [...prev, { name: '', phone: '' }])
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50/70 dark:hover:bg-blue-950/40 transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      보호자 추가 ({newGuardians.length}/{MAX_GUARDIANS_PER_STUDENT})
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  학생 추가
                </button>
              </div>
            </form>
          )}

          {/* Roster Table Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">
            {bulkGridEditMode ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                      <Table2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>전체 명렬표 일괄 입력 · 편집 모드</span>
                      <span className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400">
                        (입력됨 {bulkGridRows.filter((r) => r.name.trim().length > 0).length}명 / 총 {bulkGridRows.length}행)
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      모든 학생 정보를 표에서 한꺼번에 입력·수정한 뒤 &apos;전체 저장&apos;을 누르세요. 성명이 비어 있는 행은 저장 시 자동 제외됩니다.
                    </p>
                  </div>

                  <div className="flex items-center flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => addBulkGridRows(1)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      1행 추가
                    </button>
                    <button
                      type="button"
                      onClick={() => addBulkGridRows(5)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      5행 추가
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkGridEditMode(false)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      편집 취소
                    </button>
                    <button
                      type="button"
                      onClick={commitBulkGridEdit}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                    >
                      <Save className="w-3.5 h-3.5" />
                      전체 저장 ({bulkGridRows.filter((r) => r.name.trim().length > 0).length}명)
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto widget-scroll">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2 px-1.5 w-12 whitespace-nowrap">번호</th>
                        <th className="py-2 px-1.5 w-20 whitespace-nowrap">성명 *</th>
                        <th className="py-2 px-1.5 w-14 whitespace-nowrap">성별</th>
                        <th className="py-2 px-1.5 w-28 whitespace-nowrap">생년월일</th>
                        <th className="py-2 px-1.5 min-w-[250px] whitespace-nowrap">보호자 · 연락처</th>
                        <th className="py-2 px-1.5 w-32 whitespace-nowrap">학생 연락처</th>
                        <th className="py-2 px-1.5 min-w-[150px] whitespace-nowrap">주소</th>
                        <th className="py-2 px-1.5 w-24 whitespace-nowrap">급식 알레르기</th>
                        <th className="py-2 px-1.5 w-28 whitespace-nowrap">본교 형제자매</th>
                        <th className="py-2 px-1.5 min-w-[130px] whitespace-nowrap">1인 1역 · 비고</th>
                        <th className="py-2 px-1.5 w-10 text-center whitespace-nowrap">삭제</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {bulkGridRows.map((row) => (
                        <tr
                          key={row.key}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                        >
                          <td className="py-1.5 px-1.5 align-top">
                            <input
                              type="number"
                              min={1}
                              max={99}
                              value={row.number}
                              onChange={(e) =>
                                updateBulkGridRow(row.key, { number: e.target.value })
                              }
                              className="w-12 px-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            />
                          </td>
                          <td className="py-1.5 px-1.5 align-top">
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) =>
                                updateBulkGridRow(row.key, { name: e.target.value })
                              }
                              placeholder="성명"
                              className="w-20 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            />
                          </td>
                          <td className="py-1.5 px-1.5 align-top">
                            <select
                              value={row.gender}
                              onChange={(e) =>
                                updateBulkGridRow(row.key, {
                                  gender: e.target.value as '남' | '여' | '',
                                })
                              }
                              className="w-12 px-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            >
                              <option value="">-</option>
                              <option value="남">남</option>
                              <option value="여">여</option>
                            </select>
                          </td>
                          <td className="py-1.5 px-1.5 align-top">
                            <input
                              type="text"
                              value={row.birthDate}
                              onChange={(e) =>
                                updateBulkGridRow(row.key, { birthDate: e.target.value })
                              }
                              placeholder="2015-03-12"
                              className="w-26 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            />
                          </td>
                          <td className="py-1.5 px-1.5 align-top">
                            <div className="flex items-start gap-1">
                              <div className="space-y-1">
                                {row.guardians.map((g, gIdx) => (
                                  <div key={`${row.key}-g-${gIdx}`} className="flex items-center gap-1">
                                    <input
                                      type="text"
                                      value={g.name}
                                      onChange={(e) =>
                                        updateBulkGridGuardian(row.key, gIdx, 'name', e.target.value)
                                      }
                                      placeholder={gIdx === 0 ? '보호자명' : `보호자${gIdx + 1}`}
                                      className="w-20 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                                    />
                                    <input
                                      type="text"
                                      value={g.phone}
                                      onChange={(e) =>
                                        updateBulkGridGuardian(row.key, gIdx, 'phone', e.target.value)
                                      }
                                      placeholder="010-0000-0000"
                                      className="w-30 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                                    />
                                    {(row.guardians.length > 1 || g.name || g.phone) && (
                                      <button
                                        type="button"
                                        onClick={() => removeBulkGridGuardian(row.key, gIdx)}
                                        title="보호자 삭제"
                                        className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                              {row.guardians.length < MAX_GUARDIANS_PER_STUDENT && (
                                <button
                                  type="button"
                                  onClick={() => addBulkGridGuardian(row.key)}
                                  title="보호자 추가"
                                  aria-label="보호자 추가"
                                  className="mt-0.5 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-300 hover:bg-blue-50/70 dark:hover:bg-blue-950/40 transition-colors shrink-0"
                                >
                                  <UserPlus className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-1.5 px-1.5 align-top">
                            <input
                              type="text"
                              value={row.studentPhone}
                              onChange={(e) =>
                                updateBulkGridRow(row.key, { studentPhone: e.target.value })
                              }
                              placeholder="010-0000-0000"
                              className="w-30 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            />
                          </td>
                          <td className="py-1.5 px-1.5 align-top">
                            <input
                              type="text"
                              value={row.address}
                              onChange={(e) =>
                                updateBulkGridRow(row.key, { address: e.target.value })
                              }
                              placeholder="주소 입력"
                              className="w-full min-w-[140px] px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            />
                          </td>
                          <td className="py-1.5 px-1.5 align-top">
                            <input
                              type="text"
                              value={row.allergiesText}
                              onChange={(e) =>
                                updateBulkGridRow(row.key, { allergiesText: e.target.value })
                              }
                              placeholder="1, 2, 5"
                              className="w-20 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            />
                          </td>
                          <td className="py-1.5 px-1.5 align-top">
                            <input
                              type="text"
                              value={row.schoolSiblings}
                              onChange={(e) =>
                                updateBulkGridRow(row.key, { schoolSiblings: e.target.value })
                              }
                              placeholder="예: 3-2 김민수"
                              className="w-28 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            />
                          </td>
                          <td className="py-1.5 px-1.5 align-top">
                            <input
                              type="text"
                              value={row.memo}
                              onChange={(e) =>
                                updateBulkGridRow(row.key, { memo: e.target.value })
                              }
                              placeholder="1인 1역, 비고"
                              className="w-full min-w-[130px] px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-center align-top">
                            <button
                              type="button"
                              onClick={() => removeBulkGridRow(row.key)}
                              title="행 삭제"
                              className="mt-0.5 p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => addBulkGridRows(1)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      1행 추가
                    </button>
                    <button
                      type="button"
                      onClick={() => addBulkGridRows(5)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      5행 추가
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBulkGridEditMode(false)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      편집 취소
                    </button>
                    <button
                      type="button"
                      onClick={commitBulkGridEdit}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                    >
                      <Save className="w-3.5 h-3.5" />
                      전체 저장 ({bulkGridRows.filter((r) => r.name.trim().length > 0).length}명)
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center flex-wrap gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="번호·이름·생년월일·연락처·주소·형제·비고 검색"
                        className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 w-72"
                      />
                    </div>
                  </div>

                  <div className="flex items-center flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => enterBulkGridEdit()}
                      title="명렬표 전체를 표에서 한꺼번에 입력하거나 수정합니다"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                    >
                      <Table2 className="w-3.5 h-3.5" />
                      전체 일괄 편집
                    </button>

                    <button
                      type="button"
                      onClick={handleRenumberByNameOrder}
                      disabled={students.length === 0}
                      title="학생 성명 가나다순으로 1번부터 번호를 다시 매깁니다"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      가나다순 번호 재정렬
                    </button>

                    <button
                      type="button"
                      onClick={handleExportCsv}
                      disabled={students.length === 0}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                    >
                      <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      CSV 내보내기
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title="나이스(NEIS) 또는 서식으로 작성한 엑셀(.xlsx/.xls) · CSV 명렬표 불러오기"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Upload className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      엑셀·CSV 불러오기
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadExcelTemplate}
                      title="업로드용 명렬표 엑셀(.xlsx) 서식 다운로드"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/60 transition-colors"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      서식(엑셀)
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadCsvTemplate}
                      title="업로드용 명렬표 CSV(.csv) 서식 다운로드"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      서식(CSV)
                    </button>

                    {students.length > 0 && (
                      confirmClearAll ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onSaveRoster([]);
                              setConfirmClearAll(false);
                              showToast('학생 명렬표가 전체 초기화되었습니다.');
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                          >
                            초기화 확인
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearAll(false)}
                            className="px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-500"
                          >
                            취소
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmClearAll(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          전체 초기화
                        </button>
                      )
                    )}
                  </div>
                </div>

                {filteredStudents.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      {students.length === 0
                        ? '등록된 학생 명렬표가 없습니다.'
                        : '검색 조건에 맞는 학생이 없습니다.'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      &apos;전체 일괄 편집&apos; 버튼으로 표에 바로 입력하거나, &apos;엑셀·CSV 불러오기&apos;로 나이스 명렬표를 한 번에 등록해 보세요.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto widget-scroll">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-2 w-11 whitespace-nowrap">번호</th>
                          <th className="py-2.5 px-2 w-16 whitespace-nowrap">성명</th>
                          <th className="py-2.5 px-1.5 w-10 text-center whitespace-nowrap">성별</th>
                          <th className="py-2.5 px-2 w-24 whitespace-nowrap">생년월일</th>
                          <th className="py-2.5 px-2 min-w-[200px] whitespace-nowrap">보호자 · 연락처</th>
                          <th className="py-2.5 px-2 w-28 whitespace-nowrap">학생 연락처</th>
                          <th className="py-2.5 px-2 min-w-[140px] whitespace-nowrap">주소</th>
                          <th className="py-2.5 px-2 w-24 whitespace-nowrap">급식 알레르기</th>
                          <th className="py-2.5 px-2 min-w-[96px] whitespace-nowrap">본교 형제자매</th>
                          <th className="py-2.5 px-2 min-w-[130px] whitespace-nowrap">1인 1역 · 비고</th>
                          <th className="py-2.5 px-1.5 w-11 text-center whitespace-nowrap">관리</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {filteredStudents.map((st) => {
                          const guardians = getStudentGuardians(st);
                          return (
                            <tr
                              key={st.number}
                              className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              <td className="py-2.5 px-2 font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300 align-top whitespace-nowrap">
                                {st.number}번
                              </td>

                              <td className="py-2.5 px-2 font-semibold text-slate-900 dark:text-slate-100 align-top whitespace-nowrap">
                                {st.name}
                              </td>

                              <td className="py-2.5 px-1.5 text-center text-slate-600 dark:text-slate-300 align-top whitespace-nowrap">
                                {st.gender || '-'}
                              </td>

                              <td className="py-2.5 px-2 font-mono tabular-nums text-slate-600 dark:text-slate-300 align-top whitespace-nowrap">
                                {st.birthDate || '-'}
                              </td>

                              <td className="py-2.5 px-2 align-top">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="space-y-0.5 min-w-0">
                                    {guardians.length > 0 ? (
                                      guardians.map((g, gIdx) => (
                                        <div
                                          key={`view-${st.number}-g-${gIdx}`}
                                          className="flex items-center gap-2 text-xs whitespace-nowrap"
                                        >
                                          {g.name && (
                                            <span className="font-medium text-slate-800 dark:text-slate-100">
                                              {g.name}
                                            </span>
                                          )}
                                          {g.phone && (
                                            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                              {g.phone}
                                            </span>
                                          )}
                                        </div>
                                      ))
                                    ) : (
                                      <span className="text-slate-400">-</span>
                                    )}
                                  </div>
                                  {guardians.length < MAX_GUARDIANS_PER_STUDENT && (
                                    <button
                                      type="button"
                                      onClick={() => enterBulkGridEdit(st.number)}
                                      title="보호자 추가"
                                      aria-label="보호자 추가"
                                      className="p-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-300 hover:bg-blue-50/70 dark:hover:bg-blue-950/40 transition-colors shrink-0"
                                    >
                                      <UserPlus className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>

                              <td className="py-2.5 px-2 font-mono tabular-nums text-slate-600 dark:text-slate-300 align-top whitespace-nowrap">
                                {st.studentPhone || '-'}
                              </td>

                              <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300 align-top min-w-[140px] max-w-[210px] break-keep">
                                {st.address || '-'}
                              </td>

                              <td className="py-2.5 px-2 align-top max-w-[104px]">
                                {st.allergies.length > 0 ? (
                                  <span
                                    title={st.allergies
                                      .map((c) => `${c}.${ALLERGEN_MAP[c] || ''}`)
                                      .join(', ')}
                                    className="font-mono tabular-nums text-[11px] text-amber-700 dark:text-amber-300 font-medium break-keep"
                                  >
                                    {st.allergies
                                      .map((c) => `${c}(${ALLERGEN_MAP[c] || ''})`)
                                      .join(', ')}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>

                              <td className="py-2.5 px-2 text-slate-700 dark:text-slate-200 align-top min-w-[96px] break-keep">
                                {st.schoolSiblings || '-'}
                              </td>

                              <td className="py-2.5 px-2 text-slate-700 dark:text-slate-200 align-top min-w-[130px]">
                                {st.memo || '-'}
                              </td>

                              <td className="py-2.5 px-1.5 text-center whitespace-nowrap align-top">
                                <button
                                  type="button"
                                  onClick={() => onDeleteStudent(st.number)}
                                  title="학생 삭제"
                                  className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
              </div>
            )}
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: 학생 명렬표 (명령표) 일괄 입력 · 엑셀 붙여넣기 */}
      {activeSubTab === 'bulk' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                학생 명렬표 일괄 입력 · 나이스(NEIS) 엑셀/CSV 불러오기
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                나이스에서 내려받은 학생명렬표 파일(.xlsx, .xls, .csv)을 불러오거나 엑셀·한글 표를 붙여넣으면 학년·반·번호·성명·성별(남성/여성)·비고를 자동 인식합니다.
              </p>
            </div>

            <div className="flex items-center flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadExcelTemplate}
                title="업로드용 명렬표 엑셀(.xlsx) 서식 및 작성안내 다운로드"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/70 text-xs font-semibold transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                엑셀 서식 (.xlsx)
              </button>

              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                title="업로드용 명렬표 CSV(.csv) 서식 다운로드"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                CSV 서식 (.csv)
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                나이스·서식 엑셀·CSV 불러오기
              </button>

              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setBulkMode('append')}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                    bulkMode === 'append'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  기존 명단에 추가
                </button>
                <button
                  type="button"
                  onClick={() => setBulkMode('replace')}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                    bulkMode === 'replace'
                      ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  새 명렬표로 전체 덮어쓰기
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                나이스·엑셀 명렬표 텍스트 붙여넣기
              </label>
              <textarea
                rows={10}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`예시 1 (나이스 학생명렬표 엑셀/CSV 그대로):\n학년,반,번호,성명,성별,비고\n5,1,1,강지윤,여성,\n5,1,4,류종오,남성,\n\n예시 2 (엑셀 복사 붙여넣기 · 이름만 입력):\n1\t김민준\t남\t010-1234-5678\t1,2\t체육도우미`}
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:border-blue-600"
              />
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>나이스 양식(학년·반·번호·성명·성별·비고), 여성/남성, 알레르기·연락처 자동 분류</span>
                <button
                  type="button"
                  onClick={() => setBulkText('')}
                  className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  입력 지우기
                </button>
              </div>
            </div>

            <div className="space-y-2 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    인식된 명렬표 미리보기 ({bulkPreviewList.length}명)
                  </span>
                  {bulkParsedResult.detectedGrade && bulkParsedResult.detectedClass && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                      {bulkParsedResult.detectedGrade}학년 {bulkParsedResult.detectedClass}반 감지
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">
                  {bulkMode === 'replace' ? '전체 덮어쓰기 모드' : '기존 명단에 추가 모드'}
                </span>
              </div>

              <div className="flex-1 min-h-[200px] max-h-[240px] overflow-y-auto widget-scroll rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-2.5">
                {bulkPreviewList.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-4">
                    왼쪽 입력창에 학생 명단을 붙여넣으면 이곳에 번호·이름·성별·연락처 인식 결과가 실시간으로 표시됩니다.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                        <th className="py-1 px-2 whitespace-nowrap">번호</th>
                        <th className="py-1 px-2 whitespace-nowrap">성명</th>
                        <th className="py-1 px-2 whitespace-nowrap">성별</th>
                        <th className="py-1 px-2 whitespace-nowrap">생년월일</th>
                        <th className="py-1 px-2 whitespace-nowrap">보호자 · 연락처</th>
                        <th className="py-1 px-2 whitespace-nowrap">주소</th>
                        <th className="py-1 px-2 whitespace-nowrap">알레르기</th>
                        <th className="py-1 px-2 whitespace-nowrap">본교 형제자매</th>
                        <th className="py-1 px-2 whitespace-nowrap">비고</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {bulkPreviewList.map((p, idx) => {
                        const guardians = getStudentGuardians(p);
                        return (
                          <tr key={`${p.number}-${p.name}-${idx}`}>
                            <td className="py-1 px-2 font-mono whitespace-nowrap">{p.number}번</td>
                            <td className="py-1 px-2 font-semibold whitespace-nowrap">{p.name}</td>
                            <td className="py-1 px-2 whitespace-nowrap">{p.gender || '-'}</td>
                            <td className="py-1 px-2 font-mono whitespace-nowrap">{p.birthDate || '-'}</td>
                            <td className="py-1 px-2">
                              {guardians.length > 0 ? (
                                <div className="space-y-0.5">
                                  {guardians.map((g, gIdx) => (
                                    <div key={`prev-${idx}-g-${gIdx}`} className="flex items-center gap-1.5 whitespace-nowrap">
                                      {g.name && <span className="font-medium">{g.name}</span>}
                                      {g.phone && <span className="font-mono">{g.phone}</span>}
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                '-'
                              )}
                            </td>
                            <td className="py-1 px-2 truncate max-w-[120px]">{p.address || '-'}</td>
                            <td className="py-1 px-2 font-mono whitespace-nowrap">
                              {p.allergies.length > 0 ? p.allergies.join(',') : '-'}
                            </td>
                            <td className="py-1 px-2 truncate max-w-[100px]">{p.schoolSiblings || '-'}</td>
                            <td className="py-1 px-2 truncate max-w-[120px]">{p.memo || '-'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('roster')}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={bulkPreviewList.length === 0}
                  onClick={handleApplyBulkRoster}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-40"
                >
                  <Check className="w-3.5 h-3.5" />
                  명렬표 {bulkPreviewList.length}명 반영하기
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: 학생별 특이사항 · 상담 · 보건 기록 */}
      {activeSubTab === 'notes' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-2xs space-y-4">
          <form
            onSubmit={handleAddNoteSubmit}
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 space-y-2.5"
          >
            <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
              새 학생 특이사항 · 상담 · 하교변경 기록 추가
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              {students.length > 0 ? (
                <select
                  value={noteStudentName || students[0]?.name || ''}
                  onChange={(e) => setNoteStudentName(e.target.value)}
                  className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                >
                  {students.map((s) => (
                    <option key={s.number} value={s.name}>
                      {s.number}번 {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={noteStudentName}
                  onChange={(e) => setNoteStudentName(e.target.value)}
                  placeholder="학생 성명"
                  className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                />
              )}

              <select
                value={noteCategory}
                onChange={(e) => setNoteCategory(e.target.value as StudentNoteCategory)}
                className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="출결·상담">출결·상담</option>
                <option value="하교변경">하교변경</option>
                <option value="보건·투약">보건·투약</option>
                <option value="알레르기">알레르기</option>
              </select>

              <input
                type="text"
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="학부모 상담 내용, 투약 의뢰, 방과후 하교 변경 등 기록 입력"
                className="sm:col-span-5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
              />

              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                기록 저장
              </button>
            </div>
          </form>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(['전체', '출결·상담', '하교변경', '보건·투약', '알레르기'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setNoteCategoryFilter(cat)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  noteCategoryFilter === cat
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredNotes.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                등록된 학생 특이사항·상담 기록이 없습니다.
              </p>
            ) : (
              filteredNotes.map((note) => (
                <div
                  key={note.id}
                  className={`py-3 flex items-start justify-between gap-3 ${
                    note.resolved ? 'opacity-50' : ''
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleNoteResolved(note.id)}
                      className="mt-0.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
                    >
                      {note.resolved ? (
                        <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {note.studentNumber > 0 ? `${note.studentNumber}번 ` : ''}
                          {note.studentName}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-semibold text-blue-600 dark:text-blue-400">
                          {note.category}
                        </span>
                        {note.timeLabel && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono tabular-nums text-[11px] text-slate-400">
                              {note.timeLabel}
                            </span>
                          </>
                        )}
                      </div>
                      <p
                        className={`text-xs text-slate-700 dark:text-slate-200 mt-1 leading-relaxed ${
                          note.resolved ? 'line-through' : ''
                        }`}
                      >
                        {note.content}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(note.id)}
                    className="p-1 text-slate-300 hover:text-rose-600 dark:text-slate-600 dark:hover:text-rose-400 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
