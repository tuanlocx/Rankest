import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import {
  getCharacters,
  getErrorMessage,
  isAbortError,
  voteCharacter,
  type CharacterSummary,
} from '@/api/client';
import { CharacterCard } from '@/components/CharacterCard';
import { CharacterImage } from '@/components/CharacterImage';
import { RefreshIcon } from '@/components/Icons';
import { ScoreSliders } from '@/components/ScoreSliders';
import { CharacterCardSkeleton, Skeleton } from '@/components/Skeleton';
import { cn } from '@/lib/cn';
import {
  CATEGORIES,
  DEFAULT_VOTE_VALUES,
  type Category,
} from '@/shared/constants';
import { computeOvrDraft, formatScore, type VoteValues } from '@/shared/score';
import { useCharacterSheet } from '@/state/CharacterSheetContext';
import { useRefresh } from '@/state/RefreshContext';
import { useToast } from '@/state/ToastContext';
import type { CharacterFilter } from '@/shared/schemas';

type VoteMode = 'focus' | 'grid';

const GRID_PAGE_SIZE = 24;
const FOCUS_PAGE_SIZE = 60;
const FOCUS_MAX_PAGES = 5;

const GRID_FILTERS: Array<{ value: CharacterFilter; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'unvoted', label: 'Chưa đánh giá' },
  { value: 'voted', label: 'Đã đánh giá' },
];

/** Lấy toàn bộ nhân vật chưa được người dùng hiện tại chấm (tối đa 300). */
async function fetchUnvoted(signal?: AbortSignal): Promise<CharacterSummary[]> {
  const items: CharacterSummary[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < FOCUS_MAX_PAGES; page += 1) {
    const response = await getCharacters(
      { filter: 'unvoted', limit: FOCUS_PAGE_SIZE, cursor },
      signal,
    );
    items.push(...response.items);
    cursor = response.nextCursor;
    if (!cursor) break;
  }
  return items;
}

