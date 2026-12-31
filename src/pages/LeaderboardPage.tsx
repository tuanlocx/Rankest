import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  getErrorMessage,
  getLeaderboard,
  isAbortError,
  type LeaderboardEntry,
  type LeaderboardResponse,
} from '@/api/client';
import { CharacterImage } from '@/components/CharacterImage';
import { CloseIcon, RefreshIcon, SearchIcon, ChevronDownIcon } from '@/components/Icons';
import { Skeleton } from '@/components/Skeleton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { cn } from '@/lib/cn';
import {
  CATEGORIES,
  METRICS,
  METRIC_DESCRIPTIONS,
  METRIC_LABELS,
  OFFICIAL_MIN_VOTES,
  VOTE_METRICS,
  type Category,
  type Metric,
} from '@/shared/constants';
import { formatScore, rankLabel } from '@/shared/score';
import { useCharacterSheet } from '@/state/CharacterSheetContext';
import { useRefresh } from '@/state/RefreshContext';

function parseMetric(value: string | null): Metric {
  return (METRICS as readonly string[]).includes(value ?? '') ? (value as Metric) : 'ovr';
}

function parseCategory(value: string | null): Category | undefined {
  return (CATEGORIES as readonly string[]).includes(value ?? '') ? (value as Category) : undefined;
}

/* -------------------------------------------------------------------------- */
/*  Top 3 — Editorial Podium                                                   */
/* -------------------------------------------------------------------------- */

