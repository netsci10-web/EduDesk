import React, { useMemo, useRef, useState } from 'react';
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
  Search,
  Settings,
  Square,
  Trash2,
  Unlock,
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

function parseBulkRosterLines(rawText: string, startNumber: number): Student[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  // If a single line has comma-separated simple names without tabs (e.g. "김민준, 이서연, 박지호")
  if (
    lines.length === 1 &&
    !lines[0].includes('\t') &&
    lines[0].split(',').length >= 2 &&
    !/\d{2,3}-\d{3,4}-\d{4}/.test(lines[0])
  ) {
    const names = lines[0]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return names.map((name, idx) => ({
      number: startNumber + idx,
      name,
      gender: '',
      attendance: '출석',
      allergies: [],
      parentPhone: '',
      studentPhone: '',
      memo: '',
    }));
  }

  const parsed: Student[] = [];
  let nextAutoNum = startNumber;

  for (const line of lines) {
    // Skip header line if pasted from Excel/CSV
    if (/^(번호|출석번호|학번)\s*[,\t\s]/.test(line)) continue;

    const parts = line.includes('\t')
      ? line.split('\t').map((p) => p.trim())
      : line.includes(',')
      ? line.split(',').map((p) => p.trim())
      : line.split(/\s+/).map((p) => p.trim());

    if (parts.length === 0) continue;

    let idx = 0;
    let num = nextAutoNum;
    if (/^\d{1,3}$/.test(parts[0])) {
      num = parseInt(parts[0], 10);
      idx = 1;
    }

    const name = parts[idx] || '';
    if (!name) continue;
    idx++;

    let gender: '남' | '여' | '' = '';
    let parentPhone = '';
    let studentPhone = '';
    let allergies: number[] = [];
    const memoTokens: string[] = [];

    for (; idx < parts.length; idx++) {
      const token = parts[idx];
      if (!token) continue;
      if (token === '남' || token === '남자' || token === 'M') {
        gender = '남';
      } else if (token === '여' || token === '여자' || token === 'F') {
        gender = '여';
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
      attendance: '출석',
      allergies,
      parentPhone,
      studentPhone,
      memo: memoTokens.join(' '),
    });
    nextAutoNum = Math.max(nextAutoNum, num) + 1;
  }

  return parsed;
}

