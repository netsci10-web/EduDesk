import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  FilePlus2,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Pin,
  Plus,
  Strikethrough,
  Trash2,
  X,
} from 'lucide-react';
import type {
  StickyMemoItem,
  StickyNoteInkColor,
  StickyNotePaperColor,
} from '../types/widget';

export interface PaperColorPreset {
  id: StickyNotePaperColor;
  name: string;
  shortName: string;
  paperBg: string;
  stripBg: string;
  borderHex: string;
  foldHex: string;
}

export interface InkColorPreset {
  id: StickyNoteInkColor;
  name: string;
  hex: string;
  placeholderHex: string;
}

export interface StickyMemoPad {
  padId: string;
  sheets: StickyMemoItem[];
  activeSheetIndex: number;
}

// 시중 판매 포스트잇(Post-it) 메모지 색상 8종
export const STICKY_PAPER_COLORS: PaperColorPreset[] = [
  {
    id: 'canary',
    name: '카나리아 옐로우 (클래식 노랑)',
    shortName: '클래식 노랑',
    paperBg: '#FEF08A',
    stripBg: '#FDE047',
    borderHex: '#EAB308',
    foldHex: '#CA8A04',
  },
  {
    id: 'neon-pink',
    name: '네온 로즈 핑크 (형광 분홍)',
    shortName: '로즈 핑크',
    paperBg: '#FBCFE8',
    stripBg: '#F9A8D4',
    borderHex: '#EC4899',
    foldHex: '#DB2777',
  },
  {
    id: 'electric-blue',
    name: '일렉트릭 스카이 블루 (하늘색)',
    shortName: '스카이 블루',
    paperBg: '#BAE6FD',
    stripBg: '#7DD3FC',
    borderHex: '#0284C7',
    foldHex: '#0369A1',
  },
  {
    id: 'lime-green',
    name: '네온 라임 그린 (연두색)',
    shortName: '라임 그린',
    paperBg: '#D9F99D',
    stripBg: '#BEF264',
    borderHex: '#65A30D',
    foldHex: '#4D7C0F',
  },
  {
    id: 'sunburst-orange',
    name: '선버스트 피치 오렌지 (살구·주황)',
    shortName: '피치 오렌지',
    paperBg: '#FED7AA',
    stripBg: '#FDBA74',
    borderHex: '#EA580C',
    foldHex: '#C2410C',
  },
  {
    id: 'ultra-lavender',
    name: '울트라 라벤더 (연보라)',
    shortName: '라벤더',
    paperBg: '#E9D5FF',
    stripBg: '#D8B4FE',
    borderHex: '#9333EA',
    foldHex: '#7E22CE',
  },
  {
    id: 'aqua-mint',
    name: '아쿠아 민트 (민트 그린)',
    shortName: '아쿠아 민트',
    paperBg: '#A7F3D0',
    stripBg: '#6EE7B7',
    borderHex: '#059669',
    foldHex: '#047857',
  },
  {
    id: 'kraft-brown',
    name: '크래프트 빈티지 브라운 (크래프트지)',
    shortName: '크래프트지',
    paperBg: '#EAD7C0',
    stripBg: '#D8BE9E',
    borderHex: '#A16207',
    foldHex: '#854D0E',
  },
];

// 포스트잇 필기구 글씨(잉크) 색상 6종
export const STICKY_INK_COLORS: InkColorPreset[] = [
  {
    id: 'charcoal',
    name: '먹색 볼펜 (기본 검정)',
    hex: '#1E293B',
    placeholderHex: 'rgba(30, 41, 59, 0.45)',
  },
  {
    id: 'navy',
    name: '네이비 만년필 (진파랑)',
    hex: '#1E3A8A',
    placeholderHex: 'rgba(30, 58, 138, 0.45)',
  },
  {
    id: 'crimson',
    name: '빨간 채점펜 (중요 강조)',
    hex: '#B91C1C',
    placeholderHex: 'rgba(185, 28, 28, 0.45)',
  },
  {
    id: 'forest',
    name: '딥 그린 사인펜 (진초록)',
    hex: '#14532D',
    placeholderHex: 'rgba(20, 83, 45, 0.45)',
  },
  {
    id: 'purple',
    name: '바이올렛 잉크 (진보라)',
    hex: '#581C87',
    placeholderHex: 'rgba(88, 28, 135, 0.45)',
  },
  {
    id: 'espresso',
    name: '에스프레소 브라운 (갈색펜)',
    hex: '#5C2D0C',
    placeholderHex: 'rgba(92, 45, 12, 0.45)',
  },
];