function PodiumCard({
  entry,
  metric,
  featured,
  onOpen,
}: {
  entry: LeaderboardEntry;
  metric: Metric;
  featured: boolean;
  onOpen: () => void;
}) {
  const rank = entry.rank ?? 0;
  const score = entry[metric];

  if (featured) {
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Xem chi tiết ${entry.name}, hạng ${rank}`}
        className="group block h-full w-full text-left"
      >
        <div className="grid h-full grid-cols-2 overflow-hidden rounded-[2px] bg-ink lg:grid-cols-[minmax(0,47%)_minmax(0,1fr)]">
          <div className="relative aspect-[3/4] overflow-hidden bg-mist">
            <CharacterImage
              src={entry.imageUrl}
              alt={entry.name}
              eager
              sizes="(min-width: 1024px) 360px, 50vw"
              imgClassName="transition-transform duration-500 ease-swift group-hover:scale-[1.035] group-active:scale-[1.01]"
            />
            <span className="absolute left-3 top-3 rounded-full bg-white px-3 py-1.5 text-[9.5px] font-bold uppercase leading-none tracking-[0.14em] text-ink">
              Quán quân
            </span>
          </div>

          <div className="flex min-w-0 flex-col justify-between gap-4 bg-ink p-4 text-white lg:p-6">
            <div>
              <p className="text-[9.5px] font-bold uppercase leading-none tracking-[0.16em] text-white/60 lg:text-[10px]">
                {METRIC_LABELS[metric]} · <span className="tabular-nums">{entry.votes} phiếu</span>
              </p>
              <p className="mt-2 font-black leading-[0.8] tracking-[-0.07em] tabular-nums text-[64px] lg:mt-3 lg:text-[108px] xl:text-[124px]">
                {rankLabel(rank)}
              </p>
            </div>

            <div className="min-w-0">
              <p className="truncate text-[9.5px] font-bold uppercase leading-none tracking-[0.15em] text-white/55">
                {entry.category ?? 'Chưa phân loại'}
              </p>
              <p className="mt-1.5 break-words text-[17px] font-bold uppercase leading-[1.02] tracking-[-0.03em] lg:mt-2.5 lg:text-[26px] xl:text-[30px]">
                {entry.name}
              </p>
              <div className="mt-3 flex items-baseline gap-2 lg:mt-5">
                <span className="text-[34px] font-extrabold leading-[0.82] tracking-[-0.05em] tabular-nums lg:text-[52px]">
                  {formatScore(score)}
                </span>
                <span className="text-[9px] font-bold uppercase leading-none tracking-[0.16em] text-white/60 lg:text-[10px]">
                  {METRIC_LABELS[metric]}
                </span>
              </div>
            </div>
          </div>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Xem chi tiết ${entry.name}, hạng ${rank}`}
      className="group block h-full w-full text-left"
    >
      <div className="flex h-full flex-col rounded-[2px] border-b border-line bg-white lg:grid lg:grid-cols-[34%_minmax(0,1fr)] lg:border lg:border-line lg:bg-white">
        <div className="relative aspect-[3/4] overflow-hidden rounded-[2px] bg-mist">
          <CharacterImage
            src={entry.imageUrl}
            alt={entry.name}
            sizes="(min-width: 1024px) 170px, 50vw"
            imgClassName="transition-transform duration-500 ease-swift group-hover:scale-[1.035] group-active:scale-[1.01]"
          />
        </div>

        <div className="flex flex-1 flex-col justify-between gap-4 pt-3.5 lg:p-4">
          <div>
            <p className="text-[9.5px] font-bold uppercase leading-none tracking-[0.15em] text-muted">
              {METRIC_LABELS[metric]} · <span className="tabular-nums">{entry.votes} phiếu</span>
            </p>
            <p className="mt-1.5 text-[44px] font-black leading-[0.82] tracking-[-0.07em] tabular-nums lg:mt-2 lg:text-[62px]">
              {rankLabel(rank)}
            </p>
          </div>

          <div className="min-w-0">
            <p className="break-words text-[15px] font-bold uppercase leading-[1.05] tracking-[-0.03em] lg:text-[17px] xl:text-[19px]">
              {entry.name}
            </p>
            <p className="mt-2 truncate text-[9.5px] font-semibold uppercase leading-none tracking-[0.13em] text-muted">
              {entry.category ?? 'Chưa phân loại'}
            </p>
            <div className="mt-3 flex items-end justify-between gap-2 lg:mt-4">
              <p className="pb-0.5 text-[8.5px] font-bold uppercase leading-none tracking-[0.16em] text-muted">
                {METRIC_LABELS[metric]}
              </p>
              <p className="text-[25px] font-extrabold leading-[0.82] tracking-[-0.05em] tabular-nums lg:text-[32px]">
                {formatScore(score)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*  Danh sách từ #4                                                            */
/* -------------------------------------------------------------------------- */

function RankRow({
  entry,
  metric,
  onOpen,
}: {
  entry: LeaderboardEntry;
  metric: Metric;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Xem chi tiết ${entry.name}${entry.rank ? `, hạng ${entry.rank}` : ', chưa xếp hạng'}`}
      className="group grid min-h-[76px] w-full grid-cols-[30px_44px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line py-3 text-left transition-colors duration-200 hover:bg-haze lg:grid-cols-[44px_52px_minmax(0,1fr)_repeat(4,76px)_100px] lg:gap-4 lg:px-2"
    >
      <span
        className={cn(
          'text-[17px] font-extrabold leading-none tracking-[-0.05em] tabular-nums md:text-[23px]',
          entry.rank ? 'text-ink' : 'text-muted',
        )}
      >
        {entry.rank ? rankLabel(entry.rank) : '—'}
      </span>

      <div className="aspect-[3/4] w-11 overflow-hidden rounded-[2px] bg-mist md:w-[52px]">
        <CharacterImage
          src={entry.imageUrl}
          alt=""
          sizes="52px"
          imgClassName="transition-transform duration-500 ease-swift group-hover:scale-[1.05]"
        />
      </div>

      <div className="min-w-0">
        <p className="truncate text-[14.5px] font-semibold leading-tight tracking-[-0.015em] md:text-[16px]">
          {entry.name}
        </p>
        <p className="mt-1.5 truncate text-[9.5px] font-semibold uppercase leading-none tracking-[0.13em] text-muted md:text-[10px]">
          {entry.category ?? 'Chưa phân loại'}
          <span className="tabular-nums"> · {entry.votes} phiếu</span>
        </p>
      </div>

      {VOTE_METRICS.map((item) => (
        <div key={item} className="hidden text-center lg:block">
          <p className="text-[16px] font-semibold leading-none tracking-[-0.02em] tabular-nums">
            {formatScore(entry[item])}
          </p>
          <p className="mt-1.5 text-[8.5px] font-bold uppercase leading-none tracking-[0.13em] text-muted md:hidden">
            {METRIC_LABELS[item]}
          </p>
        </div>
      ))}

      <div className="text-right">
        <p className="text-[22px] font-extrabold leading-none tracking-[-0.045em] tabular-nums md:text-[27px]">
          {formatScore(entry[metric])}
        </p>
        <p className="mt-1.5 text-[9px] font-bold uppercase leading-none tracking-[0.14em] text-muted lg:hidden">
          {METRIC_LABELS[metric]}
        </p>
      </div>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function LeaderboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const metric = parseMetric(searchParams.get('metric'));
  const category = parseCategory(searchParams.get('category'));
  const mode = searchParams.get('mode') === 'all' ? 'all' : 'official';
  const minVotes = mode === 'official' ? OFFICIAL_MIN_VOTES : 0;

  const [queryInput, setQueryInput] = useState(() => searchParams.get('q') ?? '');
  const debouncedQuery = useDebouncedValue(queryInput.trim(), 300);

  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const { version } = useRefresh();
  const { openCharacter } = useCharacterSheet();

  // Đồng bộ từ khóa tìm kiếm lên URL (replace để không làm nặng lịch sử trình duyệt).
  useEffect(() => {
    setSearchParams(
      (previous) => {
        const current = previous.get('q') ?? '';
        if (current === debouncedQuery) return previous;
        const next = new URLSearchParams(previous);
        if (debouncedQuery) next.set('q', debouncedQuery);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  }, [debouncedQuery, setSearchParams]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setData(null);

    getLeaderboard(
      {
        metric,
        minVotes,
        category,
        q: debouncedQuery || undefined,
        limit: 50,
      },
      controller.signal,
    )
      .then((response) => {
        if (controller.signal.aborted) return;
        setData(response);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (isAbortError(caught)) return;
        setError(getErrorMessage(caught, 'Không thể tải bảng xếp hạng.'));
        setLoading(false);
      });

    return () => controller.abort();
  }, [metric, minVotes, category, debouncedQuery, version, reloadKey]);

  const updateParam = (key: string, value: string | null) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  };

  const handleResetFilters = () => {
    setQueryInput('');
    setSearchParams((previous) => {
      const next = new URLSearchParams();
      const currentMetric = previous.get('metric');
      if (currentMetric) next.set('metric', currentMetric);
      return next;
    });
  };

  const items = data?.items ?? [];
  const rated = items.filter((item) => item.rank !== null);
  const podium = rated.slice(0, 3);
  const rest = items.filter((item) => item.rank === null || item.rank > 3);
  const hasActiveFilters = Boolean(debouncedQuery || category || mode === 'all' || queryInput.trim());

  return (
    <div>
      {/* ------------------------------ Page title ----------------------------- */}
      <section className="mx-auto max-w-[1320px] px-5 pt-7 sm:px-6 md:px-8 md:pt-12 lg:px-10">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-[6px] w-[6px] bg-ink" />
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">
            Bảng xếp hạng cộng đồng
          </p>
        </div>
        <h1 className="mt-4 text-[46px] font-black uppercase leading-[0.9] tracking-[-0.045em] sm:text-[58px] md:text-[68px]">
          Xếp hạng.
        </h1>
        <p className="mt-4 max-w-2xl text-[15px] leading-[1.65] text-muted">
          Năm góc nhìn, một danh sách. Điểm nhóm là trung bình cộng các lượt vote hợp lệ; OVR là trung bình của
          bốn nhóm. Điểm bằng nhau, nhân vật có nhiều phiếu hơn xếp trên.
        </p>
      </section>

      {/* ------------------------------ Controls ------------------------------- */}
      <section className="mx-auto mt-7 max-w-[1320px] px-5 sm:px-6 md:mt-9 md:px-8 lg:px-10">
        <div
          role="tablist"
          aria-label="Nhóm bảng xếp hạng"
          className="no-scrollbar -mx-5 flex snap-x gap-2 overflow-x-auto px-5 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {METRICS.map((item) => {
            const active = metric === item;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => updateParam('metric', item === 'ovr' ? null : item)}
                className={cn(
                  'h-11 shrink-0 snap-start rounded-full px-5 text-[13px] font-semibold tracking-[-0.01em] transition-colors duration-200',
                  active ? 'bg-ink text-white' : 'bg-mist text-ink hover:bg-line',
                )}
              >
                {METRIC_LABELS[item]}
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
          <div className="relative">
            <SearchIcon
              size={18}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={queryInput}
              onChange={(event) => setQueryInput(event.target.value)}
              placeholder="Tìm theo tên nhân vật..."
              aria-label="Tìm theo tên nhân vật"
              maxLength={80}
              autoComplete="off"
              enterKeyHint="search"
              className="h-11 w-full rounded-full border border-line bg-haze pl-11 pr-11 text-base font-medium text-ink outline-none transition-colors duration-200 placeholder:font-normal placeholder:text-muted/80 focus:border-ink focus:bg-white focus-visible:outline-none"
            />
            {queryInput.length > 0 && (
              <button
                type="button"
                onClick={() => setQueryInput('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:text-ink"
              >
                <CloseIcon size={17} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative min-w-0 flex-1 md:w-[220px] md:flex-none">
              <label htmlFor="leaderboard-category" className="sr-only">
                Lọc theo danh mục
              </label>
              <select
                id="leaderboard-category"
                value={category ?? ''}
                onChange={(event) => updateParam('category', event.target.value || null)}
                className="h-11 w-full appearance-none truncate rounded-full border border-line bg-white pl-4 pr-9 text-base font-medium text-ink outline-none transition-colors focus:border-ink focus-visible:outline-none"
              >
                <option value="">Mọi danh mục</option>
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <ChevronDownIcon
                size={16}
                className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted"
              />
            </div>

            <div
              role="group"
              aria-label="Phạm vi xếp hạng"
              className="flex shrink-0 rounded-full bg-mist p-0.5"
            >
              <button
                type="button"
                aria-pressed={mode === 'official'}
                onClick={() => updateParam('mode', null)}
                className={cn(
                  'h-11 rounded-full px-3.5 text-[12.5px] font-semibold transition-colors duration-200 sm:px-4',
                  mode === 'official' ? 'bg-ink text-white' : 'text-muted hover:text-ink',
                )}
              >
                Chính thức
              </button>
              <button
                type="button"
                aria-pressed={mode === 'all'}
                onClick={() => updateParam('mode', 'all')}
                className={cn(
                  'h-11 rounded-full px-3.5 text-[12.5px] font-semibold transition-colors duration-200 sm:px-4',
                  mode === 'all' ? 'bg-ink text-white' : 'text-muted hover:text-ink',
                )}
              >
                Tất cả
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] leading-relaxed text-muted">
          <p>{METRIC_DESCRIPTIONS[metric]}.</p>
          <p className="tabular-nums">
            {mode === 'official'
              ? `Chính thức: chỉ tính nhân vật có từ ${OFFICIAL_MIN_VOTES} phiếu trở lên`
              : 'Tất cả: gồm cả nhân vật chưa đủ phiếu hoặc chưa có điểm'}
          </p>
        </div>
      </section>

      {/* -------------------------------- Content ------------------------------ */}
      <section className="mx-auto mt-6 max-w-[1320px] px-5 sm:px-6 md:mt-8 md:px-8 lg:px-10">
        {loading && <LeaderboardSkeleton />}

        {!loading && error && (
          <div className="border border-line bg-haze px-5 py-10 md:px-8">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Có lỗi xảy ra</p>
            <h2 className="mt-3 text-[26px] font-extrabold uppercase leading-none tracking-[-0.04em] md:text-[34px]">
              Chưa tải được bảng xếp hạng.
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors hover:bg-black"
            >
              <RefreshIcon size={17} />
              Thử lại
            </button>
          </div>
        )}

        {!loading && !error && data && items.length === 0 && (
          <div className="border border-line bg-haze px-5 py-10 md:px-8 md:py-12">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Trống</p>
            <h2 className="mt-3 text-[28px] font-extrabold uppercase leading-none tracking-[-0.04em] md:text-[36px]">
              Không có nhân vật phù hợp.
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
              {mode === 'official'
                ? 'Chưa có nhân vật nào đạt điều kiện hiển thị với bộ lọc hiện tại. Thử chuyển sang “Tất cả” hoặc xóa bộ lọc.'
                : 'Thử từ khóa ngắn hơn, chọn danh mục khác, hoặc đề cử nhân vật mới cho cộng đồng.'}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors hover:bg-black"
              >
                <RefreshIcon size={16} />
                Xóa bộ lọc
              </button>
              <Link
                to="/de-cu"
                className="inline-flex h-12 items-center justify-center rounded-full border border-ink px-6 text-sm font-semibold text-ink transition-colors hover:bg-white"
              >
                Đề cử nhân vật
              </Link>
            </div>
          </div>
        )}

        {!loading && !error && data && items.length > 0 && (
          <div className="pb-4">
            {podium.length > 0 && (
              <div className="grid grid-cols-2 gap-3 md:gap-5 lg:flex lg:items-stretch lg:gap-5">
                {podium[0] && (
                  <div className="col-span-2 lg:w-[61%] lg:shrink-0">
                    <PodiumCard
                      entry={podium[0]}
                      metric={metric}
                      featured
                      onOpen={() => openCharacter(podium[0]!.id)}
                    />
                  </div>
                )}
                {podium.length > 1 && (
                  <div className="col-span-2 grid grid-cols-2 gap-3 md:gap-5 lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-5">
                    {podium.slice(1).map((entry) => (
                      <div key={entry.id} className="min-w-0 lg:flex-1">
                        <PodiumCard
                          entry={entry}
                          metric={metric}
                          featured={false}
                          onOpen={() => openCharacter(entry.id)}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {rest.length > 0 && (
              <div className={cn(podium.length > 0 && 'mt-10 md:mt-14')}>
                <div className="mb-1 flex items-center justify-between gap-4">
                  <h2 className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">
                    {podium.length > 0 ? 'Bảng xếp hạng tiếp theo' : 'Danh sách nhân vật'}
                  </h2>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted tabular-nums">
                    {items.length} nhân vật
                  </span>
                </div>

                {/* Tiêu đề cột trên desktop */}
                <div className="hidden border-b border-ink py-3 lg:grid lg:grid-cols-[44px_52px_minmax(0,1fr)_repeat(4,76px)_100px] lg:gap-4 lg:px-2">
                  <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">#</span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">Ảnh</span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">Nhân vật</span>
                  {VOTE_METRICS.map((item) => (
                    <span
                      key={item}
                      className={cn(
                        'text-center text-[9px] font-bold uppercase tracking-[0.14em]',
                        metric === item ? 'text-ink' : 'text-muted',
                      )}
                    >
                      {METRIC_LABELS[item]}
                    </span>
                  ))}
                  <span className="text-right text-[9px] font-bold uppercase tracking-[0.14em] text-ink">
                    {METRIC_LABELS[metric]}
                  </span>
                </div>
                <div className="border-t border-line lg:border-t-0">
                  {rest.map((entry) => (
                    <RankRow
                      key={entry.id}
                      entry={entry}
                      metric={metric}
                      onOpen={() => openCharacter(entry.id)}
                    />
                  ))}
                </div>
              </div>
            )}

            {rest.length === 0 && podium.length > 0 && data.items.length === items.length && (
              <p className="mt-6 text-center text-[12px] text-muted">
                {hasActiveFilters
                  ? 'Đang hiển thị toàn bộ kết quả khớp bộ lọc hiện tại.'
                  : 'Đang hiển thị toàn bộ nhân vật đủ điều kiện.'}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function LeaderboardSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="grid grid-cols-2 gap-3 md:gap-5 lg:flex lg:items-stretch lg:gap-5">
        <div className="col-span-2 overflow-hidden rounded-[2px] lg:w-[61%] lg:shrink-0">
          <div className="grid h-full grid-cols-2 bg-ink lg:grid-cols-[minmax(0,47%)_minmax(0,1fr)]">
            <Skeleton className="aspect-[3/4] w-full rounded-[2px]" />
            <div className="flex flex-col justify-between gap-4 bg-ink p-4 lg:p-6">
              <div className="space-y-3">
                <Skeleton className="h-2.5 w-24 rounded-full bg-white/20" />
                <Skeleton className="h-12 w-28 rounded-full bg-white/20 lg:h-24 lg:w-44" />
              </div>
              <div className="space-y-3">
                <Skeleton className="h-2.5 w-20 rounded-full bg-white/20" />
                <Skeleton className="h-5 w-2/3 rounded-full bg-white/20 lg:h-7" />
                <Skeleton className="h-8 w-24 rounded-full bg-white/20 lg:h-12 lg:w-32" />
              </div>
            </div>
          </div>
        </div>
        <div className="col-span-2 grid grid-cols-2 gap-3 md:gap-5 lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-5">
          {[1, 2].map((item) => (
            <div key={item} className="min-w-0 lg:flex-1">
              <div className="flex h-full flex-col rounded-[2px] border-b border-line lg:grid lg:grid-cols-[34%_minmax(0,1fr)] lg:border lg:border-line">
                <Skeleton className="aspect-[3/4] w-full rounded-[2px]" />
                <div className="flex flex-1 flex-col justify-between gap-4 pt-3.5 lg:p-4">
                  <div className="space-y-2.5">
                    <Skeleton className="h-2.5 w-24 rounded-full" />
                    <Skeleton className="h-10 w-20 rounded-full lg:h-12 lg:w-24" />
                  </div>
                  <div className="space-y-2.5">
                    <Skeleton className="h-4 w-2/3 rounded-full lg:h-5" />
                    <div className="flex items-end justify-between gap-3">
                      <Skeleton className="h-2.5 w-12 rounded-full" />
                      <Skeleton className="h-6 w-14 rounded-full lg:h-8" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-10 space-y-0 md:mt-14">
        <Skeleton className="mb-4 h-3 w-40 rounded-full" />
        {[0, 1, 2, 3, 4].map((item) => (
          <div key={item} className="flex items-center gap-3 border-t border-line py-3.5">
            <Skeleton className="h-5 w-7 rounded-full" />
            <Skeleton className="aspect-[3/4] w-11 rounded-[2px]" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-2/5 rounded-full" />
              <Skeleton className="h-2.5 w-1/4 rounded-full" />
            </div>
            <Skeleton className="h-6 w-12 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
