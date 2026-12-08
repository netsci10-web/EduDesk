import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  GripVertical,
  LayoutGrid,
  RotateCcw,
} from 'lucide-react';

export type DashboardColumnCount = 1 | 2 | 3 | 4;

export interface DashboardLaneConfig {
  id: string;
  label: string;
  spanClass: string;
  isFullRow?: boolean;
}

interface DashboardLayoutBoardProps<T extends string> {
  columns: T[][];
  defaultColumns: T[][];
  lanes: DashboardLaneConfig[];
  visibleMap: Record<T, boolean>;
  labels: Record<T, string>;
  editMode: boolean;
  columnCount: DashboardColumnCount;
  onChangeColumnCount: (next: DashboardColumnCount) => void;
  onChangeColumns: (next: T[][]) => void;
  onResetLayout: () => void;
  onExitEditMode: () => void;
  renderWidget: (id: T, laneIdx: number) => React.ReactNode;
}

interface DragState<T extends string> {
  id: T;
  originLaneIdx: number;
  startX: number;
  startY: number;
  pointerX: number;
  pointerY: number;
  active: boolean;
}

interface DropTarget {
  laneIdx: number;
  visibleInsertIdx: number;
}

export function normalizeLayoutColumns<T extends string>(
  saved: T[][] | null | undefined,
  defaults: T[][],
  targetLaneCount?: number
): T[][] {
  const laneCount = Math.max(1, targetLaneCount ?? defaults.length);
  const validSet = new Set<T>(defaults.flat());
  const seen = new Set<T>();
  const result: T[][] = Array.from({ length: laneCount }, () => []);

  if (Array.isArray(saved)) {
    for (let i = 0; i < saved.length; i++) {
      const col = saved[i];
      if (!Array.isArray(col)) continue;
      const targetIdx = Math.min(i, laneCount - 1);
      for (const item of col) {
        if (validSet.has(item) && !seen.has(item)) {
          seen.add(item);
          result[targetIdx].push(item);
        }
      }
    }
  }

  // Ensure any newly introduced or missing widget IDs are placed in their default lane (clamped to laneCount)
  for (let laneIdx = 0; laneIdx < defaults.length; laneIdx++) {
    const targetIdx = Math.min(laneIdx, laneCount - 1);
    for (const item of defaults[laneIdx]) {
      if (!seen.has(item)) {
        seen.add(item);
        result[targetIdx].push(item);
      }
    }
  }

  return result;
}

export function redistributeLayoutColumns<T extends string>(
  current: T[][],
  defaults: T[][],
  nextColumnCount: DashboardColumnCount,
  hasTopFullRow = false
): T[][] {
  const offset = hasTopFullRow ? 1 : 0;
  const sourceLaneCount = Math.max(current.length, defaults.length, offset + 1);
  const normalized = normalizeLayoutColumns(current, defaults, sourceLaneCount);
  const topRow = hasTopFullRow ? [...normalized[0]] : [];
  const oldBottom = normalized.slice(offset);

  const nextBottom: T[][] = Array.from({ length: nextColumnCount }, (_, i) =>
    i < oldBottom.length ? [...oldBottom[i]] : []
  );

  // If shrinking columns, distribute overflow widgets evenly into the shortest remaining columns
  if (oldBottom.length > nextColumnCount) {
    const overflow = oldBottom.slice(nextColumnCount).flat();
    for (const item of overflow) {
      let shortestIdx = 0;
      for (let i = 1; i < nextBottom.length; i++) {
        if (nextBottom[i].length < nextBottom[shortestIdx].length) {
          shortestIdx = i;
        }
      }
      nextBottom[shortestIdx].push(item);
    }
  } else if (nextColumnCount > oldBottom.length) {
    // If expanding columns, move trailing widgets from the tallest existing columns so new columns populate immediately
    for (let newIdx = oldBottom.length; newIdx < nextColumnCount; newIdx++) {
      let tallestIdx = -1;
      let maxLen = 1;
      for (let i = 0; i < newIdx; i++) {
        if (nextBottom[i].length > maxLen) {
          maxLen = nextBottom[i].length;
          tallestIdx = i;
        }
      }
      if (tallestIdx !== -1) {
        const moved = nextBottom[tallestIdx].pop();
        if (moved) nextBottom[newIdx].push(moved);
      }
    }
  }

  return hasTopFullRow ? [topRow, ...nextBottom] : nextBottom;
}