const PADS_STORAGE_KEY = 'edudesk_sticky_memo_pads_v2';
const LEGACY_MEMOS_KEY = 'edudesk_sticky_memos_v1';
const SYNC_EVENT_NAME = 'edudesk-sticky-pads-sync';

const ALLOWED_TAGS = new Set([
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'DEL',
  'MARK',
  'UL',
  'OL',
  'LI',
  'BR',
  'DIV',
  'P',
  'SPAN',
  'BLOCKQUOTE',
]);

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function plainTextToSafeHtml(text: string): string {
  if (!text) return '';
  return escapeHtml(text).replace(/\r?\n/g, '<br>');
}

/**
 * Strict DOM allowlist sanitizer so only safe formatting tags are kept in sticky note rich text.
 */
function sanitizeStickyHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return plainTextToSafeHtml(rawHtml);
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${rawHtml}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtml(node.textContent ?? '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    const childrenHtml = Array.from(el.childNodes).map(walk).join('');

    if (!ALLOWED_TAGS.has(tag)) {
      return childrenHtml;
    }

    const lower = tag.toLowerCase();
    if (lower === 'br') return '<br>';

    // Allow only safe highlight background on <mark> or <span>
    if (lower === 'mark') {
      return `<mark style="background-color: rgba(255,255,255,0.58); color: inherit; border-radius: 3px; padding: 0 2px;">${childrenHtml}</mark>`;
    }
    if (lower === 'span') {
      const bg = el.style?.backgroundColor;
      if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
        return `<mark style="background-color: rgba(255,255,255,0.58); color: inherit; border-radius: 3px; padding: 0 2px;">${childrenHtml}</mark>`;
      }
      return childrenHtml;
    }

    return `<${lower}>${childrenHtml}</${lower}>`;
  };

  return Array.from(root.childNodes).map(walk).join('');
}

const INITIAL_STICKY_SHEETS: StickyMemoItem[] = [
  {
    id: 'memo-default-1',
    title: '아침 조회 · 전달사항',
    content:
      '1. 우유 급식 빈 팩 정리 안내\n2. 3교시 과학실 이동수업 준비물 챙기기\n3. 가정통신문 회신 미제출 학생 확인',
    contentHtml:
      '<ol><li>우유 급식 빈 팩 정리 안내</li><li><b>3교시 과학실 이동수업</b> 준비물 챙기기</li><li>가정통신문 회신 미제출 학생 확인</li></ol>',
    paperColor: 'canary',
    inkColor: 'charcoal',
    pinned: true,
    updatedAt: '오늘',
  },
  {
    id: 'memo-default-2',
    title: '급식·상담 체크 메모',
    content: '• 알레르기 주의 반찬 배식 지도\n• 방과후 학부모 전화 상담 (15:30)',
    contentHtml:
      '<ul><li>알레르기 주의 반찬 배식 지도</li><li>방과후 학부모 전화 상담 (<b>15:30</b>)</li></ul>',
    paperColor: 'neon-pink',
    inkColor: 'crimson',
    pinned: false,
    updatedAt: '오늘',
  },
];