export default function VotePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const mode: VoteMode = searchParams.get('mode') === 'grid' ? 'grid' : 'focus';
  const preferredFocusRef = useRef<string | null>(searchParams.get('focus'));

  const { version } = useRefresh();
  const { openCharacter } = useCharacterSheet();
  const { showToast } = useToast();

  /* ----------------------------- Focus mode state ---------------------------- */
  const [queue, setQueue] = useState<CharacterSummary[]>([]);
  const [initialCount, setInitialCount] = useState(0);
  const [focusLoading, setFocusLoading] = useState(true);
  const [focusLoaded, setFocusLoaded] = useState(false);
  const [focusError, setFocusError] = useState<string | null>(null);
  const [focusReloadKey, setFocusReloadKey] = useState(0);
  const [draft, setDraft] = useState<VoteValues>({ ...DEFAULT_VOTE_VALUES });
  const [submitting, setSubmitting] = useState(false);

  /* ------------------------------ Grid mode state ---------------------------- */
  const [gridFilter, setGridFilter] = useState<CharacterFilter>('all');
  const [gridCategory, setGridCategory] = useState<Category | ''>('');
  const [gridItems, setGridItems] = useState<CharacterSummary[]>([]);
  const [gridTotal, setGridTotal] = useState(0);
  const [gridNextCursor, setGridNextCursor] = useState<string | null>(null);
  const [gridLoading, setGridLoading] = useState(false);
  const [gridLoadingMore, setGridLoadingMore] = useState(false);
  const [gridError, setGridError] = useState<string | null>(null);
  const [gridReloadKey, setGridReloadKey] = useState(0);

  const current = queue[0] ?? null;
  const currentId = current?.id ?? null;
  const focusBarRef = useRef<HTMLDivElement>(null);
  const showFocusBar = mode === 'focus' && !focusLoading && !focusError && current !== null;

  // Báo chiều cao thanh hành động cố định (mobile) để footer chừa đủ khoảng trống, không bị che.
  useEffect(() => {
    if (!showFocusBar) return;
    const root = document.documentElement;
    const sync = () => {
      const height = focusBarRef.current?.offsetHeight ?? 0;
      if (height > 0) root.style.setProperty('--focus-bar-h', `${height}px`);
      else root.style.removeProperty('--focus-bar-h');
    };
    sync();
    window.addEventListener('resize', sync);
    return () => {
      window.removeEventListener('resize', sync);
      root.style.removeProperty('--focus-bar-h');
    };
  }, [showFocusBar]);

  /* ------------------------------- Data fetching ----------------------------- */
  useEffect(() => {
    if (mode !== 'focus') return;
    const controller = new AbortController();
    setFocusLoading(true);
    setFocusError(null);
    setFocusLoaded(false);

    fetchUnvoted(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return;
        let ordered = items;
        const preferred = preferredFocusRef.current;
        if (preferred) {
          const index = ordered.findIndex((item) => item.id === preferred);
          if (index > 0) {
            const picked = ordered[index];
            if (picked) ordered = [picked, ...ordered.slice(0, index), ...ordered.slice(index + 1)];
          }
          preferredFocusRef.current = null;
        }
        setQueue(ordered);
        setInitialCount(ordered.length);
        setFocusLoaded(true);
        setFocusLoading(false);
      })
      .catch((caught: unknown) => {
        if (isAbortError(caught)) return;
        setFocusError(getErrorMessage(caught, 'Không thể tải danh sách nhân vật.'));
        setFocusLoading(false);
      });

    return () => controller.abort();
  }, [mode, version, focusReloadKey]);

  useEffect(() => {
    if (mode !== 'grid') return;
    const controller = new AbortController();
    setGridLoading(true);
    setGridError(null);
    setGridItems([]);
    setGridNextCursor(null);

    getCharacters(
      { filter: gridFilter, category: gridCategory || undefined, limit: GRID_PAGE_SIZE },
      controller.signal,
    )
      .then((response) => {
        if (controller.signal.aborted) return;
        setGridItems(response.items);
        setGridNextCursor(response.nextCursor);
        setGridTotal(response.total);
        setGridLoading(false);
      })
      .catch((caught: unknown) => {
        if (isAbortError(caught)) return;
        setGridError(getErrorMessage(caught, 'Không thể tải danh sách nhân vật.'));
        setGridLoading(false);
      });

    return () => controller.abort();
  }, [mode, gridFilter, gridCategory, version, gridReloadKey]);

  // Mỗi khi chuyển sang nhân vật mới, đưa 4 thanh trượt về mặc định 5.0.
  useEffect(() => {
    setDraft({ ...DEFAULT_VOTE_VALUES });
  }, [currentId]);

  /* --------------------------------- Actions --------------------------------- */
  const setMode = (next: VoteMode) => {
    setSearchParams(
      (previous) => {
        const updated = new URLSearchParams(previous);
        if (next === 'grid') updated.set('mode', 'grid');
        else updated.delete('mode');
        updated.delete('focus');
        return updated;
      },
      { replace: true },
    );
  };

  const handleSubmit = async () => {
    if (!current || submitting) return;
    setSubmitting(true);
    try {
      const result = await voteCharacter(current.id, draft);
      showToast(
        result.updated
          ? `Đã cập nhật đánh giá cho ${current.name}.`
          : `Đã gửi đánh giá cho ${current.name}.`,
        'success',
      );
      setQueue((previous) => previous.slice(1));
    } catch (caught: unknown) {
      showToast(getErrorMessage(caught, 'Không thể gửi đánh giá. Vui lòng thử lại.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkip = () => {
    if (queue.length <= 1 || submitting) return;
    setQueue((previous) => {
      const [first, ...rest] = previous;
      return first ? [...rest, first] : previous;
    });
  };

  const handleLoadMore = async () => {
    if (!gridNextCursor || gridLoadingMore) return;
    setGridLoadingMore(true);
    try {
      const response = await getCharacters({
        filter: gridFilter,
        category: gridCategory || undefined,
        limit: GRID_PAGE_SIZE,
        cursor: gridNextCursor,
      });
      setGridItems((previous) => {
        const known = new Set(previous.map((item) => item.id));
        return [...previous, ...response.items.filter((item) => !known.has(item.id))];
      });
      setGridNextCursor(response.nextCursor);
      setGridTotal(response.total);
    } catch (caught: unknown) {
      showToast(getErrorMessage(caught, 'Không thể tải thêm nhân vật.'), 'error');
    } finally {
      setGridLoadingMore(false);
    }
  };

  const handleResetGrid = () => {
    setGridFilter('all');
    setGridCategory('');
  };

  const draftOvr = computeOvrDraft(draft);
  const draftOutOf40 = draft.appearance + draft.personality + draft.iq + draft.eq;
  const doneCount = Math.max(0, initialCount - queue.length);
  const progressPercent = initialCount > 0 ? Math.min(100, (doneCount / initialCount) * 100) : 0;

  return (
    <div>
      {/* ------------------------------ Page title ----------------------------- */}
      <section className="mx-auto max-w-[1320px] px-5 pt-7 sm:px-6 md:px-8 md:pt-12 lg:px-10">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-[6px] w-[6px] bg-ink" />
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">
            Bình chọn & khám phá
          </p>
        </div>

        <div className="mt-4 flex flex-col gap-5 md:flex-row md:items-end md:justify-between md:gap-8">
          <div>
            <h1 className="text-[46px] font-black uppercase leading-[0.9] tracking-[-0.045em] sm:text-[58px] md:text-[68px]">
              Bình chọn.
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-[1.65] text-muted">
              Một thẻ mỗi lần, bốn thanh trượt và điểm OVR cập nhật ngay khi kéo. Mỗi người một lượt cho mỗi nhân
              vật — gửi lại để cập nhật.
            </p>
          </div>

          <div
            role="group"
            aria-label="Chế độ bình chọn"
            className="flex shrink-0 self-start rounded-full bg-mist p-0.5 md:self-auto"
          >
            <button
              type="button"
              aria-pressed={mode === 'focus'}
              onClick={() => setMode('focus')}
              className={cn(
                'flex h-11 items-center justify-center rounded-full px-5 text-[13px] font-semibold transition-colors duration-200',
                mode === 'focus' ? 'bg-ink text-white' : 'text-muted hover:text-ink',
              )}
            >
              Chấm nhanh
            </button>
            <button
              type="button"
              aria-pressed={mode === 'grid'}
              onClick={() => setMode('grid')}
              className={cn(
                'flex h-11 items-center justify-center rounded-full px-5 text-[13px] font-semibold transition-colors duration-200',
                mode === 'grid' ? 'bg-ink text-white' : 'text-muted hover:text-ink',
              )}
            >
              Lưới khám phá
            </button>
          </div>
        </div>
      </section>

      {/* -------------------------------- FOCUS MODE ---------------------------- */}
      {mode === 'focus' && (
        <section className="mx-auto max-w-[1320px] px-5 pb-[calc(92px+env(safe-area-inset-bottom,0px))] pt-7 sm:px-6 md:px-8 md:pb-0 md:pt-10 lg:px-10">
          {focusLoading && <FocusSkeleton />}

          {!focusLoading && focusError && (
            <div className="border border-line bg-haze px-5 py-10 md:px-8">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Có lỗi xảy ra</p>
              <h2 className="mt-3 text-[26px] font-extrabold uppercase leading-none tracking-[-0.04em] md:text-[34px]">
                Chưa tải được danh sách.
              </h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">{focusError}</p>
              <button
                type="button"
                onClick={() => setFocusReloadKey((key) => key + 1)}
                className="mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors hover:bg-black"
              >
                <RefreshIcon size={17} />
                Thử lại
              </button>
            </div>
          )}

          {!focusLoading && !focusError && focusLoaded && queue.length === 0 && (
            <div className="mx-auto max-w-[1040px] border border-line bg-haze px-6 py-12 md:px-12 md:py-16">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Hoàn tất</p>
              <h2 className="mt-3 text-[38px] font-black uppercase leading-[0.92] tracking-[-0.045em] md:text-[56px]">
                {initialCount > 0 ? 'Đã chấm xong.' : 'Bạn đã chấm tất cả.'}
              </h2>
              <p className="mt-4 max-w-lg text-[15px] leading-[1.65] text-muted">
                {initialCount > 0
                  ? `Bạn vừa chấm ${initialCount} nhân vật chưa có đánh giá của mình. Mở Lưới khám phá để xem lại hoặc chỉnh điểm đã chấm.`
                  : 'Hiện mọi nhân vật đều đã có đánh giá của bạn. Mở Lưới khám phá để xem lại, chỉnh điểm hoặc chờ cộng đồng thêm nhân vật mới.'}
              </p>
              <div className="mt-7 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode('grid')}
                  className="inline-flex h-12 items-center justify-center rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors hover:bg-black"
                >
                  Mở lưới khám phá
                </button>
                <Link
                  to="/de-cu"
                  className="inline-flex h-12 items-center justify-center rounded-full border border-ink px-6 text-sm font-semibold text-ink transition-colors hover:bg-white"
                >
                  Đề cử nhân vật mới
                </Link>
              </div>
            </div>
          )}

          {!focusLoading && !focusError && current && (
            <>
              <div className="mx-auto grid max-w-[1040px] gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-start lg:gap-12">
                {/* Thẻ nhân vật lớn */}
                <div className="mx-auto w-full max-w-[430px] lg:max-w-none">
                  <div className="relative mx-auto aspect-[3/4] w-full max-w-[274px] overflow-hidden rounded-[2px] bg-mist sm:max-w-[330px] lg:max-w-none">
                    <CharacterImage
                      key={current.id}
                      src={current.imageUrl}
                      alt={current.name}
                      eager
                      sizes="(min-width: 1024px) 440px, (min-width: 640px) 330px, 274px"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-white px-3 py-1.5 text-[10px] font-bold uppercase leading-none tracking-[0.14em] text-ink">
                      {current.category ?? 'Chưa phân loại'}
                    </span>
                  </div>

                  <div className="mx-auto mt-4 max-w-[330px] lg:max-w-none">
                    <div className="flex items-start justify-between gap-4">
                      <h2 className="min-w-0 text-balance text-[28px] font-extrabold uppercase leading-[0.95] tracking-[-0.04em] lg:text-[36px]">
                        {current.name}
                      </h2>
                      <div className="shrink-0 text-right">
                        <p className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">
                          OVR hiện tại
                        </p>
                        <p className="mt-1.5 text-[26px] font-extrabold leading-none tracking-[-0.045em] tabular-nums lg:text-[30px]">
                          {formatScore(current.ovr)}
                        </p>
                      </div>
                    </div>
                    <p className="mt-2.5 text-[13.5px] leading-[1.65] text-muted">{current.description}</p>
                    <p className="mt-3 text-[11px] font-medium tabular-nums text-muted">
                      {current.votes} lượt vote · Bạn chưa chấm nhân vật này
                    </p>
                  </div>
                </div>

                {/* Bảng chấm điểm */}
                <div className="mx-auto w-full max-w-[430px] lg:max-w-none">
                  <div className="lg:border lg:border-line lg:bg-haze lg:p-7">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                          Phiên chấm nhanh
                        </p>
                        <p className="mt-2 text-[12px] font-medium tabular-nums text-muted">
                          Đã chấm {doneCount}/{initialCount}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                          OVR dự kiến
                        </p>
                        <div className="mt-1.5 flex items-end justify-end gap-1.5">
                          <span className="text-[48px] font-extrabold leading-[0.82] tracking-[-0.06em] tabular-nums lg:text-[58px]">
                            {draftOvr.toFixed(2)}
                          </span>
                          <span className="pb-0.5 text-[11px] font-semibold leading-none text-muted">/10</span>
                        </div>
                        <p className="mt-1.5 text-[11px] font-medium tabular-nums text-muted">
                          Quy đổi {draftOutOf40.toFixed(1)}/40
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 h-[3px] w-full overflow-hidden rounded-full bg-line lg:mt-5">
                      <div
                        className="h-full origin-left rounded-full bg-ink transition-transform duration-500 ease-swift"
                        style={{ transform: `scaleX(${progressPercent / 100})` }}
                      />
                    </div>

                    <ScoreSliders
                      values={draft}
                      onChange={setDraft}
                      idPrefix="focus-vote"
                      className="mt-3 lg:mt-4"
                      disabled={submitting}
                    />

                    <p className="mt-2 hidden text-[11px] leading-relaxed text-muted md:block">
                      Kéo thanh trượt theo bước 0.5. Điểm OVR dự kiến thay đổi trực tiếp khi bạn kéo; gửi xong sẽ
                      chuyển ngay sang nhân vật tiếp theo.
                    </p>
                  </div>
                </div>
              </div>

              {/* Thanh hành động trên desktop: nằm tĩnh trong luồng nội dung */}
              <div className="mx-auto mt-7 hidden max-w-[1040px] md:block">
                <FocusActions
                  onSkip={handleSkip}
                  onSubmit={handleSubmit}
                  submitting={submitting}
                  skipDisabled={queue.length <= 1}
                  idPrefix="focus-desktop"
                />
              </div>

              {/* Thanh hành động trên mobile: portal ra body để không bị ảnh hưởng bởi transform của page-enter */}
              {createPortal(
                <div
                  ref={focusBarRef}
                  className="fixed inset-x-0 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom,0px))] z-30 border-t border-line bg-white px-5 py-3 md:hidden"
                >
                  <FocusActions
                    onSkip={handleSkip}
                    onSubmit={handleSubmit}
                    submitting={submitting}
                    skipDisabled={queue.length <= 1}
                    idPrefix="focus-mobile"
                  />
                </div>,
                document.body,
              )}
            </>
          )}
        </section>
      )}

      {/* -------------------------------- GRID MODE ----------------------------- */}
      {mode === 'grid' && (
        <section className="mx-auto mt-7 max-w-[1320px] px-5 pb-4 sm:px-6 md:mt-9 md:px-8 lg:px-10">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div
              role="group"
              aria-label="Lọc theo trạng thái đánh giá"
              className="no-scrollbar -mx-5 flex shrink-0 overflow-x-auto px-5 sm:mx-0 sm:px-0"
            >
              <div className="flex rounded-full bg-mist p-0.5">
                {GRID_FILTERS.map((filter) => {
                  const active = gridFilter === filter.value;
                  return (
                    <button
                      key={filter.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setGridFilter(filter.value)}
                      className={cn(
                        'h-11 shrink-0 rounded-full px-4 text-[13px] font-semibold transition-colors duration-200 sm:px-5',
                        active ? 'bg-ink text-white' : 'text-muted hover:text-ink',
                      )}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="vote-grid-category" className="sr-only">
                Lọc theo danh mục
              </label>
              <select
                id="vote-grid-category"
                value={gridCategory}
                onChange={(event) => setGridCategory(event.target.value as Category | '')}
                className="select-chevron h-11 w-full truncate rounded-full border border-line bg-white pl-4 pr-9 text-base font-medium text-ink outline-none transition-colors focus:border-ink focus-visible:outline-none md:w-[220px]"
              >
                <option value="">Tất cả danh mục</option>
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="mt-3 text-[11.5px] text-muted tabular-nums">
            {gridLoading
              ? 'Đang tải danh sách...'
              : `Hiển thị ${gridItems.length}/${gridTotal} nhân vật. Chạm vào thẻ để xem chi tiết và chỉnh điểm đã chấm.`}
          </p>

          <div className="mt-5">
            {gridLoading && (
              <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 md:gap-x-6 md:gap-y-10 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, index) => (
                  <CharacterCardSkeleton key={index} />
                ))}
              </div>
            )}

            {!gridLoading && gridError && (
              <div className="border border-line bg-haze px-5 py-10 md:px-8">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Có lỗi xảy ra</p>
                <h2 className="mt-3 text-[26px] font-extrabold uppercase leading-none tracking-[-0.04em] md:text-[34px]">
                  Chưa tải được danh sách.
                </h2>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">{gridError}</p>
                <button
                  type="button"
                  onClick={() => setGridReloadKey((key) => key + 1)}
                  className="mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors hover:bg-black"
                >
                  <RefreshIcon size={17} />
                  Thử lại
                </button>
              </div>
            )}

            {!gridLoading && !gridError && gridItems.length === 0 && (
              <div className="border border-line bg-haze px-5 py-10 md:px-8 md:py-12">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Trống</p>
                <h2 className="mt-3 text-[28px] font-extrabold uppercase leading-none tracking-[-0.04em] md:text-[36px]">
                  {gridFilter === 'unvoted' && !gridCategory
                    ? 'Bạn đã chấm tất cả.'
                    : gridFilter === 'voted' && !gridCategory
                      ? 'Bạn chưa chấm ai.'
                      : 'Không có nhân vật phù hợp.'}
                </h2>
                <p className="mt-3 max-w-lg text-sm leading-[1.65] text-muted">
                  {gridFilter === 'unvoted' && !gridCategory
                    ? 'Mọi nhân vật hiện đã có đánh giá của bạn. Chuyển sang “Đã đánh giá” để xem lại hoặc chỉnh điểm.'
                    : gridFilter === 'voted' && !gridCategory
                      ? 'Bắt đầu bằng chế độ Chấm nhanh để cho điểm những nhân vật đầu tiên.'
                      : 'Thử bỏ bớt bộ lọc hoặc chọn danh mục khác.'}
                </p>
                <div className="mt-6 flex flex-wrap gap-2.5">
                  {gridFilter === 'voted' && !gridCategory ? (
                    <button
                      type="button"
                      onClick={() => setMode('focus')}
                      className="inline-flex h-12 items-center justify-center rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors hover:bg-black"
                    >
                      Chấm nhanh ngay
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleResetGrid}
                    className="inline-flex h-12 items-center justify-center rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors hover:bg-black"
                  >
                    Xem tất cả nhân vật
                  </button>
                </div>
              </div>
            )}

            {!gridLoading && !gridError && gridItems.length > 0 && (
              <>
                <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 md:gap-x-6 md:gap-y-10 lg:grid-cols-4">
                  {gridItems.map((character) => (
                    <CharacterCard
                      key={character.id}
                      character={character}
                      badge={character.hasVoted ? 'Đã chấm' : undefined}
                      onClick={() => openCharacter(character.id)}
                    />
                  ))}
                </div>

                {gridNextCursor && (
                  <div className="mt-10 flex justify-center">
                    <button
                      type="button"
                      onClick={handleLoadMore}
                      disabled={gridLoadingMore}
                      className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-ink bg-white px-7 text-sm font-semibold text-ink transition-colors hover:bg-mist disabled:opacity-60"
                    >
                      {gridLoadingMore && <RefreshIcon size={16} className="spin" />}
                      {gridLoadingMore ? 'Đang tải thêm...' : 'Tải thêm nhân vật'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

interface FocusActionsProps {
  onSkip: () => void;
  onSubmit: () => void;
  submitting: boolean;
  skipDisabled: boolean;
  idPrefix: string;
}

/** Cặp nút hành động của chế độ Chấm nhanh (dùng chung cho bản mobile cố định và bản desktop tĩnh). */
function FocusActions({ onSkip, onSubmit, submitting, skipDisabled, idPrefix }: FocusActionsProps) {
  return (
    <div className="flex items-center gap-2.5 md:justify-end">
      <button
        type="button"
        id={`${idPrefix}-skip`}
        onClick={onSkip}
        disabled={skipDisabled || submitting}
        className="flex h-12 shrink-0 items-center justify-center rounded-full border border-line bg-white px-6 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-mist disabled:cursor-not-allowed disabled:opacity-40"
      >
        Bỏ qua
      </button>
      <button
        type="button"
        id={`${idPrefix}-submit`}
        onClick={onSubmit}
        disabled={submitting}
        className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors duration-200 hover:bg-black disabled:opacity-60 md:flex-none md:min-w-[220px]"
      >
        {submitting && <RefreshIcon size={17} className="spin" />}
        {submitting ? 'Đang gửi...' : 'Gửi đánh giá'}
      </button>
    </div>
  );
}

function FocusSkeleton() {
  return (
    <div aria-hidden="true" className="mx-auto grid max-w-[1040px] gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-12">
      <div className="mx-auto w-full max-w-[274px] sm:max-w-[330px] lg:max-w-none">
        <Skeleton className="aspect-[3/4] w-full rounded-[2px]" />
        <div className="mt-4 flex items-start justify-between gap-4">
          <div className="flex-1 space-y-3">
            <Skeleton className="h-7 w-3/4 rounded-full" />
            <Skeleton className="h-3.5 w-full rounded-full" />
            <Skeleton className="h-3.5 w-2/3 rounded-full" />
          </div>
          <Skeleton className="h-8 w-16 rounded-full" />
        </div>
      </div>
      <div className="mx-auto w-full max-w-[430px] lg:max-w-none">
        <div className="flex items-start justify-between gap-6">
          <div className="space-y-3">
            <Skeleton className="h-2.5 w-28 rounded-full" />
            <Skeleton className="h-3 w-20 rounded-full" />
          </div>
          <Skeleton className="h-14 w-32 rounded-full" />
        </div>
        <div className="mt-6 space-y-5">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="space-y-2">
              <div className="flex justify-between">
                <Skeleton className="h-3.5 w-24 rounded-full" />
                <Skeleton className="h-3.5 w-8 rounded-full" />
              </div>
              <Skeleton className="h-1 w-full rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