export const StudentManagementHub: React.FC<StudentManagementHubProps> = ({
  schoolName,
  grade,
  classNm,
  students,
  onSaveRoster,
  onUpdateStudent,
  onDeleteStudent,
  onCycleAttendance,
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
  const [attendanceFilter, setAttendanceFilter] = useState<'전체' | AttendanceStatus>('전체');

  // Single student quick add state
  const nextStudentNumber = useMemo(
    () => students.reduce((max, s) => Math.max(max, s.number), 0) + 1,
    [students]
  );
  const [newNumber, setNewNumber] = useState<string>('');
  const [newName, setNewName] = useState('');
  const [newGender, setNewGender] = useState<'남' | '여' | ''>('');
  const [newParentPhone, setNewParentPhone] = useState('');
  const [newAllergies, setNewAllergies] = useState('');
  const [newMemo, setNewMemo] = useState('');

  // Inline row edit state
  const [editingNumber, setEditingNumber] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<{
    number: number;
    name: string;
    gender: '남' | '여' | '';
    parentPhone: string;
    studentPhone: string;
    allergiesText: string;
    memo: string;
  } | null>(null);

  // Bulk roster paste state
  const [bulkText, setBulkText] = useState('');
  const [bulkMode, setBulkMode] = useState<'append' | 'replace'>('append');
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
        if (attendanceFilter !== '전체' && s.attendance !== attendanceFilter) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          String(s.number).includes(q) ||
          (s.memo || '').toLowerCase().includes(q) ||
          (s.parentPhone || '').includes(q)
        );
      });
  }, [students, searchQuery, attendanceFilter]);

  const bulkPreviewList = useMemo(
    () => parseBulkRosterLines(bulkText, bulkMode === 'replace' ? 1 : nextStudentNumber),
    [bulkText, bulkMode, nextStudentNumber]
  );

  const handleAddSingleStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) return;

    const targetNum =
      newNumber.trim() && !Number.isNaN(parseInt(newNumber, 10))
        ? Math.max(1, parseInt(newNumber, 10))
        : nextStudentNumber;

    const created: Student = {
      number: targetNum,
      name: trimmedName,
      gender: newGender,
      attendance: '출석',
      allergies: parseAllergyNumbers(newAllergies),
      parentPhone: newParentPhone.trim() || undefined,
      memo: newMemo.trim() || undefined,
    };

    const existingWithoutSameNum = students.filter((s) => s.number !== targetNum);
    const nextList = [...existingWithoutSameNum, created].sort((a, b) => a.number - b.number);
    onSaveRoster(nextList);

    setNewNumber('');
    setNewName('');
    setNewParentPhone('');
    setNewAllergies('');
    setNewMemo('');
    showToast(`${targetNum}번 ${trimmedName} 학생이 명렬표에 등록되었습니다.`);
  };

  const startEditRow = (s: Student) => {
    setEditingNumber(s.number);
    setEditDraft({
      number: s.number,
      name: s.name,
      gender: s.gender ?? '',
      parentPhone: s.parentPhone ?? '',
      studentPhone: s.studentPhone ?? '',
      allergiesText: s.allergies.join(', '),
      memo: s.memo ?? '',
    });
  };

  const commitEditRow = (originalNumber: number) => {
    if (!editDraft || !editDraft.name.trim()) return;
    if (editDraft.number === originalNumber) {
      onUpdateStudent(originalNumber, {
        name: editDraft.name.trim(),
        gender: editDraft.gender,
        parentPhone: editDraft.parentPhone.trim() || undefined,
        studentPhone: editDraft.studentPhone.trim() || undefined,
        allergies: parseAllergyNumbers(editDraft.allergiesText),
        memo: editDraft.memo.trim() || undefined,
      });
    } else {
      const targetStudent = students.find((s) => s.number === originalNumber);
      if (targetStudent) {
        const updated: Student = {
          ...targetStudent,
          number: Math.max(1, editDraft.number),
          name: editDraft.name.trim(),
          gender: editDraft.gender,
          parentPhone: editDraft.parentPhone.trim() || undefined,
          studentPhone: editDraft.studentPhone.trim() || undefined,
          allergies: parseAllergyNumbers(editDraft.allergiesText),
          memo: editDraft.memo.trim() || undefined,
        };
        const rest = students.filter(
          (s) => s.number !== originalNumber && s.number !== updated.number
        );
        onSaveRoster([...rest, updated].sort((a, b) => a.number - b.number));
      }
    }
    setEditingNumber(null);
    setEditDraft(null);
    showToast('학생 명렬표 정보가 수정되었습니다.');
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

  const handleExportCsv = () => {
    const header = ['번호', '성명', '성별', '출결', '보호자연락처', '학생연락처', '알레르기에러번호', '비고(1인1역)'];
    const rows = [...students]
      .sort((a, b) => a.number - b.number)
      .map((s) => [
        String(s.number),
        s.name,
        s.gender || '',
        s.attendance,
        s.parentPhone || '',
        s.studentPhone || '',
        s.allergies.join('/'),
        (s.memo || '').replace(/,/g, ' '),
      ]);
    const csvContent =
      '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${grade}학년_${classNm}반_학생명렬표.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (text.trim()) {
        setBulkText(text.trim());
        setActiveSubTab('bulk');
        showToast('CSV 파일 내용을 불러왔습니다. 미리보기 확인 후 적용을 눌러주세요.');
      }
    };
    reader.readAsText(file, 'utf-8');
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
        </div>

        {feedbackMsg && (
          <div className="px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-800 dark:text-blue-200">
            {feedbackMsg}
          </div>
        )}
      </div>

      {/* TAB 1: 학생 명렬표 (명령표) 입력 및 테이블 관리 */}
      {activeSubTab === 'roster' && (
        <div className="space-y-4">
          {/* Quick Single Student Entry Bar */}
          <form
            onSubmit={handleAddSingleStudent}
            className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-2xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                <UserPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>개별 학생 명렬표 입력</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubTab('bulk')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                여러 명 한 번에 붙여넣기 →
              </button>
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
                value={newParentPhone}
                onChange={(e) => setNewParentPhone(e.target.value)}
                placeholder="보호자 연락처 (010-...)"
                className="col-span-1 sm:col-span-2 lg:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={newAllergies}
                onChange={(e) => setNewAllergies(e.target.value)}
                placeholder="알레르기 번호 (예: 1, 2, 5)"
                className="col-span-1 sm:col-span-3 lg:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={newMemo}
                onChange={(e) => setNewMemo(e.target.value)}
                placeholder="1인 1역 · 특기 · 비고"
                className="col-span-1 sm:col-span-2 lg:col-span-3 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="col-span-2 sm:col-span-1 lg:col-span-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                추가
              </button>
            </div>
          </form>

          {/* Roster Table Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center flex-wrap gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="번호·이름·연락처·비고 검색"
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 w-52"
                  />
                </div>

                <div className="flex items-center gap-1">
                  {(['전체', '출석', '결석', '지각', '조퇴'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setAttendanceFilter(st)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                        attendanceFilter === st
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center flex-wrap gap-1.5">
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

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleImportCsvFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Upload className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  CSV 불러오기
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
                  상단 입력창에서 개별 등록하거나 &apos;명렬표 일괄 입력 · 엑셀 붙여넣기&apos; 탭에서 우리 반 명단을 한 번에 등록해 보세요.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto widget-scroll">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-2.5 w-14">번호</th>
                      <th className="py-2.5 px-2.5 w-28">성명</th>
                      <th className="py-2.5 px-2.5 w-16">성별</th>
                      <th className="py-2.5 px-2.5 w-20">오늘 출결</th>
                      <th className="py-2.5 px-2.5 w-36">보호자 연락처</th>
                      <th className="py-2.5 px-2.5 w-36">학생 연락처/생년월일</th>
                      <th className="py-2.5 px-2.5 w-44">급식 알레르기 번호</th>
                      <th className="py-2.5 px-2.5">1인 1역 · 비고</th>
                      <th className="py-2.5 px-2.5 w-24 text-right">관리</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredStudents.map((st) => {
                      const isEditing = editingNumber === st.number && editDraft !== null;
                      return (
                        <tr
                          key={st.number}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2 px-2.5 font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                            {isEditing ? (
                              <input
                                type="number"
                                min={1}
                                max={99}
                                value={editDraft.number}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    number: parseInt(e.target.value, 10) || st.number,
                                  })
                                }
                                className="w-12 px-1.5 py-1 rounded border border-blue-400 bg-white dark:bg-slate-950 font-mono text-xs"
                              />
                            ) : (
                              `${st.number}번`
                            )}
                          </td>

                          <td className="py-2 px-2.5 font-semibold text-slate-900 dark:text-slate-100">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDraft.name}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, name: e.target.value })
                                }
                                className="w-24 px-2 py-1 rounded border border-blue-400 bg-white dark:bg-slate-950 text-xs"
                              />
                            ) : (
                              st.name
                            )}
                          </td>

                          <td className="py-2 px-2.5 text-slate-600 dark:text-slate-300">
                            {isEditing ? (
                              <select
                                value={editDraft.gender}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    gender: e.target.value as '남' | '여' | '',
                                  })
                                }
                                className="px-1.5 py-1 rounded border border-blue-400 bg-white dark:bg-slate-950 text-xs"
                              >
                                <option value="">-</option>
                                <option value="남">남</option>
                                <option value="여">여</option>
                              </select>
                            ) : (
                              st.gender || '-'
                            )}
                          </td>

                          <td className="py-2 px-2.5">
                            <button
                              type="button"
                              onClick={() => onCycleAttendance(st.number)}
                              title="클릭하여 출석 → 결석 → 지각 → 조퇴 전환"
                              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                                st.attendance === '출석'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : st.attendance === '결석'
                                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                  : st.attendance === '지각'
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {st.attendance}
                            </button>
                          </td>

                          <td className="py-2 px-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDraft.parentPhone}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, parentPhone: e.target.value })
                                }
                                placeholder="010-0000-0000"
                                className="w-32 px-2 py-1 rounded border border-blue-400 bg-white dark:bg-slate-950 font-mono text-xs"
                              />
                            ) : (
                              st.parentPhone || '-'
                            )}
                          </td>

                          <td className="py-2 px-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDraft.studentPhone}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, studentPhone: e.target.value })
                                }
                                placeholder="연락처 또는 생년월일"
                                className="w-32 px-2 py-1 rounded border border-blue-400 bg-white dark:bg-slate-950 font-mono text-xs"
                              />
                            ) : (
                              st.studentPhone || st.birthDate || '-'
                            )}
                          </td>

                          <td className="py-2 px-2.5">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDraft.allergiesText}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, allergiesText: e.target.value })
                                }
                                placeholder="예: 1, 2, 5"
                                className="w-36 px-2 py-1 rounded border border-blue-400 bg-white dark:bg-slate-950 font-mono text-xs"
                              />
                            ) : st.allergies.length > 0 ? (
                              <span
                                title={st.allergies
                                  .map((c) => `${c}.${ALLERGEN_MAP[c] || ''}`)
                                  .join(', ')}
                                className="font-mono tabular-nums text-[11px] text-amber-700 dark:text-amber-300 font-medium"
                              >
                                {st.allergies
                                  .map((c) => `${c}(${ALLERGEN_MAP[c] || ''})`)
                                  .join(', ')}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>

                          <td className="py-2 px-2.5 text-slate-700 dark:text-slate-200">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editDraft.memo}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, memo: e.target.value })
                                }
                                placeholder="1인 1역, 상담 메모 등"
                                className="w-full min-w-[120px] px-2 py-1 rounded border border-blue-400 bg-white dark:bg-slate-950 text-xs"
                              />
                            ) : (
                              st.memo || '-'
                            )}
                          </td>

                          <td className="py-2 px-2.5 text-right whitespace-nowrap">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => commitEditRow(st.number)}
                                  className="px-2 py-1 rounded bg-blue-600 text-white text-[11px] font-semibold hover:bg-blue-700"
                                >
                                  저장
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingNumber(null);
                                    setEditDraft(null);
                                  }}
                                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => startEditRow(st)}
                                  title="학생 정보 수정"
                                  className="p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteStudent(st.number)}
                                  title="학생 삭제"
                                  className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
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
                학생 명렬표 (명령표) 일괄 입력 · 엑셀 붙여넣기
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                나이스(NEIS)·엑셀·한글 표에서 복사한 학생 명단을 그대로 붙여넣거나, 이름을 줄바꿈·쉼표로 구분해 입력하면 자동으로 번호·이름·성별·연락처·알레르기·비고를 인식합니다.
              </p>
            </div>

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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                명렬표 텍스트 붙여넣기
              </label>
              <textarea
                rows={10}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`예시 1 (엑셀·표 복사 붙여넣기):\n1\t김민준\t남\t010-1234-5678\t1,2\t체육도우미\n2\t이서연\t여\t010-2345-6789\t5\t학급회장\n\n예시 2 (이름만 쉼표 또는 줄바꿈 입력):\n김민준, 이서연, 박지호, 최수아, 정하준`}
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:border-blue-600"
              />
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>알레르기 번호(1~19), 연락처(010-...), 성별(남/여) 자동 분류 지원</span>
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
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  인식된 명렬표 미리보기 ({bulkPreviewList.length}명)
                </span>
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
                        <th className="py-1 px-2">번호</th>
                        <th className="py-1 px-2">성명</th>
                        <th className="py-1 px-2">성별</th>
                        <th className="py-1 px-2">보호자 연락처</th>
                        <th className="py-1 px-2">알레르기</th>
                        <th className="py-1 px-2">비고</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {bulkPreviewList.map((p, idx) => (
                        <tr key={`${p.number}-${p.name}-${idx}`}>
                          <td className="py-1 px-2 font-mono">{p.number}번</td>
                          <td className="py-1 px-2 font-semibold">{p.name}</td>
                          <td className="py-1 px-2">{p.gender || '-'}</td>
                          <td className="py-1 px-2 font-mono">{p.parentPhone || '-'}</td>
                          <td className="py-1 px-2 font-mono">
                            {p.allergies.length > 0 ? p.allergies.join(',') : '-'}
                          </td>
                          <td className="py-1 px-2 truncate max-w-[120px]">{p.memo || '-'}</td>
                        </tr>
                      ))}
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
