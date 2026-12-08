import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  GripVertical,
  MessageSquare,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { PortalLink } from '../types/widget';

interface QuickPortalsCardProps {
  portals: PortalLink[];
  onUpdatePortals: (next: PortalLink[]) => void;
  onResetPortals: () => void;
  embedded?: boolean;
}

const PORTAL_ICON_OPTIONS: Array<{ key: PortalLink['iconKey']; label: string }> = [
  { key: 'edufine', label: '문서' },
  { key: 'neis', label: '나이스' },
  { key: 'school', label: '웹' },
  { key: 'training', label: '연수' },
  { key: 'calendar', label: '일정' },
  { key: 'sheets', label: '표' },
  { key: 'hiclass', label: '소통' },
  { key: 'edunet', label: '학습' },
];

export function PortalIcon({ iconKey }: { iconKey: PortalLink['iconKey'] }) {
  const cls = 'w-4 h-4 shrink-0';
  switch (iconKey) {
    case 'edufine':
      return <FileText className={cls} />;
    case 'neis':
      return <ShieldCheck className={cls} />;
    case 'school':
      return <Globe className={cls} />;
    case 'training':
      return <GraduationCap className={cls} />;
    case 'calendar':
      return <Calendar className={cls} />;
    case 'sheets':
      return <FileSpreadsheet className={cls} />;
    case 'hiclass':
      return <MessageSquare className={cls} />;
    case 'edunet':
      return <BookOpen className={cls} />;
  }
}

function normalizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.includes('://')
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export const QuickPortalsCard: React.FC<QuickPortalsCardProps> = ({
  portals,
  onUpdatePortals,
  onResetPortals,
  embedded = false,
}) => {
  const [editing, setEditing] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PortalLink[]>(portals);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newIcon, setNewIcon] = useState<PortalLink['iconKey']>('school');
  const [urlError, setUrlError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const startEdit = () => {
    setReordering(false);
    setDraggingId(null);
    setDragOverId(null);
    setDraft(portals.map((p) => ({ ...p })));
    setNewName('');
    setNewDesc('');
    setNewUrl('');
    setNewIcon('school');
    setUrlError(null);
    setEditing(true);
  };

  const toggleReorder = () => {
    setEditing(false);
    setUrlError(null);
    setDraggingId(null);
    setDragOverId(null);
    setReordering((v) => !v);
  };

  const reorderPortalItems = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const fromIdx = portals.findIndex((p) => p.id === sourceId);
    const toIdx = portals.findIndex((p) => p.id === targetId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
    const next = [...portals];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onUpdatePortals(next);
  };

  const buildPendingPortal = (): PortalLink | null => {
    const name = newName.trim();
    const url = normalizeSafeUrl(newUrl);
    if (!name && !newUrl.trim()) return null;
    if (!name) {
      setUrlError('포털 이름을 입력해 주세요.');
      return null;
    }
    if (!url) {
      setUrlError('올바른 웹사이트 주소(https://...)를 입력해 주세요.');
      return null;
    }
    return {
      id: `portal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.slice(0, 30),
      shortDesc: newDesc.trim().slice(0, 30) || '바로가기',
      url,
      iconKey: newIcon,
    };
  };

  const handleAddPortal = () => {
    setUrlError(null);
    const created = buildPendingPortal();
    if (!created) {
      if (!newName.trim()) {
        setUrlError('포털 이름과 주소를 입력해 주세요.');
        nameInputRef.current?.focus();
      }
      return;
    }
    setDraft((prev) => [...prev, created]);
    setNewName('');
    setNewDesc('');
    setNewUrl('');
    setNewIcon('school');
    requestAnimationFrame(() => nameInputRef.current?.focus());
  };

  const handleSave = () => {
    setUrlError(null);
    let combined = [...draft];
    if (newName.trim() || newUrl.trim()) {
      const pending = buildPendingPortal();
      if (!pending) return;
      combined.push(pending);
    }

    const cleaned: PortalLink[] = [];
    for (const item of combined) {
      const name = item.name.trim();
      if (!name) continue;
      const safeUrl = normalizeSafeUrl(item.url);
      if (!safeUrl) {
        setUrlError(`"${name}"의 웹사이트 주소 형식이 올바르지 않습니다.`);
        return;
      }
      cleaned.push({
        ...item,
        name: name.slice(0, 30),
        shortDesc: item.shortDesc.trim().slice(0, 30) || '바로가기',
        url: safeUrl,
      });
    }

    onUpdatePortals(cleaned);
    setNewName('');
    setNewDesc('');
    setNewUrl('');
    setEditing(false);
  };

  const handleReset = () => {
    onResetPortals();
    setEditing(false);
    setUrlError(null);
  };

  const content = (
    <>
      <div
        className={`flex items-center justify-between gap-2 ${
          embedded
            ? 'mb-2'
            : 'pb-2.5 border-b border-slate-200/80 dark:border-slate-800'
        }`}
      >
        <h2
          className={
            embedded
              ? 'text-xs font-semibold text-slate-700 dark:text-slate-200'
              : 'text-sm font-semibold text-slate-900 dark:text-slate-100'
          }
        >
          주요 업무 포털 빠른 실행
        </h2>
        <div className="flex items-center gap-1 shrink-0">
          {editing ? (
            <>
              <button
                type="button"
                onClick={handleReset}
                title="기본 포털 목록으로 복원"
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3 h-3" />
                기본값
              </button>
              <button
                type="button"
                onClick={() => {
                  setUrlError(null);
                  setEditing(false);
                }}
                title="취소"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              {portals.length > 1 && (
                <button
                  type="button"
                  onClick={toggleReorder}
                  title={reordering ? '포털 배치 편집 완료' : '드래그로 포털 순서 변경'}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap transition-colors ${
                    reordering
                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {reordering ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <GripVertical className="w-3 h-3" />
                  )}
                  {reordering ? '배치 완료' : '배치 편집'}
                </button>
              )}
              {!reordering && (
                <button
                  type="button"
                  onClick={startEdit}
                  title="포털 바로가기 편집 및 추가"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {editing ? (
        <div className="mt-2.5 space-y-2.5 text-xs">
          <div className="space-y-2 max-h-60 overflow-y-auto widget-scroll pr-1">
            {draft.map((item, idx) => (
              <div
                key={item.id}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1.5"
              >
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="아이콘 선택"
                    value={item.iconKey}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, iconKey: e.target.value as PortalLink['iconKey'] } : row
                        )
                      )
                    }
                    className="px-1.5 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 shrink-0"
                  >
                    {PORTAL_ICON_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <input
                    value={item.name}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                      )
                    }
                    placeholder="사이트명"
                    className="flex-1 min-w-0 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    value={item.shortDesc}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, shortDesc: e.target.value } : row
                        )
                      )
                    }
                    placeholder="설명"
                    className="w-24 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shrink-0"
                  />
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => prev.filter((_, i) => i !== idx))}
                    title="포털 삭제"
                    className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  value={item.url}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, url: e.target.value } : row))
                    )
                  }
                  placeholder="https://example.go.kr"
                  className="w-full px-2 py-1 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                />
              </div>
            ))}
            {draft.length === 0 && (
              <p className="py-3 text-center text-[11px] text-slate-400">
                등록된 포털이 없습니다. 아래에서 새 바로가기를 추가하세요.
              </p>
            )}
          </div>

          {/* Add new portal */}
          <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5">
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              새 포털 바로가기 추가
            </div>
            <div className="flex items-center gap-1.5">
              <select
                aria-label="새 포털 아이콘"
                value={newIcon}
                onChange={(e) => setNewIcon(e.target.value as PortalLink['iconKey'])}
                className="px-1.5 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 shrink-0"
              >
                {PORTAL_ICON_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                ref={nameInputRef}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddPortal();
                  }
                }}
                placeholder="사이트명"
                className="flex-1 min-w-0 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddPortal();
                  }
                }}
                placeholder="설명 (선택)"
                className="w-24 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shrink-0"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <input
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddPortal();
                  }
                }}
                placeholder="https:// 사이트 주소 입력"
                className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleAddPortal}
                className="inline-flex items-center gap-0.5 px-2.5 py-1 text-[11px] font-semibold rounded bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 shrink-0"
              >
                <Plus className="w-3 h-3" />
                추가
              </button>
            </div>
          </div>

          {urlError && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400">{urlError}</p>
          )}

          <div className="flex justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setUrlError(null);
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
      ) : portals.length === 0 ? (
        <div className="py-5 text-center text-xs text-slate-400">
          등록된 포털이 없습니다. 우측 상단 편집 아이콘으로 자주 쓰는 사이트를 추가하세요.
        </div>
      ) : (
        <>
          {reordering && (
            <p className="mt-2 text-[11px] text-teal-700 dark:text-teal-300 font-medium">
              각 포털 항목을 마우스로 끌어 원하는 위치에 놓아 순서를 변경하세요.
            </p>
          )}
          <div className={`grid ${embedded ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'} gap-1.5 ${embedded ? (reordering ? 'mt-2' : '') : 'mt-3'}`}>
            {portals.map((portal, index) =>
              reordering ? (
                <div
                  key={portal.id}
                  draggable
                  onDragStart={(e) => {
                    e.stopPropagation();
                    setDraggingId(portal.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', portal.id);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverId !== portal.id) {
                      setDragOverId(portal.id);
                    }
                  }}
                  onDragLeave={(e) => {
                    e.stopPropagation();
                    if (dragOverId === portal.id) {
                      setDragOverId(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const sourceId = draggingId || e.dataTransfer.getData('text/plain');
                    reorderPortalItems(sourceId, portal.id);
                    setDraggingId(null);
                    setDragOverId(null);
                  }}
                  onDragEnd={(e) => {
                    e.stopPropagation();
                    setDraggingId(null);
                    setDragOverId(null);
                  }}
                  className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg border select-none cursor-grab active:cursor-grabbing transition-all ${
                    draggingId === portal.id
                      ? 'opacity-45 border-dashed border-teal-500 bg-teal-50/40 dark:bg-teal-950/30'
                      : dragOverId === portal.id && draggingId && draggingId !== portal.id
                      ? 'border-teal-600 ring-2 ring-teal-500/35 bg-teal-50/70 dark:bg-teal-950/50 scale-[1.01]'
                      : 'border-teal-200/80 dark:border-teal-800/70 bg-slate-50/70 dark:bg-slate-800/40 hover:border-teal-500/70'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <GripVertical className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span className="text-slate-600 dark:text-slate-300 shrink-0">
                      <PortalIcon iconKey={portal.iconKey} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {portal.name}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {portal.shortDesc}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                    {index + 1}
                  </span>
                </div>
              ) : (
                <a
                  key={portal.id}
                  href={portal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800 hover:border-teal-600/50 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-slate-600 dark:text-slate-300 group-hover:text-teal-700 dark:group-hover:text-teal-400">
                      <PortalIcon iconKey={portal.iconKey} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {portal.name}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {portal.shortDesc}
                      </div>
                    </div>
                  </div>
                  <ExternalLink className="w-3 h-3 text-slate-300 dark:text-slate-600 group-hover:text-teal-700 shrink-0" />
                </a>
              )
            )}
          </div>
        </>
      )}
    </>
  );

  if (embedded) {
    return <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800">{content}</div>;
  }

  return (
    <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
      {content}
    </div>
  );
};
