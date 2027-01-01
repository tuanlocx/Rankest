import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  getCharacters,
  getErrorMessage,
  getLeaderboard,
  isAbortError,
  type CharacterSummary,
  type LeaderboardEntry,
} from '@/api/client';
import { CharacterCard } from '@/components/CharacterCard';
import { CharacterImage } from '@/components/CharacterImage';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  RefreshIcon,
} from '@/components/Icons';
import { CharacterCardSkeleton, Skeleton } from '@/components/Skeleton';
import { METRIC_LABELS, OFFICIAL_MIN_VOTES, type VoteMetric } from '@/shared/constants';
import { formatScore, rankLabel } from '@/shared/score';
import { useCharacterSheet } from '@/state/CharacterSheetContext';
import { useRefresh } from '@/state/RefreshContext';
import { useToast } from '@/state/ToastContext';

interface HomeData {
  top3: LeaderboardEntry[];
  leaders: Array<{ metric: VoteMetric; item: LeaderboardEntry | null }>;
  recent: CharacterSummary[];
  totalCharacters: number;
}

const STEPS = [
  {
    number: '01',
    title: 'Đề cử',
    description: 'Gửi nhân vật bạn thấy thú vị kèm ảnh 3:4 và một dòng giới thiệu ngắn.',
  },
  {
    number: '02',
    title: 'Chấm 4 điểm',
    description: 'Mỗi người chấm Ngoại hình, Tính cách, IQ, EQ từ 1 đến 10. Gửi lại để cập nhật.',
  },
  {
    number: '03',
    title: 'Xếp hạng',
    description: 'Điểm trung bình tạo nên OVR và 5 bảng xếp hạng. Đủ 3 phiếu vào bảng Chính thức.',
  },
] as const;

async function fetchHome(signal?: AbortSignal): Promise<HomeData> {
  const [ovr, appearance, personality, iq, eq, recent] = await Promise.all([
    getLeaderboard({ metric: 'ovr', minVotes: OFFICIAL_MIN_VOTES, limit: 3 }, signal),
    getLeaderboard({ metric: 'appearance', minVotes: OFFICIAL_MIN_VOTES, limit: 1 }, signal),
    getLeaderboard({ metric: 'personality', minVotes: OFFICIAL_MIN_VOTES, limit: 1 }, signal),
    getLeaderboard({ metric: 'iq', minVotes: OFFICIAL_MIN_VOTES, limit: 1 }, signal),
    getLeaderboard({ metric: 'eq', minVotes: OFFICIAL_MIN_VOTES, limit: 1 }, signal),
    getCharacters({ limit: 8 }, signal),
  ]);

  return {
    top3: ovr.items,
    leaders: [
      { metric: 'appearance', item: appearance.items[0] ?? null },
      { metric: 'personality', item: personality.items[0] ?? null },
      { metric: 'iq', item: iq.items[0] ?? null },
      { metric: 'eq', item: eq.items[0] ?? null },
    ],
    recent: recent.items,
    totalCharacters: recent.total,
  };
}

function SectionHeading({
  index,
  title,
  action,
}: {
  index: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3 md:mb-7">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">{index}</p>
        <h2 className="mt-2 text-[28px] font-extrabold uppercase leading-[0.95] tracking-[-0.04em] sm:text-[34px] md:text-[42px]">
          {title}
        </h2>
      </div>
      {action ? <div className="shrink-0 pb-0.5">{action}</div> : null}
    </div>
  );
}

