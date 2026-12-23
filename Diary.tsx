import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Feather,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  createDiaryEntry,
  deleteDiaryEntry,
  fetchDiaryEntries,
  updateDiaryEntry,
} from './api.ts';
import type { DiaryEntry } from './types.ts';
import './Diary.css';

const PAGE_CHAR_LIMIT = 340;
const PAGE_LINE_LIMIT = 12;
const CHARS_PER_LINE = 32;

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function estimateLines(text: string): number {
  const rawLines = text.split('\n');
  let total = 0;
  for (const line of rawLines) {
    total += Math.max(1, Math.ceil(line.length / CHARS_PER_LINE));
  }
  return total;
}

function overflowsPage(text: string): boolean {
  return text.length > PAGE_CHAR_LIMIT || estimateLines(text) > PAGE_LINE_LIMIT;
}

/**
 * Splits a page's text cleanly at a word/newline boundary when it exceeds
 * Minecraft Book & Quill style page capacity.
 */
function splitOverflow(text: string): { fit: string; overflow: string } {
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (overflowsPage(text.slice(0, mid))) {
      hi = mid - 1;
    } else {
      lo = mid;
    }
  }
  let cut = Math.max(1, lo);
  // Prefer breaking at a newline or space near the cut so words stay intact
  if (cut < text.length) {
    const lastBreak = Math.max(text.lastIndexOf('\n', cut), text.lastIndexOf(' ', cut));
    if (lastBreak > cut * 0.55) {
      cut = lastBreak + 1;
    }
  }
  return {
    fit: text.slice(0, cut),
    overflow: text.slice(cut),
  };
}

