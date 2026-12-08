import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Edit3, GripVertical, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { DEFAULT_DAILY_SCHEDULE, DEFAULT_DAILY_SCHEDULE_NOTES } from '../data/initialData';
import type { DailyScheduleItem } from '../types/widget';

interface DailyScheduleCardProps {
  items: DailyScheduleItem[];
  notes: string[];
  now: Date;
  onUpdateItems: (items: DailyScheduleItem[]) => void;
  onUpdateNotes: (notes: string[]) => void;
  onResetDefault: () => void;
}

function toMinutes(hhmm?: string): number | null {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return null;
  const [h, m] = hhmm.trim().split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function calcDurationLabel(start?: string, end?: string, fallback?: string): string {
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === null || e === null || e <= s) return fallback ?? '';
  return `${e - s}'`;
}

function detectPeriodNumber(label: string): number | undefined {
  const match = label.trim().match(/^(\d+)\s*교시/);
  if (!match) return undefined;
  const num = Number(match[1]);
  return Number.isFinite(num) && num >= 1 && num <= 12 ? num : undefined;
}

export const DailyScheduleCard: React.FC<DailyScheduleCardProps> = ({
  items,
  notes,
  now,
  onUpdateItems,
  onUpdateNotes,
  onResetDefault,
}) => {
  const [editing, setEditing] = useState(false);
  const [draftItems, setDraftItems] = useState<DailyScheduleItem[]>(items);
  const [draftNotesText, setDraftNotesText] = useState(notes.join('\n'));
  const [showNotes, setShowNotes] = useState(true);

  // Continuous add row inputs
  const [newLabel, setNewLabel] = useState('');
  const [newStartTime, setNewStartTime] = useState('');
  const [newEndTime, setNewEndTime] = useState('');
  const newLabelInputRef = useRef<HTMLInputElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  // Mouse / pointer drag-and-drop reordering state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const activeSlotId = useMemo(() => {
    const day = now.getDay();
    if (day === 0 || day === 6) return null;
    const nowMin = now.getHours() * 60 + now.getMinutes();
    for (const item of items) {
      if (item.kind !== 'slot') continue;
      const s = toMinutes(item.startTime);
      const e = toMinutes(item.endTime);
      if (s !== null && e !== null && nowMin >= s && nowMin < e) {
        return item.id;
      }
    }
    return null;
  }, [items, now]);

  useEffect(() => {
    draggingIdRef.current = draggingId;
    if (!draggingId) return;

    const handlePointerMove = (e: PointerEvent) => {
      const currentDragId = draggingIdRef.current;
      if (!currentDragId) return;

      // Auto-scroll list container when dragging near top/bottom edge
      const container = listContainerRef.current;
      if (container) {
        const cRect = container.getBoundingClientRect();
        if (e.clientY < cRect.top + 28) {
          container.scrollTop -= 8;
        } else if (e.clientY > cRect.bottom - 28) {
          container.scrollTop += 8;
        }
      }

      setDraftItems((prev) => {
        const fromIdx = prev.findIndex((row) => row.id === currentDragId);
        if (fromIdx === -1) return prev;

        let targetIdx = fromIdx;
        for (let i = 0; i < prev.length; i++) {
          if (i === fromIdx) continue;
          const el = rowRefs.current[prev[i].id];
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          const midY = rect.top + rect.height / 2;
          if (i < fromIdx && e.clientY < midY) {
            targetIdx = i;
            break;
          }
          if (i > fromIdx && e.clientY > midY) {
            targetIdx = i;
          }
        }

        if (targetIdx === fromIdx) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(targetIdx, 0, moved);
        return next;
      });
    };

    const handlePointerUp = () => {
      setDraggingId(null);
      draggingIdRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [draggingId]);

  const startEdit = () => {
    setDraftItems(items.map((it) => ({ ...it })));
    setDraftNotesText(notes.join('\n'));
    setNewLabel('');
    setNewStartTime('');
    setNewEndTime('');
    setDraggingId(null);
    setEditing(true);
  };

  const buildNewItem = (): DailyScheduleItem | null => {
    const label = newLabel.trim();
    if (!label) return null;
    const startTime = newStartTime.trim();
    const endTime = newEndTime.trim();
    return {
      id: `ds-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'slot',
      label,
      startTime,
      endTime,
      duration: calcDurationLabel(startTime, endTime, ''),
      periodNumber: detectPeriodNumber(label),
    };
  };

  const handleAddRow = () => {
    const created = buildNewItem();
    if (!created) {
      newLabelInputRef.current?.focus();
      return;
    }
    setDraftItems((prev) => [...prev, created]);
    setNewLabel('');
    setNewStartTime('');
    setNewEndTime('');
    requestAnimationFrame(() => {
      if (listContainerRef.current) {
        listContainerRef.current.scrollTop = listContainerRef.current.scrollHeight;
      }
      newLabelInputRef.current?.focus();
    });
  };

  const handleAddInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddRow();
    }
  };

  const handleDeleteRow = (id: string) => {
    setDraftItems((prev) => prev.filter((row) => row.id !== id));
  };

  const handleRowPointerDown = (e: React.PointerEvent, id: string, fromHandle = false) => {
    if (!fromHandle) {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('input, button, textarea, select')) return;
    }
    e.preventDefault();
    setDraggingId(id);
  };

  const handleSave = () => {
    const pendingItem = buildNewItem();
    const combined = pendingItem ? [...draftItems, pendingItem] : draftItems;
    const normalized = combined
      .filter((it) => it.label.trim().length > 0)
      .map((it) =>
        it.kind === 'slot'
          ? {
              ...it,
              label: it.label.trim(),
              startTime: it.startTime?.trim() ?? '',
              endTime: it.endTime?.trim() ?? '',
              duration: calcDurationLabel(it.startTime, it.endTime, it.duration),
              periodNumber: detectPeriodNumber(it.label),
            }
          : { ...it, label: it.label.trim() }
      );
    const cleanedNotes = draftNotesText
      .split('\n')
      .map((line) => line.replace(/^※\s*/, '').trim())
      .filter(Boolean);
    onUpdateItems(normalized);
    onUpdateNotes(cleanedNotes);
    setNewLabel('');
    setNewStartTime('');
    setNewEndTime('');
    setDraggingId(null);
    setEditing(false);
  };

  const handleReset = () => {
    onResetDefault();
    setDraftItems(DEFAULT_DAILY_SCHEDULE.map((it) => ({ ...it })));
    setDraftNotesText(DEFAULT_DAILY_SCHEDULE_NOTES.join('\n'));
    setNewLabel('');
    setNewStartTime('');
    setNewEndTime('');
    setDraggingId(null);
    setEditing(false);
  };

  return (
    <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-1.5 min-w-0">
          <Clock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            일과 운영표
          </h2>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {editing ? (
            <>
              <button
                type="button"
                onClick={handleReset}
                title="기본 일과표로 복원"
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3 h-3" />
                기본값
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraggingId(null);
                  setEditing(false);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                title="취소"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={startEdit}
              title="일과 시정 편집 및 순서 이동"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {editing ? (
        <div className="mt-2.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>왼쪽 손잡이를 마우스로 드래그해 순서를 위아래로 이동하세요</span>
          </div>

          <div
            ref={listContainerRef}
            className={`space-y-1.5 max-h-64 overflow-y-auto widget-scroll pr-1 ${
              draggingId ? 'select-none' : ''
            }`}
          >
            {draftItems.map((it, idx) => {
              const isDragging = draggingId === it.id;
              return (
                <div
                  key={it.id}
                  ref={(el) => {
                    rowRefs.current[it.id] = el;
                  }}
                  onPointerDown={(e) => handleRowPointerDown(e, it.id, false)}
                  className={`flex items-center gap-1 rounded-md px-1 py-0.5 transition-all ${
                    isDragging
                      ? 'bg-teal-50 dark:bg-teal-950/60 ring-2 ring-teal-500/70 shadow-sm relative z-10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <button
                    type="button"
                    onPointerDown={(e) => handleRowPointerDown(e, it.id, true)}
                    title="드래그하여 상하 이동"
                    aria-label="드래그하여 상하 이동"
                    className="p-1 text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 cursor-grab active:cursor-grabbing touch-none shrink-0"
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                  </button>
                  <input
                    value={it.label}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                      )
                    }
                    placeholder="활동명"
                    className="flex-1 min-w-0 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  {it.kind === 'slot' && (
                    <>
                      <input
                        value={it.startTime ?? ''}
                        onChange={(e) =>
                          setDraftItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, startTime: e.target.value } : row
                            )
                          )
                        }
                        placeholder="09:00"
                        className="w-[52px] px-1 py-1 text-[11px] font-mono text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shrink-0"
                      />
                      <span className="text-slate-400 shrink-0">~</span>
                      <input
                        value={it.endTime ?? ''}
                        onChange={(e) =>
                          setDraftItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, endTime: e.target.value } : row
                            )
                          )
                        }
                        placeholder="09:40"
                        className="w-[52px] px-1 py-1 text-[11px] font-mono text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shrink-0"
                      />
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteRow(it.id)}
                    title="항목 삭제"
                    className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
            {draftItems.length === 0 && (
              <p className="text-center text-[11px] text-slate-400 py-3">
                등록된 일과가 없습니다. 아래에서 활동을 추가하세요.
              </p>
            )}
          </div>

          {/* Add new daily schedule slot continuously */}
          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              일과 운영시간 추가
            </label>
            <div className="flex items-center gap-1">
              <input
                ref={newLabelInputRef}
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={handleAddInputKeyDown}
                placeholder="활동"
                className="flex-1 min-w-0 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-teal-500 focus:outline-none"
              />
              <input
                value={newStartTime}
                onChange={(e) => setNewStartTime(e.target.value)}
                onKeyDown={handleAddInputKeyDown}
                placeholder="시작"
                className="w-[52px] px-1 py-1 text-[11px] font-mono text-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-teal-500 focus:outline-none shrink-0"
              />
              <span className="text-slate-400 shrink-0">~</span>
              <input
                value={newEndTime}
                onChange={(e) => setNewEndTime(e.target.value)}
                onKeyDown={handleAddInputKeyDown}
                placeholder="마침"
                className="w-[52px] px-1 py-1 text-[11px] font-mono text-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-teal-500 focus:outline-none shrink-0"
              />
              <button
                type="button"
                onClick={handleAddRow}
                title="일과 추가"
                className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-semibold rounded bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 shrink-0"
              >
                <Plus className="w-3 h-3" />
                추가
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
              안내 사항 (줄바꿈 구분)
            </label>
            <textarea
              rows={3}
              value={draftNotesText}
              onChange={(e) => setDraftNotesText(e.target.value)}
              className="w-full px-2 py-1.5 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDraggingId(null);
                setEditing(false);
              }}
              className="px-2.5 py-1 text-[11px] rounded-md text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              취소
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-3 py-1 text-[11px] font-semibold rounded-md bg-teal-700 text-white hover:bg-teal-800"
            >
              저장
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-2.5 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700/90">
            <table className="w-full table-fixed border-collapse text-center text-[11px]">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-200 font-semibold">
                  <th
                    rowSpan={2}
                    className="w-[34%] py-1.5 px-1 border-r border-b-2 border-slate-300 dark:border-slate-700"
                  >
                    1~6학년
                  </th>
                  <th
                    colSpan={3}
                    className="py-1 border-b border-slate-200 dark:border-slate-700"
                  >
                    시 정
                  </th>
                </tr>
                <tr className="bg-slate-100/80 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-semibold border-b-2 border-slate-300 dark:border-slate-700">
                  <th className="py-1 border-r border-slate-200 dark:border-slate-700">시작</th>
                  <th className="py-1 border-r border-slate-200 dark:border-slate-700">마침</th>
                  <th className="py-1 w-[18%]">시량</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {items.map((item) => {
                  if (item.kind === 'banner') {
                    return (
                      <tr
                        key={item.id}
                        className="bg-slate-100/85 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 font-medium"
                      >
                        <td colSpan={4} className="py-1.5 tracking-wide">
                          {item.label}
                        </td>
                      </tr>
                    );
                  }

                  const isActive = activeSlotId === item.id;
                  const isHighlight = Boolean(item.highlight);

                  return (
                    <tr
                      key={item.id}
                      className={
                        isActive
                          ? 'bg-teal-100/90 dark:bg-teal-900/50 text-teal-950 dark:text-teal-100 font-bold'
                          : isHighlight
                          ? 'bg-amber-50/70 dark:bg-amber-950/30 text-slate-900 dark:text-slate-100 font-bold'
                          : 'bg-white dark:bg-slate-900/60 text-slate-800 dark:text-slate-200'
                      }
                    >
                      <td className="py-1.5 px-1 border-r border-slate-200/80 dark:border-slate-800 truncate">
                        {item.label}
                      </td>
                      <td className="py-1.5 px-1 border-r border-slate-200/80 dark:border-slate-800 font-mono tabular-nums">
                        {item.startTime}
                      </td>
                      <td className="py-1.5 px-1 border-r border-slate-200/80 dark:border-slate-800 font-mono tabular-nums">
                        {item.endTime}
                      </td>
                      <td className="py-1.5 px-1 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {item.duration}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {notes.length > 0 && (
            <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowNotes((v) => !v)}
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              >
                {showNotes ? '운영 안내 접기' : `운영 안내 보기 (${notes.length})`}
              </button>
              {showNotes && (
                <ul className="mt-1.5 space-y-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                  {notes.map((line, i) => (
                    <li key={i} className="flex items-start gap-1">
                      <span className="text-slate-400 shrink-0">※</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