export default function HomePage() {
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const hasLoadedRef = useRef(false);

  const { version } = useRefresh();
  const { openCharacter } = useCharacterSheet();
  const { showToast } = useToast();

  useEffect(() => {
    const controller = new AbortController();
    if (!hasLoadedRef.current) setLoading(true);
    setError(null);

    fetchHome(controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        setData(next);
        hasLoadedRef.current = true;
      })
      .catch((caught: unknown) => {
        if (isAbortError(caught)) return;
        if (!hasLoadedRef.current) setError(getErrorMessage(caught, 'Không thể tải dữ liệu trang chủ.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [version, reloadKey]);

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    setError(null);
    try {
      const next = await fetchHome();
      setData(next);
      hasLoadedRef.current = true;
      showToast('Đã làm mới dữ liệu.', 'success');
    } catch (caught: unknown) {
      const message = getErrorMessage(caught, 'Không thể làm mới dữ liệu.');
      showToast(message, 'error');
      if (!hasLoadedRef.current) setError(message);
    } finally {
      setRefreshing(false);
    }
  }, [refreshing, showToast]);

  const showInitialSkeleton = loading && !data;
  const showError = Boolean(error) && !data;

  return (
    <div>
      {/* ------------------------------- HERO ------------------------------- */}
      <section className="mx-auto max-w-[1320px] px-5 pb-12 pt-7 sm:px-6 md:px-8 md:pb-16 md:pt-14 lg:px-10 lg:pb-20 lg:pt-20">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-[6px] w-[6px] bg-ink" />
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">
            Cộng đồng đánh giá · 4 chỉ số
          </p>
        </div>

        <div className="mt-5 grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-8">
          <h1 className="text-balance text-[clamp(2.95rem,12.6vw,4.5rem)] font-black uppercase leading-[0.92] tracking-[-0.045em] lg:col-span-8 lg:text-[clamp(4.5rem,6.8vw,6.25rem)]">
            <span className="block">Ai là người</span>
            <span className="block">đáng rate</span>
            <span className="block">nhất?</span>
          </h1>

          <div className="lg:col-span-4 lg:pb-2">
            <p className="max-w-md text-[15px] leading-[1.65] text-muted md:text-base">
              Chấm điểm Ngoại hình, Tính cách, IQ và EQ. Cộng đồng quyết định ai thực sự đáng rate.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link
                to="/binh-chon"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors duration-200 hover:bg-black"
              >
                Bình chọn ngay
                <ArrowRightIcon size={17} />
              </Link>
              <Link
                to="/bang-xep-hang"
                className="inline-flex h-12 items-center justify-center rounded-full border border-ink bg-white px-6 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-mist"
              >
                Xem bảng xếp hạng
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-10 hidden items-center gap-6 border-t border-line pt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted md:flex">
          <span className="tabular-nums">{data ? `${data.totalCharacters} nhân vật` : '— nhân vật'}</span>
          <span className="tabular-nums">5 bảng xếp hạng</span>
          <span className="tabular-nums">4 chỉ số</span>
          <span className="tabular-nums">1 lượt / người / nhân vật</span>
        </div>
      </section>

      {showInitialSkeleton && <HomeSkeleton />}

      {showError && (
        <section className="mx-auto max-w-[1320px] px-5 sm:px-6 md:px-8 lg:px-10">
          <div className="border border-line bg-haze px-5 py-10 md:px-8 md:py-12">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Mất kết nối</p>
            <h2 className="mt-3 text-[28px] font-extrabold uppercase leading-none tracking-[-0.04em] md:text-[36px]">
              Chưa tải được dữ liệu.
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
        </section>
      )}

      {data && (
        <>
          {/* ----------------------------- TOP 3 OVR ----------------------------- */}
          <section aria-labelledby="home-top3" className="mx-auto max-w-[1320px] px-5 sm:px-6 md:px-8 lg:px-10">
            <SectionHeading
              index="01 / Bảng xếp hạng"
              title="Top 3 OVR"
              action={
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={refreshing}
                    aria-label="Làm mới dữ liệu"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-ink transition-colors hover:bg-mist disabled:opacity-60"
                  >
                    <RefreshIcon size={17} className={refreshing ? 'spin' : undefined} />
                  </button>
                  <Link
                    to="/bang-xep-hang"
                    className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-ink transition-colors hover:bg-mist"
                  >
                    Xem tất cả
                    <ArrowUpRightIcon size={16} />
                  </Link>
                </div>
              }
            />

            {data.top3.length === 0 ? (
              <div className="border border-line bg-haze px-5 py-8">
                <p className="text-sm leading-relaxed text-muted">
                  Chưa có nhân vật nào đủ {OFFICIAL_MIN_VOTES} lượt vote để lên bảng Chính thức. Hãy là người đầu
                  tiên chấm điểm!
                </p>
                <Link
                  to="/binh-chon"
                  className="mt-4 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white"
                >
                  Bình chọn ngay
                </Link>
              </div>
            ) : (
              <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pb-0">
                {data.top3.map((entry, index) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => openCharacter(entry.id)}
                    aria-label={`Xem chi tiết ${entry.name}`}
                    className="group w-[78vw] max-w-[320px] shrink-0 snap-start text-left md:w-auto md:max-w-none"
                  >
                    <div className="relative aspect-[3/4] overflow-hidden rounded-[2px] bg-mist">
                      <CharacterImage
                        src={entry.imageUrl}
                        alt={entry.name}
                        eager={index < 2}
                        sizes="(min-width: 768px) 33vw, 78vw"
                        imgClassName="transition-transform duration-500 ease-swift group-hover:scale-[1.035] group-active:scale-[1.01]"
                      />
                      <span className="absolute left-3 top-3 rounded-full bg-white px-3 py-1.5 text-[10px] font-bold uppercase leading-none tracking-[0.14em] tabular-nums text-ink">
                        {rankLabel(entry.rank ?? index + 1)}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-3 pt-3.5">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-muted">
                          {entry.category ?? 'Chưa phân loại'}
                        </p>
                        <h3 className="mt-1.5 line-clamp-2 text-[20px] font-bold uppercase leading-[1.05] tracking-[-0.035em] lg:text-[24px]">
                          {entry.name}
                        </h3>
                        <p className="mt-2 text-[11px] font-medium tabular-nums text-muted">
                          {entry.votes} lượt vote
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[34px] font-extrabold leading-[0.85] tracking-[-0.05em] tabular-nums lg:text-[42px]">
                          {formatScore(entry.ovr)}
                        </p>
                        <p className="mt-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-muted">OVR</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* -------------------------- 4 LEADERS BY METRIC ----------------------- */}
          <section aria-labelledby="home-leaders" className="mx-auto mt-14 max-w-[1320px] px-5 sm:px-6 md:mt-24 md:px-8 lg:px-10">
            <SectionHeading index="02 / Dẫn đầu" title="Dẫn đầu theo chỉ số" />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
              {data.leaders.map(({ metric, item }) => (
                <button
                  key={metric}
                  type="button"
                  disabled={!item}
                  onClick={() => item && openCharacter(item.id)}
                  aria-label={item ? `Xem chi tiết ${item.name} — dẫn đầu ${METRIC_LABELS[metric]}` : undefined}
                  className="group flex min-h-[178px] flex-col justify-between border border-line bg-haze p-3.5 text-left transition-colors duration-200 hover:border-ink disabled:cursor-default disabled:hover:border-line md:min-h-[224px] md:p-5"
                >
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                      {METRIC_LABELS[metric]}
                    </p>
                    <p className="mt-1 text-[40px] font-black leading-none tracking-[-0.06em] tabular-nums md:text-[54px]">
                      #1
                    </p>
                  </div>

                  {item ? (
                    <div className="mt-4 flex items-end gap-2 md:mt-6 md:gap-3.5">
                      <div className="aspect-[3/4] w-10 shrink-0 overflow-hidden rounded-[2px] bg-mist sm:w-[46px] md:w-[62px]">
                        <CharacterImage
                          src={item.imageUrl}
                          alt=""
                          imgClassName="transition-transform duration-500 ease-swift group-hover:scale-105"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold leading-tight tracking-[-0.015em] sm:text-[14px] md:text-[16px]">
                          {item.name}
                        </p>
                        <p className="mt-1 text-[10.5px] font-medium tabular-nums text-muted md:text-[11px]">
                          {item.votes} phiếu
                        </p>
                        <p className="mt-1.5 text-[24px] font-extrabold leading-none tracking-[-0.045em] tabular-nums md:text-[30px]">
                          {formatScore(item[metric])}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-4 text-sm leading-relaxed text-muted">Chưa đủ phiếu để xếp hạng.</p>
                  )}
                </button>
              ))}
            </div>
          </section>

          {/* ------------------------------ HOW IT WORKS ------------------------- */}
          <section className="mt-16 bg-haze py-12 md:mt-24 md:py-20">
            <div className="mx-auto max-w-[1320px] px-5 sm:px-6 md:px-8 lg:px-10">
              <SectionHeading index="03 / Cách hoạt động" title="Cách tính điểm" />
              <div className="grid gap-8 md:grid-cols-3 md:gap-10">
                {STEPS.map((step) => (
                  <div key={step.number} className="border-t-2 border-ink pt-5 md:border-t md:border-line md:pt-6">
                    <p className="text-[56px] font-black leading-none tracking-[-0.06em] tabular-nums md:text-[72px]">
                      {step.number}
                    </p>
                    <h3 className="mt-5 text-[20px] font-extrabold uppercase leading-none tracking-[-0.03em] md:text-[22px]">
                      {step.title}
                    </h3>
                    <p className="mt-3 max-w-xs text-sm leading-[1.65] text-muted">{step.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ----------------------------- RECENTLY ADDED ------------------------ */}
          <section className="mx-auto mt-14 max-w-[1320px] px-5 sm:px-6 md:mt-24 md:px-8 lg:px-10">
            <SectionHeading
              index="04 / Mới cập bến"
              title="Mới thêm gần đây"
              action={
                <Link
                  to="/de-cu"
                  className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line px-4 text-[13px] font-semibold text-ink transition-colors hover:bg-mist"
                >
                  Đề cử
                  <ArrowUpRightIcon size={16} />
                </Link>
              }
            />
            <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-4 md:gap-x-6 md:gap-y-10">
              {data.recent.map((character) => (
                <CharacterCard
                  key={character.id}
                  character={character}
                  onClick={() => openCharacter(character.id)}
                />
              ))}
            </div>
          </section>

          {/* ------------------------------- CTA BAND ---------------------------- */}
          <section className="mx-auto mt-16 max-w-[1320px] px-5 sm:px-6 md:mt-24 md:px-8 lg:px-10">
            <div className="flex flex-col gap-7 bg-ink px-6 py-10 text-white md:flex-row md:items-end md:justify-between md:px-12 md:py-14">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
                  Cộng đồng cần bạn
                </p>
                <h2 className="mt-3 max-w-[560px] text-[34px] font-black uppercase leading-[0.94] tracking-[-0.04em] md:text-[54px]">
                  Biết ai đó
                  <br />
                  xứng đáng?
                </h2>
              </div>
              <Link
                to="/de-cu"
                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 self-start rounded-full bg-white px-7 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-line md:self-auto"
              >
                Đề cử ngay
                <ArrowUpRightIcon size={17} />
              </Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div aria-hidden="true">
      <section className="mx-auto max-w-[1320px] px-5 sm:px-6 md:px-8 lg:px-10">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-3">
            <Skeleton className="h-2.5 w-28 rounded-full" />
            <Skeleton className="h-9 w-48 rounded-full md:h-12 md:w-64" />
          </div>
          <Skeleton className="h-11 w-28 rounded-full" />
        </div>
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="space-y-3">
              <Skeleton className="aspect-[3/4] w-full rounded-[2px]" />
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 space-y-2.5">
                  <Skeleton className="h-2.5 w-1/3 rounded-full" />
                  <Skeleton className="h-5 w-2/3 rounded-full" />
                </div>
                <Skeleton className="h-9 w-16 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-14 max-w-[1320px] px-5 sm:px-6 md:mt-24 md:px-8 lg:px-10">
        <div className="mb-6 space-y-3">
          <Skeleton className="h-2.5 w-28 rounded-full" />
          <Skeleton className="h-9 w-64 rounded-full md:h-12 md:w-80" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-[178px] w-full rounded-[2px] md:h-[224px]" />
          ))}
        </div>
      </section>

      <section className="mx-auto mt-14 max-w-[1320px] px-5 sm:px-6 md:mt-24 md:px-8 lg:px-10">
        <div className="mb-6 space-y-3">
          <Skeleton className="h-2.5 w-28 rounded-full" />
          <Skeleton className="h-9 w-56 rounded-full md:h-12 md:w-72" />
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-4 md:gap-x-6">
          {[0, 1, 2, 3].map((item) => (
            <CharacterCardSkeleton key={item} />
          ))}
        </div>
      </section>
    </div>
  );
}