function formatShortTime(): string {
  const d = new Date();
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

function loadStickyPadsFromStorage(): StickyMemoPad[] {
  try {
    const rawPads = localStorage.getItem(PADS_STORAGE_KEY);
    if (rawPads) {
      const parsed = JSON.parse(rawPads) as StickyMemoPad[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((pad, idx) => ({
          padId: pad.padId || (idx === 0 ? 'stickyMemo' : `stickyMemo_${idx + 1}`),
          sheets:
            Array.isArray(pad.sheets) && pad.sheets.length > 0
              ? pad.sheets
              : [INITIAL_STICKY_SHEETS[0]],
          activeSheetIndex: Math.max(
            0,
            Math.min(
              typeof pad.activeSheetIndex === 'number' ? pad.activeSheetIndex : 0,
              Math.max(0, (pad.sheets?.length || 1) - 1)
            )
          ),
        }));
      }
    }

    const legacyRaw = localStorage.getItem(LEGACY_MEMOS_KEY);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw) as StickyMemoItem[];
      if (Array.isArray(legacyParsed) && legacyParsed.length > 0) {
        const migrated: StickyMemoPad[] = [
          {
            padId: 'stickyMemo',
            sheets: legacyParsed,
            activeSheetIndex: 0,
          },
        ];
        localStorage.setItem(PADS_STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch {
    // Fallback to default pad
  }

  return [
    {
      padId: 'stickyMemo',
      sheets: INITIAL_STICKY_SHEETS,
      activeSheetIndex: 0,
    },
  ];
}

function saveStickyPadsToStorage(pads: StickyMemoPad[]) {
  try {
    localStorage.setItem(PADS_STORAGE_KEY, JSON.stringify(pads));
    window.dispatchEvent(new CustomEvent(SYNC_EVENT_NAME));
  } catch {
    // Ignore storage errors
  }
}

export function isStickyMemoWidgetId(id: string): boolean {
  return id === 'stickyMemo' || id.startsWith('stickyMemo_');
}

export function useStickyMemoPads() {
  const [pads, setPads] = useState<StickyMemoPad[]>(() => loadStickyPadsFromStorage());

  useEffect(() => {
    const handleSync = () => {
      const latest = loadStickyPadsFromStorage();
      setPads((prev) => {
        if (JSON.stringify(prev) === JSON.stringify(latest)) return prev;
        return latest;
      });
    };
    window.addEventListener(SYNC_EVENT_NAME, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(SYNC_EVENT_NAME, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const updatePads = useCallback((updater: (prev: StickyMemoPad[]) => StickyMemoPad[]) => {
    const current = loadStickyPadsFromStorage();
    const next = updater(current);
    setPads(next);
    saveStickyPadsToStorage(next);
  }, []);

  // "+ 새메모" 클릭 시 대시보드에 새로운 포스트잇 위젯 카드를 추가
  const addNewStickyWidget = useCallback(() => {
    let createdPadId = '';
    updatePads((prev) => {
      const nextColor =
        STICKY_PAPER_COLORS[prev.length % STICKY_PAPER_COLORS.length]?.id ?? 'neon-pink';
      createdPadId = `stickyMemo_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 5)}`;
      const newSheet: StickyMemoItem = {
        id: `sheet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: `포스트잇 메모 #${prev.length + 1}`,
        content: '',
        contentHtml: '',
        paperColor: nextColor,
        inkColor: 'charcoal',
        pinned: false,
        updatedAt: formatShortTime(),
      };
      return [
        ...prev,
        {
          padId: createdPadId,
          sheets: [newSheet],
          activeSheetIndex: 0,
        },
      ];
    });
    return createdPadId;
  }, [updatePads]);

  // 추가된 포스트잇 위젯 카드 삭제 (최소 1개의 기본 위젯은 유지)
  const removeStickyWidget = useCallback(
    (targetPadId: string) => {
      updatePads((prev) => {
        if (prev.length <= 1) return prev;
        const filtered = prev.filter((p) => p.padId !== targetPadId);
        if (filtered.length === 0) return prev;
        if (!filtered.some((p) => p.padId === 'stickyMemo')) {
          filtered[0] = { ...filtered[0], padId: 'stickyMemo' };
        }
        return filtered;
      });
    },
    [updatePads]
  );

  return {
    pads,
    updatePads,
    addNewStickyWidget,
    removeStickyWidget,
  };
}

interface StickyMemoWidgetCardProps {
  padId?: string;
  compact?: boolean;
}

export const StickyMemoWidgetCard: React.FC<StickyMemoWidgetCardProps> = ({
  padId = 'stickyMemo',
  compact = false,
}) => {
  const { pads, updatePads, addNewStickyWidget, removeStickyWidget } = useStickyMemoPads();
  const [openColorPicker, setOpenColorPicker] = useState<'paper' | 'ink' | null>(null);
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    strike: false,
    ul: false,
    ol: false,
    highlight: false,
  });

  const pickerContainerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastRenderedSheetKeyRef = useRef<string>('');

  useEffect(() => {
    if (!openColorPicker) return;
    const handleOutside = (e: MouseEvent) => {
      if (pickerContainerRef.current && !pickerContainerRef.current.contains(e.target as Node)) {
        setOpenColorPicker(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openColorPicker]);

  const padIndex = useMemo(() => {
    const idx = pads.findIndex((p) => p.padId === padId);
    return idx >= 0 ? idx : 0;
  }, [pads, padId]);

  const currentPad: StickyMemoPad = pads[padIndex] ??
    pads[0] ?? {
      padId: 'stickyMemo',
      sheets: INITIAL_STICKY_SHEETS,
      activeSheetIndex: 0,
    };

  const totalSheets = currentPad.sheets.length;
  const safeSheetIndex = Math.max(0, Math.min(currentPad.activeSheetIndex, totalSheets - 1));
  const activeMemo: StickyMemoItem = currentPad.sheets[safeSheetIndex] ?? currentPad.sheets[0];

  const activePaper = useMemo(() => {
    return (
      STICKY_PAPER_COLORS.find((c) => c.id === activeMemo?.paperColor) ?? STICKY_PAPER_COLORS[0]
    );
  }, [activeMemo?.paperColor]);

  const activeInk = useMemo(() => {
    return STICKY_INK_COLORS.find((c) => c.id === activeMemo?.inkColor) ?? STICKY_INK_COLORS[0];
  }, [activeMemo?.inkColor]);

  const resolvedSafeHtml = useMemo(() => {
    if (!activeMemo) return '';
    if (typeof activeMemo.contentHtml === 'string') {
      return sanitizeStickyHtml(activeMemo.contentHtml);
    }
    return plainTextToSafeHtml(activeMemo.content);
  }, [activeMemo]);

  // Sync contentEditable DOM when switching sheets or receiving external updates while not focused
  useEffect(() => {
    const el = editorRef.current;
    if (!el || !activeMemo) return;
    const sheetKey = `${currentPad.padId}:${activeMemo.id}`;
    const isFocused = document.activeElement === el;
    if (lastRenderedSheetKeyRef.current !== sheetKey || !isFocused) {
      if (el.innerHTML !== resolvedSafeHtml) {
        el.innerHTML = resolvedSafeHtml;
      }
      lastRenderedSheetKeyRef.current = sheetKey;
    }
  }, [currentPad.padId, activeMemo, resolvedSafeHtml]);

  const refreshToolbarState = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) return;
    try {
      const anchorEl =
        sel.anchorNode?.nodeType === Node.ELEMENT_NODE
          ? (sel.anchorNode as HTMLElement)
          : sel.anchorNode?.parentElement;
      const inMark = Boolean(anchorEl?.closest('mark'));
      setActiveFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        strike: document.queryCommandState('strikeThrough'),
        ul: document.queryCommandState('insertUnorderedList'),
        ol: document.queryCommandState('insertOrderedList'),
        highlight: inMark,
      });
    } catch {
      // Ignore queryCommandState errors
    }
  }, []);

  useEffect(() => {
    const onSelChange = () => refreshToolbarState();
    document.addEventListener('selectionchange', onSelChange);
    return () => document.removeEventListener('selectionchange', onSelChange);
  }, [refreshToolbarState]);

  // 현재 위젯 내 페이지 이동 (< 1/3 > 화살표)
  const handleSelectSheetIndex = (nextIdx: number) => {
    updatePads((prev) =>
      prev.map((pad) => {
        if (pad.padId !== currentPad.padId) return pad;
        const count = pad.sheets.length;
        if (count <= 1) return { ...pad, activeSheetIndex: 0 };
        const wrapped = ((nextIdx % count) + count) % count;
        return {
          ...pad,
          activeSheetIndex: wrapped,
        };
      })
    );
  };

  // 현재 위젯 안에 새 메모장(다음 장) 1장 추가
  const handleAddSheetInThisWidget = () => {
    updatePads((prev) =>
      prev.map((pad) => {
        if (pad.padId !== currentPad.padId) return pad;
        const nextPaper =
          STICKY_PAPER_COLORS[pad.sheets.length % STICKY_PAPER_COLORS.length]?.id ??
          activeMemo?.paperColor ??
          'canary';
        const newSheet: StickyMemoItem = {
          id: `sheet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: `메모 ${pad.sheets.length + 1}장`,
          content: '',
          contentHtml: '',
          paperColor: nextPaper,
          inkColor: activeMemo?.inkColor ?? 'charcoal',
          pinned: false,
          updatedAt: formatShortTime(),
        };
        const nextSheets = [...pad.sheets, newSheet];
        return {
          ...pad,
          sheets: nextSheets,
          activeSheetIndex: nextSheets.length - 1,
        };
      })
    );
  };

  // 현재 장 내용/색상 수정
  const handleUpdateActiveSheet = useCallback(
    (patch: Partial<StickyMemoItem>) => {
      if (!activeMemo) return;
      updatePads((prev) =>
        prev.map((pad) => {
          if (pad.padId !== currentPad.padId) return pad;
          const nextSheets = pad.sheets.map((s, idx) =>
            idx === safeSheetIndex ? { ...s, ...patch, updatedAt: formatShortTime() } : s
          );
          return {
            ...pad,
            sheets: nextSheets,
          };
        })
      );
    },
    [activeMemo, currentPad.padId, safeSheetIndex, updatePads]
  );

  const syncEditorContentToState = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const cleanedHtml = sanitizeStickyHtml(el.innerHTML);
    const plain = (el.innerText || '').replace(/\u00A0/g, ' ').trimEnd();
    handleUpdateActiveSheet({
      content: plain,
      contentHtml: cleanedHtml,
    });
  }, [handleUpdateActiveSheet]);

  const applyEditorCommand = (
    cmd: 'bold' | 'italic' | 'strikeThrough' | 'insertUnorderedList' | 'insertOrderedList' | 'highlight' | 'clear'
  ) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();

    if (cmd === 'highlight') {
      const sel = window.getSelection();
      const anchorEl =
        sel?.anchorNode?.nodeType === Node.ELEMENT_NODE
          ? (sel.anchorNode as HTMLElement)
          : sel?.anchorNode?.parentElement;
      const existingMark = anchorEl?.closest('mark');
      if (existingMark && el.contains(existingMark)) {
        const parent = existingMark.parentNode;
        while (existingMark.firstChild) {
          parent?.insertBefore(existingMark.firstChild, existingMark);
        }
        parent?.removeChild(existingMark);
      } else if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        const range = sel.getRangeAt(0);
        if (el.contains(range.commonAncestorContainer)) {
          const mark = document.createElement('mark');
          mark.style.backgroundColor = 'rgba(255,255,255,0.58)';
          mark.style.color = 'inherit';
          mark.style.borderRadius = '3px';
          mark.style.padding = '0 2px';
          try {
            range.surroundContents(mark);
          } catch {
            const frag = range.extractContents();
            mark.appendChild(frag);
            range.insertNode(mark);
          }
          sel.removeAllRanges();
          const afterRange = document.createRange();
          afterRange.selectNodeContents(mark);
          afterRange.collapse(false);
          sel.addRange(afterRange);
        }
      } else {
        document.execCommand('hiliteColor', false, 'rgba(255,255,255,0.58)');
      }
      syncEditorContentToState();
      refreshToolbarState();
      return;
    }

    if (cmd === 'clear') {
      document.execCommand('removeFormat', false);
      // Also unwrap any <mark> around selection
      const sel = window.getSelection();
      const anchorEl =
        sel?.anchorNode?.nodeType === Node.ELEMENT_NODE
          ? (sel.anchorNode as HTMLElement)
          : sel?.anchorNode?.parentElement;
      const existingMark = anchorEl?.closest('mark');
      if (existingMark && el.contains(existingMark)) {
        const parent = existingMark.parentNode;
        while (existingMark.firstChild) {
          parent?.insertBefore(existingMark.firstChild, existingMark);
        }
        parent?.removeChild(existingMark);
      }
      syncEditorContentToState();
      refreshToolbarState();
      return;
    }

    document.execCommand(cmd, false);
    syncEditorContentToState();
    refreshToolbarState();
  };

  // 현재 장을 맨 앞(1장)으로 고정
  const handleTogglePinCurrentSheet = () => {
    if (!activeMemo) return;
    updatePads((prev) =>
      prev.map((pad) => {
        if (pad.padId !== currentPad.padId) return pad;
        const nextPinned = !activeMemo.pinned;
        const updatedSheet: StickyMemoItem = {
          ...activeMemo,
          pinned: nextPinned,
          updatedAt: formatShortTime(),
        };
        if (nextPinned && safeSheetIndex > 0) {
          const remaining = pad.sheets.filter((_, idx) => idx !== safeSheetIndex);
          return {
            ...pad,
            sheets: [updatedSheet, ...remaining],
            activeSheetIndex: 0,
          };
        }
        return {
          ...pad,
          sheets: pad.sheets.map((s, idx) => (idx === safeSheetIndex ? updatedSheet : s)),
        };
      })
    );
  };

  // 현재 장 삭제
  const handleDeleteCurrentSheet = () => {
    if (totalSheets <= 1 && pads.length > 1) {
      removeStickyWidget(currentPad.padId);
      return;
    }
    updatePads((prev) =>
      prev.map((pad) => {
        if (pad.padId !== currentPad.padId) return pad;
        const nextSheets = pad.sheets.filter((_, idx) => idx !== safeSheetIndex);
        if (nextSheets.length === 0) {
          return {
            ...pad,
            sheets: [
              {
                id: `sheet-${Date.now()}`,
                title: '새 포스트잇 메모',
                content: '',
                contentHtml: '',
                paperColor: activeMemo?.paperColor ?? 'canary',
                inkColor: activeMemo?.inkColor ?? 'charcoal',
                pinned: false,
                updatedAt: formatShortTime(),
              },
            ],
            activeSheetIndex: 0,
          };
        }
        return {
          ...pad,
          sheets: nextSheets,
          activeSheetIndex: Math.max(0, Math.min(safeSheetIndex, nextSheets.length - 1)),
        };
      })
    );
  };

  const cycleFontSize = () => {
    setFontSize((prev) => (prev === 'sm' ? 'md' : prev === 'md' ? 'lg' : 'sm'));
  };

  const fontSizeClass =
    fontSize === 'lg'
      ? 'text-[14px] leading-relaxed'
      : fontSize === 'sm'
      ? 'text-[12px] leading-snug'
      : 'text-[13px] leading-relaxed';

  const isEmptyContent = !activeMemo?.content?.trim();

  if (!activeMemo) return null;

  return (
    <section
      style={{
        backgroundColor: activePaper.paperBg,
        borderColor: activePaper.borderHex,
        color: activeInk.hex,
      }}
      className="relative h-full rounded-b-2xl rounded-t-lg border shadow-[0_8px_18px_-6px_rgba(15,23,42,0.18)] overflow-hidden flex flex-col justify-between transition-colors"
    >
      {/* Top Post-it Adhesive Strip: Title + [T 글자색원] + [B 배경색원] + [+ 새메모] in ONE line */}
      <div
        ref={pickerContainerRef}
        style={{
          backgroundColor: activePaper.stripBg,
          borderBottomColor: `${activePaper.borderHex}55`,
        }}
        className="px-3 py-2 border-b flex items-center justify-between gap-1.5"
      >
        <input
          type="text"
          value={activeMemo.title}
          onChange={(e) => handleUpdateActiveSheet({ title: e.target.value })}
          placeholder="포스트잇 메모 제목..."
          aria-label="포스트잇 메모 제목"
          style={{ color: activeInk.hex }}
          className="flex-1 min-w-[60px] bg-transparent text-[13px] font-extrabold tracking-tight focus:outline-none placeholder:opacity-50 truncate"
        />

        {/* Single-Line Controls: T(글자색 원) -> B(배경색 원) -> +새메모 */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* 1. T + 글자색 원 (배경색 원 앞에 배치) */}
          <div className="inline-flex items-center gap-0.5">
            <span
              className="text-[10px] font-black select-none opacity-80 leading-none"
              style={{ color: activeInk.hex }}
            >
              T
            </span>
            {openColorPicker === 'ink' ? (
              <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/95 dark:bg-slate-900/95 border border-black/15 shadow-xs">
                {STICKY_INK_COLORS.map((ink) => {
                  const selected = activeMemo.inkColor === ink.id;
                  return (
                    <button
                      key={ink.id}
                      type="button"
                      onClick={() => {
                        handleUpdateActiveSheet({ inkColor: ink.id });
                        setOpenColorPicker(null);
                      }}
                      title={`글씨 색상: ${ink.name}`}
                      style={{ backgroundColor: ink.hex }}
                      className={`w-4 h-4 rounded-full border border-white/80 flex items-center justify-center text-white transition-transform ${
                        selected ? 'scale-115 ring-1 ring-slate-900/50' : 'hover:scale-110'
                      }`}
                    >
                      {selected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setOpenColorPicker((prev) => (prev === 'ink' ? null : 'ink'))}
                title={`글씨 색상 변경 (${activeInk.name})`}
                style={{ backgroundColor: activeInk.hex }}
                className="w-4 h-4 rounded-full border-2 border-white/90 shadow-2xs hover:scale-110 transition-transform shrink-0"
              />
            )}
          </div>

          {/* 2. B + 배경색 원 */}
          <div className="inline-flex items-center gap-0.5">
            <span
              className="text-[10px] font-black select-none opacity-80 leading-none"
              style={{ color: activeInk.hex }}
            >
              B
            </span>
            {openColorPicker === 'paper' ? (
              <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/95 dark:bg-slate-900/95 border border-black/15 shadow-xs">
                {STICKY_PAPER_COLORS.map((preset) => {
                  const selected = activeMemo.paperColor === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        handleUpdateActiveSheet({ paperColor: preset.id });
                        setOpenColorPicker(null);
                      }}
                      title={`메모지 색상: ${preset.name}`}
                      style={{
                        backgroundColor: preset.paperBg,
                        borderColor: selected ? '#0F172A' : preset.borderHex,
                      }}
                      className={`w-4 h-4 rounded-full border flex items-center justify-center transition-transform ${
                        selected ? 'scale-115 ring-1 ring-slate-900/40' : 'hover:scale-110'
                      }`}
                    >
                      {selected && <Check className="w-2.5 h-2.5 text-slate-900 stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setOpenColorPicker((prev) => (prev === 'paper' ? null : 'paper'))
                }
                title={`메모지 배경색 변경 (${activePaper.shortName})`}
                style={{
                  backgroundColor: activePaper.paperBg,
                  borderColor: activeInk.hex,
                }}
                className="w-4 h-4 rounded-full border-2 shadow-2xs hover:scale-110 transition-transform shrink-0"
              />
            )}
          </div>

          {/* 3. "+ 새메모" Button (adds a new Post-it widget onto the dashboard) */}
          <button
            type="button"
            onClick={() => addNewStickyWidget()}
            title="대시보드에 새로운 포스트잇 메모 위젯 추가"
            style={{
              borderColor: `${activeInk.hex}35`,
              color: activeInk.hex,
            }}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-white/65 hover:bg-white/95 border text-[10px] font-bold shadow-2xs transition-colors shrink-0"
          >
            <Plus className="w-3 h-3 stroke-[2.5]" />
            <span>새메모</span>
          </button>

          {pads.length > 1 && (
            <button
              type="button"
              onClick={() => removeStickyWidget(currentPad.padId)}
              title="이 포스트잇 위젯 닫기"
              style={{ color: activeInk.hex }}
              className="p-0.5 rounded opacity-60 hover:opacity-100 hover:bg-black/10 transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Post-it Rich-Text Editor Area */}
      <div className="px-3.5 pt-2.5 pb-2.5 flex-1 flex flex-col justify-between gap-2">
        {/* Compact Rich-Text Formatting Bar (B, I, S, Bullet List, Numbered List | Highlight, Clear) */}
        <div className="inline-flex items-center self-start gap-0.5 px-1.5 py-1 rounded-xl bg-white/85 border border-black/10 shadow-[0_2px_6px_rgba(15,23,42,0.08)] text-slate-800">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyEditorCommand('bold')}
            title="굵게 (Ctrl+B)"
            className={`p-1 rounded-md transition-colors ${
              activeFormats.bold
                ? 'bg-slate-900 text-white'
                : 'hover:bg-slate-200/80 text-slate-800'
            }`}
          >
            <Bold className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyEditorCommand('italic')}
            title="기울임 (Ctrl+I)"
            className={`p-1 rounded-md transition-colors ${
              activeFormats.italic
                ? 'bg-slate-900 text-white'
                : 'hover:bg-slate-200/80 text-slate-800'
            }`}
          >
            <Italic className="w-3.5 h-3.5 stroke-[2.2]" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyEditorCommand('strikeThrough')}
            title="취소선"
            className={`p-1 rounded-md transition-colors ${
              activeFormats.strike
                ? 'bg-slate-900 text-white'
                : 'hover:bg-slate-200/80 text-slate-800'
            }`}
          >
            <Strikethrough className="w-3.5 h-3.5 stroke-[2.2]" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyEditorCommand('insertUnorderedList')}
            title="글머리 기호 목록"
            className={`p-1 rounded-md transition-colors ${
              activeFormats.ul
                ? 'bg-slate-900 text-white'
                : 'hover:bg-slate-200/80 text-slate-800'
            }`}
          >
            <List className="w-3.5 h-3.5 stroke-[2.2]" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyEditorCommand('insertOrderedList')}
            title="번호 매기기 목록"
            className={`p-1 rounded-md transition-colors ${
              activeFormats.ol
                ? 'bg-slate-900 text-white'
                : 'hover:bg-slate-200/80 text-slate-800'
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5 stroke-[2.2]" />
          </button>

          <span className="w-px h-3.5 bg-slate-300 mx-1" aria-hidden="true" />

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyEditorCommand('highlight')}
            title="선택 영역 형광펜 강조"
            className={`p-1 rounded-md transition-colors ${
              activeFormats.highlight
                ? 'bg-amber-400 text-slate-900'
                : 'hover:bg-slate-200/80 text-slate-700'
            }`}
          >
            <Highlighter className="w-3.5 h-3.5 stroke-[2.2]" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyEditorCommand('clear')}
            title="서식 지우기"
            className="p-1 rounded-md hover:bg-slate-200/80 text-slate-600 transition-colors"
          >
            <Eraser className="w-3.5 h-3.5 stroke-[2.2]" />
          </button>
        </div>

        {/* Rich-Text Writing Surface */}
        <div className="relative flex-1 min-h-[112px]">
          {isEmptyContent && (
            <div
              aria-hidden="true"
              style={{ color: activeInk.placeholderHex }}
              className={`pointer-events-none absolute inset-0 select-none ${fontSizeClass}`}
            >
              여기에 포스트잇 메모를 자유롭게 적어보세요... (드래그 후 위 에디터로 굵게·기울임·목록 적용)
            </div>
          )}
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="포스트잇 메모 내용"
            onInput={syncEditorContentToState}
            onBlur={syncEditorContentToState}
            onKeyUp={refreshToolbarState}
            onMouseUp={refreshToolbarState}
            onPaste={(e) => {
              e.preventDefault();
              const text = e.clipboardData.getData('text/plain');
              document.execCommand('insertText', false, text);
              syncEditorContentToState();
            }}
            style={{ color: activeInk.hex }}
            className={`w-full h-full min-h-[112px] ${
              compact ? 'max-h-[210px]' : 'max-h-[260px]'
            } overflow-y-auto widget-scroll font-medium focus:outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5 [&_b]:font-extrabold [&_strong]:font-extrabold [&_s]:line-through [&_strike]:line-through [&_i]:italic [&_em]:italic ${fontSizeClass}`}
          />
        </div>

        {/* Bottom Bar INSIDE Post-it: <1/3> Sheet Navigation + Add Sheet + Font Size + Smaller Timestamp + Pin/Delete */}
        <div className="pt-1.5 border-t border-black/10 flex items-center justify-between gap-1.5 pr-3">
          {/* Left: <1/3> Sheet Flipper + "+장" Add Sheet */}
          <div className="flex items-center gap-1">
            <div
              className="inline-flex items-center rounded-md bg-black/10 px-1 py-0.5 font-mono text-[10px] font-bold"
              title={`이 포스트잇의 메모장 (${safeSheetIndex + 1}/${totalSheets})`}
            >
              <button
                type="button"
                onClick={() => handleSelectSheetIndex(safeSheetIndex - 1)}
                disabled={totalSheets <= 1}
                aria-label="이전 장"
                title="이전 장 (<)"
                className="p-0.5 hover:bg-black/10 rounded disabled:opacity-35 transition-colors"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>
              <span className="px-1 tabular-nums select-none">
                {safeSheetIndex + 1}/{totalSheets}
              </span>
              <button
                type="button"
                onClick={() => handleSelectSheetIndex(safeSheetIndex + 1)}
                disabled={totalSheets <= 1}
                aria-label="다음 장"
                title="다음 장 (>)"
                className="p-0.5 hover:bg-black/10 rounded disabled:opacity-35 transition-colors"
              >
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleAddSheetInThisWidget}
              title="이 포스트잇 안에 다음 장 추가"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-black/10 hover:bg-black/15 text-[10px] font-bold transition-colors"
            >
              <FilePlus2 className="w-2.5 h-2.5" />
              <span>+장</span>
            </button>

            <button
              type="button"
              onClick={cycleFontSize}
              title={`글자 크기 변경 (현재: ${
                fontSize === 'sm' ? '작게' : fontSize === 'md' ? '보통' : '크게'
              })`}
              className="px-1.5 py-0.5 rounded-md bg-black/10 hover:bg-black/15 text-[10px] font-bold transition-colors"
            >
              {fontSize === 'sm' ? '가-' : fontSize === 'md' ? '가' : '가+'}
            </button>
          </div>

          {/* Right: Smaller Saved Date/Time + Pin + Delete Sheet */}
          <div className="flex items-center gap-1 shrink-0">
            <span className="font-mono tabular-nums text-[9px] opacity-55 tracking-tight">
              {activeMemo.updatedAt}
            </span>

            <button
              type="button"
              onClick={handleTogglePinCurrentSheet}
              title={activeMemo.pinned ? '고정핀 해제' : '이 장을 1페이지로 고정'}
              className={`p-0.5 rounded hover:bg-black/10 transition-colors ${
                activeMemo.pinned ? 'opacity-100' : 'opacity-50 hover:opacity-100'
              }`}
            >
              <Pin className={`w-3 h-3 ${activeMemo.pinned ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleDeleteCurrentSheet}
              title={
                totalSheets > 1
                  ? '현재 장 삭제'
                  : pads.length > 1
                  ? '이 포스트잇 위젯 삭제'
                  : '현재 메모 비우기'
              }
              className="p-0.5 rounded opacity-50 hover:opacity-100 hover:bg-black/10 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Folded Post-it Corner Visual */}
      <div
        aria-hidden="true"
        style={{
          borderTopColor: activePaper.foldHex,
          borderLeftColor: activePaper.foldHex,
          borderRightColor: 'transparent',
          borderBottomColor: 'transparent',
        }}
        className="absolute bottom-0 right-0 w-0 h-0 border-t-[10px] border-l-[10px] border-r-[10px] border-b-[10px] opacity-45 pointer-events-none"
      />
    </section>
  );
};
