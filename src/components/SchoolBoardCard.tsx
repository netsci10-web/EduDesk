import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  LogIn,
  MessageSquare,
  Pin,
  PinOff,
  Plus,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { SchoolBoardCategory, SchoolBoardPost } from '../types/widget';

const BOARD_CATEGORIES: SchoolBoardCategory[] = ['공지', '협조', '자료', '자유'];

const CATEGORY_TEXT_CLASS: Record<SchoolBoardCategory, string> = {
  공지: 'text-rose-700 dark:text-rose-400',
  협조: 'text-amber-700 dark:text-amber-400',
  자료: 'text-teal-700 dark:text-teal-400',
  자유: 'text-slate-600 dark:text-slate-400',
};

function formatPostTimestamp(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (sameDay) return `오늘 ${hh}:${mm}`;
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${m}.${day} ${hh}:${mm}`;
}

export interface SchoolBoardCardProps {
  schoolName: string;
  shareStatus: 'live' | 'login-needed' | 'school-needed';
  memberCount: number;
  currentUserUid?: string;
  posts: SchoolBoardPost[];
  onCreatePost: (draft: {
    category: SchoolBoardCategory;
    title: string;
    content: string;
    pinned: boolean;
  }) => Promise<void>;
  onUpdatePost: (
    postId: string,
    patch: {
      category: SchoolBoardCategory;
      title: string;
      content: string;
      pinned: boolean;
    }
  ) => Promise<void>;
  onTogglePinPost: (postId: string, nextPinned: boolean) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onOpenSettings: () => void;
  onSignInGoogle: () => void;
}

export const SchoolBoardCard: React.FC<SchoolBoardCardProps> = ({
  schoolName,
  shareStatus,
  memberCount,
  currentUserUid,
  posts,
  onCreatePost,
  onUpdatePost,
  onTogglePinPost,
  onDeletePost,
  onOpenSettings,
  onSignInGoogle,
}) => {
  const [filterCategory, setFilterCategory] = useState<'전체' | SchoolBoardCategory>('전체');
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Compose / Edit state
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [draftCategory, setDraftCategory] = useState<SchoolBoardCategory>('공지');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftPinned, setDraftPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filteredPosts = useMemo(() => {
    if (filterCategory === '전체') return posts;
    return posts.filter((p) => p.category === filterCategory);
  }, [posts, filterCategory]);

  const openNewComposer = () => {
    setEditingPostId(null);
    setDraftCategory(filterCategory === '전체' ? '공지' : filterCategory);
    setDraftTitle('');
    setDraftContent('');
    setDraftPinned(false);
    setFormError(null);
    setComposerOpen(true);
  };

  const openEditComposer = (post: SchoolBoardPost) => {
    setEditingPostId(post.id);
    setDraftCategory(post.category);
    setDraftTitle(post.title);
    setDraftContent(post.content);
    setDraftPinned(post.pinned);
    setFormError(null);
    setComposerOpen(true);
  };

  const closeComposer = () => {
    setComposerOpen(false);
    setEditingPostId(null);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const titleTrim = draftTitle.trim();
    const contentTrim = draftContent.trim();
    if (!titleTrim) {
      setFormError('제목을 입력해 주세요.');
      return;
    }
    if (!contentTrim) {
      setFormError('내용을 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      if (editingPostId) {
        await onUpdatePost(editingPostId, {
          category: draftCategory,
          title: titleTrim.slice(0, 120),
          content: contentTrim.slice(0, 2000),
          pinned: draftPinned,
        });
      } else {
        await onCreatePost({
          category: draftCategory,
          title: titleTrim.slice(0, 120),
          content: contentTrim.slice(0, 2000),
          pinned: draftPinned,
        });
      }
      closeComposer();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '게시글 저장에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async (postId: string) => {
    setSubmitting(true);
    try {
      await onDeletePost(postId);
      setConfirmDeleteId(null);
      if (expandedPostId === postId) setExpandedPostId(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              교직원 공유 게시판
            </h2>
            {shareStatus === 'live' && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Users className="w-2.5 h-2.5" />
                실시간 연동{memberCount > 0 ? ` · ${memberCount}명` : ''}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {shareStatus === 'live'
              ? `${schoolName} 교직원 공지·협조·자료 공유 (${posts.length}건)`
              : shareStatus === 'login-needed'
              ? `${schoolName} 로그인 시 같은 학교 교직원과 실시간 연동`
              : '학교 선택 및 로그인 시 같은 학교 교직원과 실시간 연동'}
          </p>
        </div>

        {shareStatus === 'live' && (
          <button
            type="button"
            onClick={() => (composerOpen && !editingPostId ? closeComposer() : openNewComposer())}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-colors ${
              composerOpen && !editingPostId
                ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {composerOpen && !editingPostId ? (
              <>
                <X className="w-3.5 h-3.5" />
                닫기
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                글쓰기
              </>
            )}
          </button>
        )}
      </div>

      {/* Connection Gate: school-needed or login-needed */}
      {shareStatus !== 'live' ? (
        <div className="py-6 px-3 text-center space-y-2.5">
          <div className="w-8 h-8 mx-auto rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center">
            <MessageSquare className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {shareStatus === 'school-needed'
                ? '학교를 먼저 선택해 주세요'
                : 'Google 로그인 후 학교 게시판이 연동됩니다'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {shareStatus === 'school-needed'
                ? '같은 NEIS 학교 코드로 연결된 교직원끼리만 안전하게 게시판 글이 실시간 공유됩니다.'
                : `${schoolName}에 접속한 교직원들과 공지·협조·자료를 실시간으로 주고받을 수 있습니다.`}
            </p>
          </div>
          {shareStatus === 'school-needed' ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800"
            >
              <Settings className="w-3.5 h-3.5" />
              대시보드 설정에서 학교 선택
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90"
            >
              <LogIn className="w-3.5 h-3.5" />
              Google 로그인 · 게시판 연동
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Category filter bar */}
          <div className="flex items-center gap-1 mt-2.5 overflow-x-auto pb-0.5">
            {(['전체', ...BOARD_CATEGORIES] as const).map((cat) => {
              const count =
                cat === '전체'
                  ? posts.length
                  : posts.filter((p) => p.category === cat).length;
              const active = filterCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat}
                  {count > 0 && (
                    <span
                      className={`ml-1 font-mono tabular-nums text-[10px] ${
                        active ? 'opacity-80' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Inline Composer / Editor */}
          {composerOpen && (
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="mt-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  {BOARD_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setDraftCategory(cat)}
                      className={`px-2 py-0.5 text-[11px] font-medium rounded border transition-colors ${
                        draftCategory === cat
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={draftPinned}
                    onChange={(e) => setDraftPinned(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  상단 고정
                </label>
              </div>

              <input
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                maxLength={120}
                placeholder="게시글 제목을 입력하세요"
                className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
              />

              <textarea
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                maxLength={2000}
                rows={3}
                placeholder="같은 학교 교직원들과 공유할 전달사항, 협조 요청, 자료 안내 등을 작성하세요"
                className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600 resize-y leading-relaxed"
              />

              {formError && (
                <p className="text-[11px] text-rose-700 dark:text-rose-400">{formError}</p>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono tabular-nums text-slate-400">
                  {draftContent.length}/2000
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={closeComposer}
                    className="px-2.5 py-1 text-xs rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-3 py-1 text-xs font-semibold rounded-md bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    {submitting ? '저장 중…' : editingPostId ? '수정 저장' : '게시글 등록'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Post List */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 mt-2 max-h-80 overflow-y-auto widget-scroll pr-0.5">
            {filteredPosts.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 space-y-1.5">
                <p>
                  {filterCategory === '전체'
                    ? '아직 등록된 교직원 게시글이 없습니다.'
                    : `'${filterCategory}' 분류에 등록된 글이 없습니다.`}
                </p>
                {!composerOpen && (
                  <button
                    type="button"
                    onClick={openNewComposer}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    <Plus className="w-3 h-3" />
                    첫 게시글 작성하기
                  </button>
                )}
              </div>
            ) : (
              filteredPosts.map((post) => {
                const isExpanded = expandedPostId === post.id;
                const isAuthor = Boolean(currentUserUid && post.authorUid === currentUserUid);
                return (
                  <div
                    key={post.id}
                    className={`py-2.5 transition-colors ${
                      post.pinned
                        ? 'bg-amber-50/45 dark:bg-amber-950/20 -mx-1.5 px-1.5 rounded-lg my-0.5'
                        : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedPostId((cur) => (cur === post.id ? null : post.id));
                        setConfirmDeleteId(null);
                      }}
                      className="w-full text-left flex items-start justify-between gap-2 group"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-1.5">
                          {post.pinned && (
                            <Pin className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          )}
                          <span
                            className={`text-[11px] font-semibold shrink-0 mt-px ${
                              CATEGORY_TEXT_CLASS[post.category]
                            }`}
                          >
                            [{post.category}]
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-teal-700 dark:group-hover:text-teal-300 break-words leading-snug">
                            {post.title}
                          </span>
                        </div>
                        <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {post.authorName}
                          </span>
                          {post.authorRoleLabel && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{post.authorRoleLabel}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-[10px]">
                            {formatPostTimestamp(post.createdAtMs)}
                          </span>
                        </div>
                      </div>
                      <span className="text-slate-400 dark:text-slate-500 mt-0.5 shrink-0">
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                        <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                          {post.content}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void onTogglePinPost(post.id, !post.pinned)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {post.pinned ? (
                              <>
                                <PinOff className="w-3 h-3" />
                                고정 해제
                              </>
                            ) : (
                              <>
                                <Pin className="w-3 h-3" />
                                상단 고정
                              </>
                            )}
                          </button>

                          {isAuthor && (
                            <div className="flex items-center gap-1">
                              {confirmDeleteId === post.id ? (
                                <>
                                  <span className="text-[11px] text-rose-700 dark:text-rose-400 mr-1">
                                    삭제할까요?
                                  </span>
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => void handleConfirmDelete(post.id)}
                                    className="px-2 py-1 text-[11px] font-semibold rounded-md bg-rose-600 text-white hover:bg-rose-700"
                                  >
                                    삭제
                                  </button>
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 text-[11px] rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                  >
                                    취소
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditComposer(post)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    수정
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(post.id)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    삭제
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </section>
  );
};
