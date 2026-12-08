import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Grid2x2,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import type { MiniToolType, Student } from '../types/widget';

interface ClassroomMiniToolsModalProps {
  activeTool: MiniToolType;
  onSelectTool: (tool: MiniToolType) => void;
  students: Student[];
}

function playBellChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.16);
      gain.gain.setValueAtTime(0.14, ctx.currentTime + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.16 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.16);
      osc.stop(ctx.currentTime + i * 0.16 + 0.48);
    });
  } catch {
    // AudioContext blocked or unsupported
  }
}

export const ClassroomMiniToolsModal: React.FC<ClassroomMiniToolsModalProps> = ({
  activeTool,
  onSelectTool,
  students,
}) => {
  // 1. Timer state
  const [totalSec, setTotalSec] = useState(300);
  const [remainingSec, setRemainingSec] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);

  // 2. Random Picker state
  const [excludeAbsent, setExcludeAbsent] = useState(true);
  const [excludePicked, setExcludePicked] = useState(true);
  const [pickedIds, setPickedIds] = useState<number[]>([]);
  const [rollingName, setRollingName] = useState<string | null>(null);
  const [isRolling, setIsRolling] = useState(false);

  // 3. Seating Chart state (synced with real student roster)
  const [seatOrder, setSeatOrder] = useState<number[]>(() => students.map((s) => s.number));
  const [selectedSeatIdx, setSelectedSeatIdx] = useState<number | null>(null);
  const [teacherView, setTeacherView] = useState(false);

  useEffect(() => {
    setSeatOrder((prev) => {
      const currentNumbers = students.map((s) => s.number);
      const kept = prev.filter((n) => currentNumbers.includes(n));
      const added = currentNumbers.filter((n) => !kept.includes(n));
      return [...kept, ...added];
    });
    setPickedIds((prev) => prev.filter((n) => students.some((s) => s.number === n)));
  }, [students]);

  // 4. Traffic Light & Vote state
  const [subMode, setSubMode] = useState<'traffic' | 'vote'>('traffic');
  const [trafficColor, setTrafficColor] = useState<'green' | 'amber' | 'red'>('green');
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micRafRef = useRef<number | null>(null);

  const [voteTitle, setVoteTitle] = useState('');
  const [voteOptions, setVoteOptions] = useState<Array<{ id: string; label: string; count: number }>>([]);
  const [newOptionLabel, setNewOptionLabel] = useState('');

  // 5. Class Notice state
  const [noticeText, setNoticeText] = useState('');
  const [copiedNotice, setCopiedNotice] = useState(false);

  // Timer interval
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playBellChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // Cleanup microphone when closing
  useEffect(() => {
    return () => {
      if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  if (!activeTool) return null;

  const setTimerPreset = (minutes: number) => {
    setTimerRunning(false);
    setTotalSec(minutes * 60);
    setRemainingSec(minutes * 60);
  };

  const adjustTimer = (deltaSec: number) => {
    setRemainingSec((prev) => {
      const next = Math.max(0, prev + deltaSec);
      setTotalSec((t) => Math.max(t, next));
      return next;
    });
  };

  const handleRollPicker = () => {
    const pool = students.filter((s) => {
      if (excludeAbsent && s.attendance === '결석') return false;
      if (excludePicked && pickedIds.includes(s.number)) return false;
      return true;
    });
    if (pool.length === 0 || isRolling) return;

    setIsRolling(true);
    let ticks = 0;
    const interval = window.setInterval(() => {
      const rand = pool[Math.floor(Math.random() * pool.length)];
      setRollingName(`${rand.number}번 ${rand.name}`);
      ticks += 1;
      if (ticks >= 14) {
        window.clearInterval(interval);
        const winner = pool[Math.floor(Math.random() * pool.length)];
        setRollingName(`${winner.number}번 ${winner.name}`);
        setPickedIds((prev) => [...prev, winner.number]);
        setIsRolling(false);
        playBellChime();
      }
    }, 65);
  };

  const shuffleSeats = () => {
    const arr = [...seatOrder];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    setSeatOrder(arr);
    setSelectedSeatIdx(null);
  };

  const handleSeatClick = (idx: number) => {
    if (selectedSeatIdx === null) {
      setSelectedSeatIdx(idx);
      return;
    }
    if (selectedSeatIdx === idx) {
      setSelectedSeatIdx(null);
      return;
    }
    const next = [...seatOrder];
    [next[selectedSeatIdx], next[idx]] = [next[idx], next[selectedSeatIdx]];
    setSeatOrder(next);
    setSelectedSeatIdx(null);
  };

  const toggleMicMonitor = async () => {
    if (micActive) {
      if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      }
      setMicActive(false);
      setMicLevel(0);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      setMicActive(true);

      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        const pct = Math.min(100, Math.round((avg / 90) * 100));
        setMicLevel(pct);
        if (pct >= 75) setTrafficColor('red');
        else if (pct >= 42) setTrafficColor('amber');
        else setTrafficColor('green');
        micRafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setMicActive(false);
    }
  };

  const copyNotice = async () => {
    try {
      await navigator.clipboard.writeText(noticeText);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');
  const progressPct = totalSec > 0 ? Math.round((remainingSec / totalSec) * 100) : 0;
  const totalVotes = voteOptions.reduce((sum, o) => sum + o.count, 0);

  const displayedSeats = teacherView ? [...seatOrder].reverse() : seatOrder;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header with Tool Switcher Tabs */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'timer', label: '수업 타이머', icon: Timer },
                { id: 'picker', label: '발표 뽑기', icon: Shuffle },
                { id: 'seating', label: '자리 배치', icon: Grid2x2 },
                { id: 'traffic_vote', label: '신호등 · 투표', icon: Volume2 },
                { id: 'notice', label: '알림장', icon: MessageSquare },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = activeTool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTool(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => onSelectTool(null)}
            aria-label="미니 도구 닫기"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tool Body */}
        <div className="p-6 overflow-y-auto widget-scroll">
          {/* 1. TIMER */}
          {activeTool === 'timer' && (
            <div className="flex flex-col items-center text-center">
              <div className="flex flex-wrap items-center justify-center gap-1.5 mb-6">
                {[1, 3, 5, 10, 15, 40].map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => setTimerPreset(min)}
                    className="px-3 py-1.5 text-xs font-mono tabular-nums font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-600 hover:text-teal-700 dark:hover:text-teal-300"
                  >
                    {min}분
                  </button>
                ))}
              </div>

              <div
                className={`text-7xl sm:text-8xl font-mono tabular-nums font-semibold tracking-tight ${
                  remainingSec === 0
                    ? 'text-red-600 dark:text-red-400'
                    : remainingSec <= 30
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {mm}:{ss}
              </div>

              <div className="w-full max-w-md h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-6">
                <div
                  className={`h-full transition-all duration-300 rounded-full ${
                    remainingSec <= 30 ? 'bg-amber-600' : 'bg-teal-700 dark:bg-teal-500'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="flex items-center gap-3 mt-7">
                <button
                  type="button"
                  onClick={() => adjustTimer(-60)}
                  className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  -1분
                </button>
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-xl bg-teal-700 text-white hover:bg-teal-800 transition-colors"
                >
                  {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {timerRunning ? '일시정지' : '시작'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setRemainingSec(totalSec);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  초기화
                </button>
                <button
                  type="button"
                  onClick={() => adjustTimer(60)}
                  className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  +1분
                </button>
              </div>
            </div>
          )}

          {/* 2. RANDOM PICKER */}
          {activeTool === 'picker' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={excludeAbsent}
                      onChange={(e) => setExcludeAbsent(e.target.checked)}
                      className="accent-teal-700"
                    />
                    결석생 제외
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={excludePicked}
                      onChange={(e) => setExcludePicked(e.target.checked)}
                      className="accent-teal-700"
                    />
                    이미 뽑힌 학생 제외
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPickedIds([]);
                    setRollingName(null);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 underline"
                >
                  뽑기 기록 초기화
                </button>
              </div>

              {students.length === 0 ? (
                <div className="py-10 px-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-center">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    등록된 학급 학생 명단이 없습니다.
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                    대시보드 우측 &apos;출결 및 학생 특이사항 → 출결 체크&apos;에서 우리 반 학생 명단을 먼저 등록해 주세요.
                  </p>
                </div>
              ) : (
              <div className="py-12 px-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-center">
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                  이번 발표 학생
                </div>
                <div className="text-4xl sm:text-5xl font-bold text-slate-900 dark:text-slate-100 tracking-tight min-h-[3.5rem]">
                  {rollingName ?? '뽑기 버튼을 눌러주세요'}
                </div>
                <div className="mt-6">
                  <button
                    type="button"
                    disabled={isRolling}
                    onClick={handleRollPicker}
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-xl bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50 transition-colors"
                  >
                    <Shuffle className="w-4 h-4" />
                    {isRolling ? '추첨 중…' : '랜덤 발표자 뽑기'}
                  </button>
                </div>
              </div>
              )}

              {pickedIds.length > 0 && (
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                    오늘 발표한 학생 ({pickedIds.length}명)
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {pickedIds.map((num, idx) => {
                      const st = students.find((s) => s.number === num);
                      return (
                        <span key={`${num}-${idx}`} className="font-mono tabular-nums">
                          {num}번 {st?.name}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. SEATING CHART */}
          {activeTool === 'seating' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  두 학생의 자리를 차례로 클릭하면 서로 바꿀 수 있습니다.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTeacherView((v) => !v)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {teacherView ? '교사 시점 (교탁 아래)' : '학생 시점 (교탁 위)'}
                  </button>
                  <button
                    type="button"
                    onClick={shuffleSeats}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    전체 랜덤 배치
                  </button>
                </div>
              </div>

              {students.length === 0 ? (
                <div className="py-10 px-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-center">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    등록된 학급 학생 명단이 없습니다.
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                    &apos;출결 체크&apos;에서 우리 반 학생을 등록하면 자동으로 자리 배치표가 구성됩니다.
                  </p>
                </div>
              ) : (
                <>
                  {!teacherView && (
                    <div className="py-1.5 text-center text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg">
                      칠판 · 교탁 (앞)
                    </div>
                  )}

                  <div className="grid grid-cols-6 gap-2">
                    {displayedSeats.map((studentNum, idx) => {
                      const st = students.find((s) => s.number === studentNum);
                      const realIdx = teacherView ? seatOrder.length - 1 - idx : idx;
                      const isSelected = selectedSeatIdx === realIdx;
                      const extraGap = idx % 6 === 1 || idx % 6 === 3 ? 'mr-2' : '';

                      return (
                        <button
                          key={`${studentNum}-${idx}`}
                          type="button"
                          onClick={() => handleSeatClick(realIdx)}
                          className={`py-3 px-2 rounded-lg border text-center transition-colors ${extraGap} ${
                            isSelected
                              ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 ring-2 ring-teal-600/40'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-slate-400 dark:hover:border-slate-500'
                          }`}
                        >
                          <div className="text-[10px] font-mono tabular-nums text-slate-400">
                            {st?.number}번
                          </div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                            {st?.name}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {teacherView && (
                    <div className="py-1.5 text-center text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg">
                      칠판 · 교탁 (선생님 앞)
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 4. TRAFFIC LIGHT & QUICK VOTE */}
          {activeTool === 'traffic_vote' && (
            <div className="space-y-5">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setSubMode('traffic')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    subMode === 'traffic'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  교실 소음 · 집중 신호등
                </button>
                <button
                  type="button"
                  onClick={() => setSubMode('vote')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    subMode === 'vote'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  학급 즉석 투표
                </button>
              </div>

              {subMode === 'traffic' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
                  <div className="flex flex-col items-center justify-center p-6 rounded-2xl bg-slate-900 dark:bg-slate-950 border border-slate-800 gap-4">
                    {(
                      [
                        { id: 'red', activeCls: 'bg-red-500 shadow-[0_0_24px_rgba(239,68,68,0.65)]', label: '선생님 집중' },
                        { id: 'amber', activeCls: 'bg-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.6)]', label: '짝과 조용히' },
                        { id: 'green', activeCls: 'bg-emerald-500 shadow-[0_0_24px_rgba(16,185,129,0.6)]', label: '모둠 토의' },
                      ] as const
                    ).map((lamp) => (
                      <button
                        key={lamp.id}
                        type="button"
                        onClick={() => setTrafficColor(lamp.id)}
                        aria-label={lamp.label}
                        className={`w-16 h-16 rounded-full transition-all ${
                          trafficColor === lamp.id ? lamp.activeCls : 'bg-slate-800 opacity-35 hover:opacity-60'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="space-y-4">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">현재 교실 활동 신호</div>
                      <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                        {trafficColor === 'green'
                          ? '초록불 · 모둠 토의 시간'
                          : trafficColor === 'amber'
                          ? '노란불 · 짝과 속삭이기'
                          : '빨간불 · 모두 선생님 집중'}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                        {trafficColor === 'green'
                          ? '모둠 친구들과 의견을 자유롭게 나눌 수 있습니다.'
                          : trafficColor === 'amber'
                          ? '목소리를 낮추어 짝에게만 들릴 정도로 이야기해 주세요.'
                          : '하던 활동을 잠시 멈추고 칠판 앞을 바라봐 주세요.'}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          마이크 소음 자동 감지
                        </span>
                        <button
                          type="button"
                          onClick={toggleMicMonitor}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                            micActive
                              ? 'border-red-300 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {micActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                          {micActive ? '감지 중지' : '마이크 켜기'}
                        </button>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-100 ${
                            micLevel >= 75
                              ? 'bg-red-500'
                              : micLevel >= 42
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                          }`}
                          style={{ width: `${micLevel}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <input
                    value={voteTitle}
                    onChange={(e) => setVoteTitle(e.target.value)}
                    placeholder="투표 주제를 입력하세요"
                    className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />

                  <div className="space-y-2.5">
                    {voteOptions.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                        아래 입력창에서 투표 항목을 추가해 주세요.
                      </p>
                    ) : (
                    voteOptions.map((opt) => {
                      const pct = totalVotes > 0 ? Math.round((opt.count / totalVotes) * 100) : 0;
                      return (
                        <div
                          key={opt.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {opt.label}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {opt.count}표 ({pct}%)
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setVoteOptions((prev) =>
                                    prev.map((o) =>
                                      o.id === opt.id ? { ...o, count: Math.max(0, o.count - 1) } : o
                                    )
                                  )
                                }
                                className="w-6 h-6 text-xs rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                -
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setVoteOptions((prev) =>
                                    prev.map((o) =>
                                      o.id === opt.id ? { ...o, count: o.count + 1 } : o
                                    )
                                  )
                                }
                                className="px-2.5 h-6 text-xs font-semibold rounded-md bg-teal-700 text-white hover:bg-teal-800"
                              >
                                +1
                              </button>
                            </div>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-teal-700 dark:bg-teal-500 transition-all duration-200"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <input
                      value={newOptionLabel}
                      onChange={(e) => setNewOptionLabel(e.target.value)}
                      placeholder="새 투표 항목 추가"
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newOptionLabel.trim()) return;
                        setVoteOptions((prev) => [
                          ...prev,
                          { id: `v-${Date.now()}`, label: newOptionLabel.trim(), count: 0 },
                        ]);
                        setNewOptionLabel('');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      항목 추가
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setVoteOptions((prev) => prev.map((o) => ({ ...o, count: 0 })))
                      }
                      className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                    >
                      득표 초기화
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. CLASS NOTICE COMPOSER */}
          {activeTool === 'notice' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  '우산 및 여벌 양말 챙기기',
                  '미술 준비물(색연필·풀·가위) 지참',
                  '가정통신문 서명 후 내일 제출',
                  '미세먼지 나쁨 대비 개인 마스크 지참',
                ].map((snippet) => (
                  <button
                    key={snippet}
                    type="button"
                    onClick={() =>
                      setNoticeText((t) => (t.trim() ? `${t}\n· ${snippet}` : `· ${snippet}`))
                    }
                    className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    + {snippet}
                  </button>
                ))}
              </div>
              <textarea
                rows={8}
                value={noticeText}
                onChange={(e) => setNoticeText(e.target.value)}
                placeholder="오늘의 학급 알림장 내용을 입력하세요."
                className="w-full p-4 text-sm leading-relaxed rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  복사 후 하이클래스 · e알리미에 바로 붙여넣을 수 있습니다.
                </span>
                <button
                  type="button"
                  onClick={copyNotice}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800"
                >
                  {copiedNotice ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedNotice ? '클립보드 복사 완료' : '알림장 전체 복사'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