export function DashboardLayoutBoard<T extends string>({
  columns,
  defaultColumns,
  lanes,
  visibleMap,
  labels,
  editMode,
  columnCount,
  onChangeColumnCount,
  onChangeColumns,
  onResetLayout,
  onExitEditMode,
  renderWidget,
}: DashboardLayoutBoardProps<T>) {
  const normalizedColumns = useMemo(
    () => normalizeLayoutColumns(columns, defaultColumns, lanes.length),
    [columns, defaultColumns, lanes.length]
  );

  const [dragState, setDragState] = useState<DragState<T> | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);

  const laneRefs = useRef<Array<HTMLElement | null>>([]);
  const cardRefs = useRef<Partial<Record<T, HTMLDivElement | null>>>({});
  const dragStateRef = useRef<DragState<T> | null>(null);
  const dropTargetRef = useRef<DropTarget | null>(null);

  dragStateRef.current = dragState;
  dropTargetRef.current = dropTarget;

  // Cancel any in-flight drag if editMode turns off
  useEffect(() => {
    if (!editMode) {
      setDragState(null);
      setDropTarget(null);
    }
  }, [editMode]);

  const commitMove = (widgetId: T, targetLaneIdx: number, visibleInsertIdx: number) => {
    const next = normalizedColumns.map((col) => col.filter((id) => id !== widgetId));
    const targetCol = next[targetLaneIdx];
    const visibleIdsInTarget = targetCol.filter((id) => visibleMap[id]);

    let rawInsertIdx = targetCol.length;
    if (visibleInsertIdx <= 0) {
      rawInsertIdx = 0;
    } else if (visibleInsertIdx < visibleIdsInTarget.length) {
      const anchorId = visibleIdsInTarget[visibleInsertIdx];
      const idx = targetCol.indexOf(anchorId);
      rawInsertIdx = idx >= 0 ? idx : targetCol.length;
    }

    targetCol.splice(rawInsertIdx, 0, widgetId);
    onChangeColumns(next);
  };

  useEffect(() => {
    if (!dragState) return;

    const computeDropTarget = (clientX: number, clientY: number, draggedId: T): DropTarget | null => {
      const laneMetas: Array<{ laneIdx: number; rect: DOMRect; isFullRow: boolean }> = [];
      for (let i = 0; i < lanes.length; i++) {
        const el = laneRefs.current[i];
        if (!el) continue;
        laneMetas.push({
          laneIdx: i,
          rect: el.getBoundingClientRect(),
          isFullRow: Boolean(lanes[i].isFullRow),
        });
      }
      if (laneMetas.length === 0) return null;

      // 1. Check full-row lane first if pointer Y falls inside its vertical span
      let targetLaneIdx: number | null = null;
      for (const meta of laneMetas) {
        if (meta.isFullRow && clientY >= meta.rect.top - 14 && clientY <= meta.rect.bottom + 14) {
          targetLaneIdx = meta.laneIdx;
          break;
        }
      }

      // 2. Otherwise choose among non-full-row lanes by horizontal containment / nearest center
      if (targetLaneIdx === null) {
        const colLanes = laneMetas.filter((m) => !m.isFullRow);
        const candidates = colLanes.length > 0 ? colLanes : laneMetas;

        const direct = candidates.find(
          (m) => clientX >= m.rect.left - 10 && clientX <= m.rect.right + 10
        );
        if (direct) {
          targetLaneIdx = direct.laneIdx;
        } else {
          let bestIdx = candidates[0].laneIdx;
          let bestDist = Number.POSITIVE_INFINITY;
          for (const m of candidates) {
            const cx = m.rect.left + m.rect.width / 2;
            const dist = Math.abs(clientX - cx);
            if (dist < bestDist) {
              bestDist = dist;
              bestIdx = m.laneIdx;
            }
          }
          targetLaneIdx = bestIdx;
        }
      }

      // 3. Determine vertical insertion slot among visible non-dragged cards in that lane
      const otherVisible = normalizedColumns[targetLaneIdx].filter(
        (id) => visibleMap[id] && id !== draggedId
      );

      let visibleInsertIdx = otherVisible.length;
      for (let i = 0; i < otherVisible.length; i++) {
        const cardEl = cardRefs.current[otherVisible[i]];
        if (!cardEl) continue;
        const rect = cardEl.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (clientY < midY) {
          visibleInsertIdx = i;
          break;
        }
      }

      return { laneIdx: targetLaneIdx, visibleInsertIdx };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const cur = dragStateRef.current;
      if (!cur) return;

      const dx = e.clientX - cur.startX;
      const dy = e.clientY - cur.startY;
      const isNowActive = cur.active || Math.hypot(dx, dy) > 5;

      if (!isNowActive) return;

      // Auto-scroll window slightly near viewport edges
      if (e.clientY < 80) {
        window.scrollBy({ top: -12 });
      } else if (e.clientY > window.innerHeight - 80) {
        window.scrollBy({ top: 12 });
      }

      setDragState((prev) =>
        prev
          ? {
              ...prev,
              pointerX: e.clientX,
              pointerY: e.clientY,
              active: true,
            }
          : null
      );

      const nextTarget = computeDropTarget(e.clientX, e.clientY, cur.id);
      setDropTarget(nextTarget);
    };

    const handlePointerUp = () => {
      const cur = dragStateRef.current;
      const target = dropTargetRef.current;
      if (cur && cur.active && target) {
        commitMove(cur.id, target.laneIdx, target.visibleInsertIdx);
      }
      setDragState(null);
      setDropTarget(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragState !== null, lanes, normalizedColumns, visibleMap]);

  const handleCardPointerDown = (e: React.PointerEvent, id: T, laneIdx: number) => {
    if (!editMode) return;
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('[data-layout-btn="true"]')) return;
    e.preventDefault();
    setDragState({
      id,
      originLaneIdx: laneIdx,
      startX: e.clientX,
      startY: e.clientY,
      pointerX: e.clientX,
      pointerY: e.clientY,
      active: false,
    });
  };

  const moveWidgetStep = (id: T, laneIdx: number, direction: 'up' | 'down' | 'left' | 'right') => {
    const visibleInLane = normalizedColumns[laneIdx].filter((item) => visibleMap[item]);
    const pos = visibleInLane.indexOf(id);
    if (pos === -1) return;

    if (direction === 'up' && pos > 0) {
      commitMove(id, laneIdx, pos - 1);
    } else if (direction === 'down' && pos < visibleInLane.length - 1) {
      commitMove(id, laneIdx, pos + 1);
    } else if (direction === 'left' && laneIdx > 0) {
      const targetLane = laneIdx - 1;
      const targetVisibleCount = normalizedColumns[targetLane].filter((item) => visibleMap[item]).length;
      commitMove(id, targetLane, targetVisibleCount);
    } else if (direction === 'right' && laneIdx < lanes.length - 1) {
      const targetLane = laneIdx + 1;
      const targetVisibleCount = normalizedColumns[targetLane].filter((item) => visibleMap[item]).length;
      commitMove(id, targetLane, targetVisibleCount);
    }
  };

  const isDraggingActive = Boolean(dragState?.active);

  return (
    <div className={isDraggingActive ? 'select-none' : ''}>
      {/* Edit Mode Guidance Bar */}
      {editMode && (
        <div className="mb-4 px-4 py-2.5 rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50/90 dark:bg-teal-950/50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-teal-950 dark:text-teal-100">
            <LayoutGrid className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <span className="font-semibold">대시보드 배치 편집 모드</span>
            <span className="text-teal-800/80 dark:text-teal-300/80 hidden sm:inline">
              · 위젯을 마우스로 드래그하거나 화살표로 옮겨 겹침 없이 자유롭게 배치하세요
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-0.5 bg-white/85 dark:bg-slate-900/85 p-0.5 rounded-lg border border-teal-300/90 dark:border-teal-800">
              <span className="px-1.5 text-[11px] font-medium text-teal-800 dark:text-teal-300 whitespace-nowrap">
                열 수
              </span>
              {([1, 2, 3, 4] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => onChangeColumnCount(cnt)}
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-md whitespace-nowrap transition-colors ${
                    columnCount === cnt
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'text-teal-900 dark:text-teal-200 hover:bg-teal-100/70 dark:hover:bg-teal-900/50'
                  }`}
                >
                  {cnt}열
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onResetLayout}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-200 hover:bg-teal-100/60 dark:hover:bg-teal-900/50 font-medium transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              기본 배치 복원
            </button>
            <button
              type="button"
              onClick={onExitEditMode}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-teal-700 text-white hover:bg-teal-800 font-semibold transition-colors whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              배치 완료
            </button>
          </div>
        </div>
      )}

      {/* Non-Overlapping Multi-Lane CSS Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {lanes.map((lane, laneIdx) => {
          const visibleIds = normalizedColumns[laneIdx].filter((id) => visibleMap[id]);
          const nonDraggedVisible = visibleIds.filter((id) => !(isDraggingActive && dragState?.id === id));

          if (!editMode && visibleIds.length === 0) {
            return null;
          }

          const isTargetLane = isDraggingActive && dropTarget?.laneIdx === laneIdx;

          return (
            <section
              key={lane.id}
              ref={(el) => {
                laneRefs.current[laneIdx] = el;
              }}
              className={`${lane.spanClass} flex flex-col gap-5 transition-colors ${
                editMode
                  ? `rounded-xl p-2.5 border border-dashed min-h-[120px] ${
                      isTargetLane
                        ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/25'
                        : 'border-slate-300/90 dark:border-slate-700/90 bg-slate-50/50 dark:bg-slate-900/35'
                    }`
                  : ''
              }`}
            >
              {editMode && (
                <div className="flex items-center justify-between px-1 -mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>{lane.label}</span>
                  <span className="font-mono tabular-nums text-[10px] text-slate-400">
                    {visibleIds.length}개
                  </span>
                </div>
              )}

              {/* Empty lane placeholder in Edit Mode */}
              {editMode && nonDraggedVisible.length === 0 && (
                <div
                  className={`rounded-xl border-2 border-dashed py-8 px-4 text-center text-xs transition-colors ${
                    isTargetLane
                      ? 'border-teal-500 bg-teal-100/50 dark:bg-teal-900/30 text-teal-800 dark:text-teal-200 font-semibold'
                      : 'border-slate-200 dark:border-slate-700/80 text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {isTargetLane ? '여기에 놓기' : '위젯을 이 열로 드래그하세요'}
                </div>
              )}

              {visibleIds.map((id) => {
                const isThisDragged = isDraggingActive && dragState?.id === id;
                const nonDraggedIdx = nonDraggedVisible.indexOf(id);
                const showDropBefore =
                  isTargetLane &&
                  !isThisDragged &&
                  nonDraggedIdx !== -1 &&
                  dropTarget?.visibleInsertIdx === nonDraggedIdx;

                const visiblePos = visibleIds.indexOf(id);

                return (
                  <React.Fragment key={id}>
                    {showDropBefore && (
                      <div className="relative h-2 rounded-full bg-teal-500 shadow-sm -my-2 z-20 flex items-center justify-center">
                        <span className="px-2 py-0.5 rounded-full bg-teal-600 text-white text-[10px] font-semibold shadow-xs">
                          여기에 배치
                        </span>
                      </div>
                    )}

                    <div
                      ref={(el) => {
                        cardRefs.current[id] = el;
                      }}
                      onPointerDown={(e) => handleCardPointerDown(e, id, laneIdx)}
                      className={
                        editMode
                          ? `rounded-xl border-2 transition-all cursor-grab active:cursor-grabbing ${
                              isThisDragged
                                ? 'opacity-35 scale-[0.98] border-teal-500 border-dashed'
                                : 'border-teal-500/40 hover:border-teal-500 dark:border-teal-700/60 dark:hover:border-teal-400 shadow-xs'
                            }`
                          : ''
                      }
                    >
                      {editMode && (
                        <div className="px-3 py-1.5 rounded-t-[10px] bg-teal-50/95 dark:bg-teal-950/75 border-b border-teal-200/80 dark:border-teal-800/80 flex items-center justify-between gap-2 text-xs select-none touch-none">
                          <div className="flex items-center gap-1.5 min-w-0 font-semibold text-teal-900 dark:text-teal-100">
                            <GripVertical className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                            <span className="truncate">{labels[id]}</span>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              data-layout-btn="true"
                              disabled={laneIdx === 0}
                              onClick={() => moveWidgetStep(id, laneIdx, 'left')}
                              title="이전 열로 이동"
                              className="p-1 rounded text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 disabled:opacity-30"
                            >
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              data-layout-btn="true"
                              disabled={visiblePos <= 0}
                              onClick={() => moveWidgetStep(id, laneIdx, 'up')}
                              title="위로 이동"
                              className="p-1 rounded text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 disabled:opacity-30"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              data-layout-btn="true"
                              disabled={visiblePos >= visibleIds.length - 1}
                              onClick={() => moveWidgetStep(id, laneIdx, 'down')}
                              title="아래로 이동"
                              className="p-1 rounded text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 disabled:opacity-30"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              data-layout-btn="true"
                              disabled={laneIdx >= lanes.length - 1}
                              onClick={() => moveWidgetStep(id, laneIdx, 'right')}
                              title="다음 열로 이동"
                              className="p-1 rounded text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 disabled:opacity-30"
                            >
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}

                      <div className={editMode ? 'pointer-events-none select-none opacity-95' : ''}>
                        {renderWidget(id, laneIdx)}
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}

              {/* Drop indicator at the bottom of a non-empty lane */}
              {isTargetLane &&
                nonDraggedVisible.length > 0 &&
                dropTarget?.visibleInsertIdx === nonDraggedVisible.length && (
                  <div className="relative h-2 rounded-full bg-teal-500 shadow-sm -my-2 z-20 flex items-center justify-center">
                    <span className="px-2 py-0.5 rounded-full bg-teal-600 text-white text-[10px] font-semibold shadow-xs">
                      여기에 배치
                    </span>
                  </div>
                )}
            </section>
          );
        })}
      </div>

      {/* Floating Drag Ghost Preview */}
      {isDraggingActive && dragState && (
        <div
          style={{
            left: dragState.pointerX + 14,
            top: dragState.pointerY - 18,
          }}
          className="fixed z-50 pointer-events-none px-3.5 py-2 rounded-xl bg-teal-700 text-white shadow-2xl border border-teal-400/60 flex items-center gap-2 text-xs font-semibold"
        >
          <GripVertical className="w-4 h-4 text-teal-200 shrink-0" />
          <span>{labels[dragState.id]}</span>
          <span className="text-[10px] font-normal text-teal-100">이동 중</span>
        </div>
      )}
    </div>
  );
}