function formatEntryDate(iso: string): string {
  if (!iso) return '';
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function useIsDesktopSpread(): boolean {
  const [isSpread, setIsSpread] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  useEffect(() => {
    const onResize = () => setIsSpread(window.innerWidth >= 900);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return isSpread;
}

export default function Diary() {
  const isSpread = useIsDesktopSpread();
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [entryDate, setEntryDate] = useState(todayIso());
  const [pages, setPages] = useState<string[]>(['']);
  const [pageIndex, setPageIndex] = useState(0);
  const [turnDir, setTurnDir] = useState<'next' | 'prev' | null>(null);
  const [turnSeq, setTurnSeq] = useState(0);

  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'unsaved' | 'error'>('saved');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileIndexOpen, setMobileIndexOpen] = useState(false);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<DiaryEntry | null>(null);

  const pageRefs = useRef<Array<HTMLTextAreaElement | null>>([]);
  const autoSaveTimer = useRef<number | null>(null);
  const dirtyRef = useRef(false);

  const selectEntry = useCallback((entry: DiaryEntry) => {
    if (autoSaveTimer.current) {
      window.clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
    }
    dirtyRef.current = false;
    setActiveId(entry.id);
    setTitle(entry.title);
    setEntryDate(entry.entryDate || todayIso());
    const initialPages =
      entry.pages && entry.pages.length > 0
        ? [...entry.pages]
        : [entry.content || ''];
    setPages(initialPages);
    setPageIndex(0);
    setSaveState('saved');
    setTurnDir(null);
    setMobileIndexOpen(false);
  }, []);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDiaryEntries();
      setEntries(data.entries);
      if (data.entries.length > 0) {
        selectEntry(data.entries[0]);
      } else {
        setActiveId(null);
        setTitle('');
        setEntryDate(todayIso());
        setPages(['']);
        setPageIndex(0);
        setSaveState('saved');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load diary entries.');
    } finally {
      setLoading(false);
    }
  }, [selectEntry]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const persistCurrent = useCallback(
    async (
      targetId: string | null,
      nextTitle: string,
      nextDate: string,
      nextPages: string[]
    ) => {
      const cleanPages = nextPages.length > 0 ? nextPages : [''];
      const combined = cleanPages.join('');
      setSaveState('saving');
      setError(null);
      try {
        if (!targetId) {
          const res = await createDiaryEntry({
            title: nextTitle.trim() || 'Untitled',
            entryDate: nextDate,
            content: combined,
            pages: cleanPages,
          });
          setActiveId(res.entry.id);
          setEntries((prev) => [res.entry, ...prev]);
        } else {
          const res = await updateDiaryEntry(targetId, {
            title: nextTitle.trim() || 'Untitled',
            entryDate: nextDate,
            content: combined,
            pages: cleanPages,
          });
          setEntries((prev) =>
            prev
              .map((item) => (item.id === res.entry.id ? res.entry : item))
              .sort((a, b) =>
                b.entryDate.localeCompare(a.entryDate) || b.updatedAt.localeCompare(a.updatedAt)
              )
          );
        }
        dirtyRef.current = false;
        setSaveState('saved');
      } catch (err) {
        setSaveState('error');
        setError(err instanceof Error ? err.message : 'Failed to save entry.');
      }
    },
    []
  );

  const scheduleAutoSave = useCallback(
    (nextTitle: string, nextDate: string, nextPages: string[]) => {
      dirtyRef.current = true;
      setSaveState('unsaved');
      if (autoSaveTimer.current) {
        window.clearTimeout(autoSaveTimer.current);
      }
      autoSaveTimer.current = window.setTimeout(() => {
        if (nextTitle.trim() || nextPages.some((p) => p.trim().length > 0)) {
          void persistCurrent(activeId, nextTitle, nextDate, nextPages);
        }
      }, 950);
    },
    [activeId, persistCurrent]
  );

  useEffect(() => {
    return () => {
      if (autoSaveTimer.current) {
        window.clearTimeout(autoSaveTimer.current);
      }
    };
  }, []);

  const stepSize = isSpread ? 2 : 1;

  const goToPage = useCallback(
    (targetIdx: number, direction: 'next' | 'prev') => {
      const maxStart = Math.max(0, pages.length - 1);
      const clamped = Math.max(0, Math.min(targetIdx, maxStart));
      const aligned = isSpread ? Math.floor(clamped / 2) * 2 : clamped;
      setTurnDir(direction);
      setTurnSeq((s) => s + 1);
      setPageIndex(aligned);
    },
    [isSpread, pages.length]
  );

  const handlePageChange = (idx: number, rawValue: string) => {
    const nextPages = [...pages];
    let currentIdx = idx;
    let remaining = rawValue;
    let spilledToNext = false;

    while (overflowsPage(remaining)) {
      const { fit, overflow } = splitOverflow(remaining);
      nextPages[currentIdx] = fit;
      currentIdx += 1;
      if (currentIdx >= nextPages.length) {
        nextPages.push(overflow);
        spilledToNext = true;
        remaining = nextPages[currentIdx];
      } else {
        const merged = overflow + (nextPages[currentIdx] || '');
        nextPages[currentIdx] = merged;
        remaining = merged;
        spilledToNext = true;
      }
      if (currentIdx >= 99) break;
    }

    if (!overflowsPage(remaining)) {
      nextPages[currentIdx] = remaining;
    }

    setPages(nextPages);
    scheduleAutoSave(title, entryDate, nextPages);

    if (spilledToNext) {
      const focusIdx = Math.min(idx + 1, nextPages.length - 1);
      if (isSpread) {
        if (focusIdx > pageIndex + 1) {
          setTurnDir('next');
          setTurnSeq((s) => s + 1);
          setPageIndex(Math.floor(focusIdx / 2) * 2);
        }
      } else if (focusIdx > pageIndex) {
        setTurnDir('next');
        setTurnSeq((s) => s + 1);
        setPageIndex(focusIdx);
      }
      window.requestAnimationFrame(() => {
        const el = pageRefs.current[focusIdx];
        if (el) {
          el.focus();
          const len = el.value.length;
          el.setSelectionRange(Math.min(len, 1), Math.min(len, 1));
        }
      });
    }
  };

  const handlePageKeyDown = (idx: number, e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    if (e.key === 'Backspace' && el.selectionStart === 0 && el.selectionEnd === 0 && idx > 0) {
      e.preventDefault();
      const prevLen = pages[idx - 1].length;
      const merged = [...pages];
      if (!merged[idx].trim() && merged.length > 1) {
        merged.splice(idx, 1);
        setPages(merged);
        scheduleAutoSave(title, entryDate, merged);
      }
      const targetPage = idx - 1;
      if (isSpread) {
        if (targetPage < pageIndex) {
          setTurnDir('prev');
          setTurnSeq((s) => s + 1);
          setPageIndex(Math.floor(targetPage / 2) * 2);
        }
      } else {
        setTurnDir('prev');
        setTurnSeq((s) => s + 1);
        setPageIndex(targetPage);
      }
      window.requestAnimationFrame(() => {
        const prevEl = pageRefs.current[targetPage];
        if (prevEl) {
          prevEl.focus();
          prevEl.setSelectionRange(prevLen, prevLen);
        }
      });
    }
  };

  const handleAddPage = () => {
    const nextPages = [...pages, ''];
    const newIdx = nextPages.length - 1;
    setPages(nextPages);
    setTurnDir('next');
    setTurnSeq((s) => s + 1);
    setPageIndex(isSpread ? Math.floor(newIdx / 2) * 2 : newIdx);
    scheduleAutoSave(title, entryDate, nextPages);
    window.requestAnimationFrame(() => {
      pageRefs.current[newIdx]?.focus();
    });
  };

  const handleRemoveEmptyLastPage = () => {
    if (pages.length <= 1) return;
    if (pages[pages.length - 1].trim().length > 0) return;
    const nextPages = pages.slice(0, -1);
    setPages(nextPages);
    const maxStart = Math.max(0, nextPages.length - 1);
    if (pageIndex > maxStart) {
      setPageIndex(isSpread ? Math.floor(maxStart / 2) * 2 : maxStart);
    }
    scheduleAutoSave(title, entryDate, nextPages);
  };

  const handleNewEntry = () => {
    if (autoSaveTimer.current) {
      window.clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
    }
    dirtyRef.current = false;
    setActiveId(null);
    setTitle('');
    setEntryDate(todayIso());
    setPages(['']);
    setPageIndex(0);
    setSaveState('saved');
    setTurnDir(null);
    setMobileIndexOpen(false);
    window.requestAnimationFrame(() => {
      pageRefs.current[0]?.focus();
    });
  };

  const handleDeleteConfirm = async () => {
    if (!confirmDeleteEntry) return;
    const targetId = confirmDeleteEntry.id;
    setConfirmDeleteEntry(null);
    setError(null);
    try {
      await deleteDiaryEntry(targetId);
      const remaining = entries.filter((e) => e.id !== targetId);
      setEntries(remaining);
      if (activeId === targetId) {
        if (remaining.length > 0) {
          selectEntry(remaining[0]);
        } else {
          handleNewEntry();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete entry.');
    }
  };

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (entry) =>
        entry.title.toLowerCase().includes(q) ||
        entry.entryDate.includes(q) ||
        entry.content.toLowerCase().includes(q)
    );
  }, [entries, searchQuery]);

  const activeEntryObj = useMemo(
    () => entries.find((e) => e.id === activeId) || null,
    [entries, activeId]
  );

  const leftPageIdx = isSpread ? Math.floor(pageIndex / 2) * 2 : pageIndex;
  const rightPageIdx = leftPageIdx + 1;
  const canGoPrev = leftPageIdx > 0;
  const canGoNext = isSpread ? rightPageIdx < pages.length - 1 : leftPageIdx < pages.length - 1;

  const renderPage = (idx: number, side: 'left' | 'right' | 'single') => {
    const exists = idx < pages.length;
    const sideClass =
      side === 'left' ? 'mc-page-left' : side === 'right' ? 'mc-page-right' : '';
    const turnClass = turnDir ? `turn-${turnDir}` : '';

    return (
      <div
        key={`page-${idx}-${turnSeq}`}
        className={`mc-page ${sideClass} ${turnClass}`}
      >
        <div className="mc-page-header">
          <span>{idx === 0 ? formatEntryDate(entryDate) || 'New Entry' : title || 'Untitled'}</span>
          <span className="tabular-nums">
            Page {idx + 1} of {pages.length}
          </span>
        </div>

        {exists ? (
          <textarea
            ref={(node) => {
              pageRefs.current[idx] = node;
            }}
            value={pages[idx] ?? ''}
            onChange={(e) => handlePageChange(idx, e.target.value)}
            onKeyDown={(e) => handlePageKeyDown(idx, e)}
            placeholder={
              idx === 0
                ? 'Dear diary,\nstart writing here. Text flows automatically onto the next page when this leaf fills up...'
                : 'Continue writing...'
            }
            aria-label={`Diary page ${idx + 1}`}
            className="mc-page-textarea"
            spellCheck
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <p className="font-pixel text-2xl text-[#6a4d2c]/70">Blank leaf</p>
            <button type="button" onClick={handleAddPage} className="mc-btn">
              <Plus className="h-4 w-4" />
              Add page {idx + 1}
            </button>
          </div>
        )}

        <div className="mc-page-footer">
          <span className="tabular-nums">
            {exists ? `${(pages[idx] ?? '').length}/${PAGE_CHAR_LIMIT} chars` : 'blank'}
          </span>
          <div className="flex items-center gap-2">
            {(side === 'left' || side === 'single') && (
              <button
                type="button"
                onClick={() => goToPage(leftPageIdx - stepSize, 'prev')}
                disabled={!canGoPrev}
                className="mc-btn"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </button>
            )}
            {(side === 'right' || side === 'single') && (
              <button
                type="button"
                onClick={() => goToPage(leftPageIdx + stepSize, 'next')}
                disabled={!canGoNext}
                className="mc-btn"
                aria-label="Next page"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="diary-shell">
      {/* Poetic Section Lead */}
      <div className="mb-6 flex flex-col gap-3 border-b-2 border-[#023e8a] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="diary-quote text-2xl leading-snug text-[#023e8a] sm:text-3xl">
            &ldquo;if only there was language that could express my love for you&rdquo;
          </p>
          <p className="mt-1.5 text-xs text-[#023e8a]/75">
            {entries.length} {entries.length === 1 ? 'entry' : 'entries'},{' '}
            {saveState === 'saving'
              ? 'saving...'
              : saveState === 'unsaved'
                ? 'unsaved changes'
                : saveState === 'error'
                  ? 'save failed'
                  : 'saved to book'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileIndexOpen((v) => !v)}
            className="mc-btn lg:hidden"
          >
            <BookOpen className="h-4 w-4" />
            Entries ({entries.length})
          </button>
          <button type="button" onClick={handleNewEntry} className="mc-btn">
            <Feather className="h-4 w-4" />
            New entry
          </button>
          <button
            type="button"
            onClick={() => {
              if (autoSaveTimer.current) {
                window.clearTimeout(autoSaveTimer.current);
                autoSaveTimer.current = null;
              }
              void persistCurrent(activeId, title, entryDate, pages);
            }}
            className="mc-btn mc-btn-primary"
          >
            <Save className="h-4 w-4" />
            Save
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 border border-[#900] bg-[#fff5f5] p-3 text-xs text-[#900]">
          {error}
        </div>
      )}

      {confirmDeleteEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#023e8a]/55 p-4">
          <div className="mc-book-frame w-full max-w-sm">
            <div className="bg-[#f3e8ca] p-5 text-[#1f160d]">
              <p className="font-pixel text-2xl">Tear out this entry?</p>
              <p className="mt-2 text-xs text-[#4a2d15]">
                Permanently delete <strong>{confirmDeleteEntry.title || 'Untitled'}</strong> (
                {formatEntryDate(confirmDeleteEntry.entryDate)})?
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteEntry(null)}
                  className="mc-btn"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteConfirm}
                  className="mc-btn mc-btn-danger"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Entry Shelf / Index */}
        <aside
          className={`lg:col-span-3 ${mobileIndexOpen ? 'block' : 'hidden lg:block'}`}
        >
          <div className="border-2 border-[#023e8a] bg-[#ffffff] p-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#023e8a]">Book Index</h2>
              <button
                type="button"
                onClick={() => setMobileIndexOpen(false)}
                className="p-1 text-[#023e8a] lg:hidden"
                aria-label="Close entry list"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search entries..."
              aria-label="Search diary entries"
              className="mb-3 w-full border border-[#023e8a] bg-[#f2fbfe] px-2.5 py-1.5 text-xs text-[#023e8a] outline-none focus:bg-[#ffffff] focus:border-[#00b4d8]"
            />

            {loading ? (
              <p className="py-4 text-xs text-[#023e8a]/70">Opening book...</p>
            ) : filteredEntries.length === 0 ? (
              <p className="py-4 text-xs text-[#023e8a]/70">
                {entries.length === 0
                  ? 'No saved entries yet. Write your first page.'
                  : 'No matching entries.'}
              </p>
            ) : (
              <div className="max-h-[460px] space-y-2 overflow-y-auto pr-0.5">
                {filteredEntries.map((entry) => {
                  const isActive = entry.id === activeId;
                  const count =
                    entry.pages && entry.pages.length > 0 ? entry.pages.length : 1;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => selectEntry(entry)}
                      className={`diary-shelf-item ${isActive ? 'is-active' : ''}`}
                    >
                      <div className="truncate font-pixel text-xl leading-tight text-[#023e8a]">
                        {entry.title || 'Untitled'}
                      </div>
                      <div className="mt-1 text-[11px] text-[#023e8a]/75 tabular-nums">
                        {formatEntryDate(entry.entryDate)} ({count}{' '}
                        {count === 1 ? 'page' : 'pages'})
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Minecraft Book & Quill Open Book */}
        <section className="lg:col-span-9">
          <div className="mc-book-frame">
            {/* Title & Date bar tucked inside leather frame */}
            <div className="mb-3 flex flex-col gap-2 bg-[#f3e8ca] px-4 py-2.5 border border-[#c5b082] sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  const v = e.target.value;
                  setTitle(v);
                  scheduleAutoSave(v, entryDate, pages);
                }}
                placeholder="Entry title..."
                aria-label="Entry title"
                className="mc-title-input"
              />
              <div className="flex shrink-0 items-center gap-2">
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => {
                    const v = e.target.value;
                    setEntryDate(v);
                    scheduleAutoSave(title, v, pages);
                  }}
                  aria-label="Entry date"
                  className="mc-date-input"
                />
                {activeEntryObj && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteEntry(activeEntryObj)}
                    className="mc-btn mc-btn-danger"
                    aria-label="Delete entry"
                    title="Delete entry"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Book Pages */}
            <div className={`mc-book-spread ${isSpread ? 'is-spread' : ''}`}>
              {isSpread ? (
                <>
                  {renderPage(leftPageIdx, 'left')}
                  {renderPage(rightPageIdx, 'right')}
                </>
              ) : (
                renderPage(leftPageIdx, 'single')
              )}
            </div>

            {/* Bottom Quill controls */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[#f3e8ca]">
              <div className="flex items-center gap-2">
                <button type="button" onClick={handleAddPage} className="mc-btn">
                  <Plus className="h-4 w-4" />
                  Add page
                </button>
                {pages.length > 1 && pages[pages.length - 1].trim().length === 0 && (
                  <button
                    type="button"
                    onClick={handleRemoveEmptyLastPage}
                    className="mc-btn"
                  >
                    Remove blank page
                  </button>
                )}
              </div>

              <span className="font-pixel text-xl text-[#efe3c2] tabular-nums">
                {isSpread
                  ? `Showing pages ${leftPageIdx + 1}–${Math.min(rightPageIdx + 1, pages.length)} of ${pages.length}`
                  : `Page ${leftPageIdx + 1} of ${pages.length}`}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
