import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  getCharacter,
  getErrorMessage,
  isAbortError,
  reportCharacter,
  voteCharacter,
  type CharacterDetail,
} from '@/api/client';
import { CharacterImage } from '@/components/CharacterImage';
import { CloseIcon, FlagIcon, RefreshIcon } from '@/components/Icons';
import { ScoreRadar, ScoreBars } from '@/components/ScoreVisuals';
import { ScoreSliders } from '@/components/ScoreSliders';
import { Skeleton } from '@/components/Skeleton';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { cn } from '@/lib/cn';
import { DEFAULT_VOTE_VALUES, REPORT_REASONS } from '@/shared/constants';
import { reportRequestSchema } from '@/shared/schemas';
import {
  computeOvrDraft,
  formatScore,
  toOutOf40,
  type VoteValues,
} from '@/shared/score';
import { useRefresh } from '@/state/RefreshContext';
import { useToast } from '@/state/ToastContext';

interface CharacterDetailSheetProps {
  characterId: string | null;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function CharacterDetailSheet({ characterId, onClose }: CharacterDetailSheetProps) {
  const open = characterId !== null;
  const [character, setCharacter] = useState<CharacterDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [draft, setDraft] = useState<VoteValues>({ ...DEFAULT_VOTE_VALUES });
  const [submitting, setSubmitting] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportNote, setReportNote] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reported, setReported] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();
  const { refresh } = useRefresh();

  useLockBodyScroll(open);
  useEscapeKey(open, onClose);

  useEffect(() => {
    if (!characterId) {
      setCharacter(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setCharacter(null);
    setReportOpen(false);
    setReported(false);
    setReportError(null);
    setReportNote('');
    setReportReason(REPORT_REASONS[0]);

    getCharacter(characterId, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setCharacter(data);
        setDraft(
          data.userVote
            ? {
                appearance: data.userVote.appearance,
                personality: data.userVote.personality,
                iq: data.userVote.iq,
                eq: data.userVote.eq,
              }
            : { ...DEFAULT_VOTE_VALUES },
        );
      })
      .catch((caught: unknown) => {
        if (isAbortError(caught)) return;
        setError(getErrorMessage(caught, 'Không thể tải thông tin nhân vật.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [characterId, reloadKey]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => dialogRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [open]);

  const handleDialogKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const root = dialogRef.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      (node) => node.offsetParent !== null,
    );
    if (nodes.length === 0) {
      event.preventDefault();
      return;
    }
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (!first || !last) return;

    const activeElement = document.activeElement;
    if (event.shiftKey && (activeElement === first || !root.contains(activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }, []);

  const handleVote = async () => {
    if (!character || submitting) return;
    setSubmitting(true);
    try {
      const result = await voteCharacter(character.id, draft);
      setCharacter(result.character);
      setDraft({
        appearance: result.character.userVote?.appearance ?? draft.appearance,
        personality: result.character.userVote?.personality ?? draft.personality,
        iq: result.character.userVote?.iq ?? draft.iq,
        eq: result.character.userVote?.eq ?? draft.eq,
      });
      refresh();
      showToast(
        result.updated
          ? `Đã cập nhật đánh giá cho ${result.character.name}.`
          : `Đã gửi đánh giá cho ${result.character.name}.`,
        'success',
      );
    } catch (caught: unknown) {
      showToast(getErrorMessage(caught, 'Không thể lưu đánh giá. Vui lòng thử lại.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!character || reportSubmitting) return;

    const note = reportNote.trim();
    const reason = note ? `${reportReason}: ${note}` : reportReason;
    const parsed = reportRequestSchema.safeParse({ reason });
    if (!parsed.success) {
      setReportError(parsed.error.issues[0]?.message ?? 'Nội dung báo cáo chưa hợp lệ.');
      return;
    }

    setReportSubmitting(true);
    setReportError(null);
    try {
      await reportCharacter(character.id, parsed.data.reason);
      setReported(true);
      setReportOpen(false);
      setReportNote('');
      showToast('Đã gửi báo cáo. Cảm ơn bạn đã giúp giữ cộng đồng sạch.', 'success');
    } catch (caught: unknown) {
      setReportError(getErrorMessage(caught, 'Không thể gửi báo cáo. Vui lòng thử lại.'));
    } finally {
      setReportSubmitting(false);
    }
  };

  if (!open) return null;

  const hasVoted = Boolean(character?.userVote);
  const draftOvr = computeOvrDraft(draft);

  return createPortal(
    <div className="fixed inset-0 z-[70]" role="presentation">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="backdrop-enter absolute inset-0 bg-black/40"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="character-sheet-title"
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
        className="sheet-enter-mobile absolute inset-x-0 bottom-0 flex max-h-[92dvh] flex-col rounded-t-[18px] bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.10)] outline-none md:inset-y-0 md:left-auto md:right-0 md:h-full md:max-h-none md:w-[460px] md:rounded-none md:shadow-[-8px_0_30px_rgba(0,0,0,0.10)]"
      >
        <div aria-hidden="true" className="flex shrink-0 justify-center pb-1 pt-2.5 md:hidden">
          <div className="h-1 w-10 rounded-full bg-line" />
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-1 pt-0.5 md:px-6 md:pb-2 md:pt-4">
          <span className="truncate text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
            {character?.category ?? 'Chi tiết nhân vật'}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết nhân vật"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-mist"
          >
            <CloseIcon size={22} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(24px+env(safe-area-inset-bottom,0px))] md:px-6 md:pb-8">
          {loading && <SheetSkeleton />}

          {!loading && error && (
            <div className="flex flex-col items-start gap-4 py-10">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Không tải được</p>
              <h2 id="character-sheet-title" className="text-[28px] font-extrabold uppercase leading-none tracking-[-0.04em]">
                Có lỗi xảy ra.
              </h2>
              <p className="text-sm leading-relaxed text-muted">{error}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setReloadKey((key) => key + 1)}
                  className="flex h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-black"
                >
                  <RefreshIcon size={16} />
                  Thử lại
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-11 items-center justify-center rounded-full border border-line px-5 text-sm font-semibold text-ink transition-colors hover:bg-mist"
                >
                  Đóng
                </button>
              </div>
            </div>
          )}

          {!loading && !error && character && (
            <>
              {/* Tổng quan: ảnh 3:4 + tên + OVR */}
              <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-4 pt-1 md:grid-cols-[168px_minmax(0,1fr)] md:gap-5">
                <div className="aspect-[3/4] overflow-hidden rounded-[2px] bg-mist">
                  <CharacterImage src={character.imageUrl} alt={character.name} eager />
                </div>

                <div className="flex min-w-0 flex-col justify-between py-0.5">
                  <h2
                    id="character-sheet-title"
                    className="text-balance text-[27px] font-extrabold uppercase leading-[0.96] tracking-[-0.04em] md:text-[31px]"
                  >
                    {character.name}
                  </h2>

                  <div>
                    <div className="flex items-end gap-1.5">
                      <span className="text-[48px] font-extrabold leading-[0.85] tracking-[-0.055em] tabular-nums md:text-[54px]">
                        {formatScore(character.ovr)}
                      </span>
                      <span className="pb-0.5 text-[11px] font-semibold leading-none text-muted">/10</span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-muted">
                      <span className="tabular-nums">{character.votes} lượt vote</span>
                      {character.ovr !== null && (
                        <span className="tabular-nums">{formatScore(toOutOf40(character.ovr), 1)}/40</span>
                      )}
                    </div>
                    {hasVoted && (
                      <span className="mt-2.5 inline-flex items-center rounded-full bg-mist px-2.5 py-1 text-[9.5px] font-bold uppercase leading-none tracking-[0.12em] text-ink">
                        Bạn đã chấm
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <p className="mt-4 text-[13.5px] leading-[1.65] text-[#3d3d3f]">{character.description}</p>

              {/* Điểm chi tiết */}
              <section aria-label="Phân tích điểm" className="mt-6 border-t border-line pt-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Phân tích điểm</h3>
                  <span className="text-[10px] font-medium tabular-nums text-muted">Thang 10</span>
                </div>

                <ScoreRadar scores={character.votes > 0 ? character : null} className="mt-2" />
                <ScoreBars scores={character.votes > 0 ? character : null} className="mt-3" />
              </section>

              {/* Form chấm điểm ngay trong sheet */}
              <section aria-label="Đánh giá của bạn" className="mt-6 border-t border-line pt-5">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                      {hasVoted ? 'Cập nhật đánh giá' : 'Đánh giá của bạn'}
                    </p>
                    <h3 className="mt-1.5 text-[19px] font-bold leading-none tracking-[-0.03em]">
                      {hasVoted ? 'Chỉnh lại điểm của bạn' : 'Chấm điểm nhân vật này'}
                    </h3>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">OVR</p>
                    <p className="mt-1 text-[24px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">
                      {draftOvr.toFixed(2)}
                    </p>
                  </div>
                </div>

                <ScoreSliders values={draft} onChange={setDraft} idPrefix="sheet-vote" className="mt-2" disabled={submitting} />

                <button
                  type="button"
                  onClick={handleVote}
                  disabled={submitting}
                  className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors duration-200 hover:bg-black disabled:opacity-60"
                >
                  {submitting && <RefreshIcon size={17} className="spin" />}
                  {submitting ? 'Đang lưu...' : hasVoted ? 'Cập nhật đánh giá' : 'Gửi đánh giá'}
                </button>
                <p className="mt-2.5 text-center text-[11px] leading-relaxed text-muted">
                  Mỗi người một lượt cho mỗi nhân vật. Gửi lại sẽ cập nhật, không cộng dồn.
                </p>
              </section>

              {/* Báo cáo nội dung */}
              <section aria-label="Báo cáo nội dung" className="mt-7 border-t border-line pt-3">
                {reported ? (
                  <p className="py-2 text-[12.5px] leading-relaxed text-muted">
                    Cảm ơn bạn. Báo cáo đã được ghi nhận và sẽ được xem xét.
                  </p>
                ) : !reportOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      setReportOpen(true);
                      setReportError(null);
                    }}
                    className="flex h-11 items-center gap-2 text-[12.5px] font-medium text-muted transition-colors hover:text-ink"
                  >
                    <FlagIcon size={15} />
                    Báo cáo nội dung vi phạm
                  </button>
                ) : (
                  <form onSubmit={handleReport} noValidate>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Báo cáo nhân vật</p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#3d3d3f]">
                      Chọn lý do phù hợp nhất. Báo cáo của bạn được gửi ẩn danh.
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Lý do báo cáo">
                      {REPORT_REASONS.map((reason) => {
                        const active = reportReason === reason;
                        return (
                          <button
                            key={reason}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setReportReason(reason)}
                            className={cn(
                              'flex min-h-[44px] items-center rounded-full border px-3.5 text-[12.5px] font-medium transition-colors duration-200',
                              active
                                ? 'border-ink bg-ink text-white'
                                : 'border-line bg-white text-ink hover:bg-mist',
                            )}
                          >
                            {reason}
                          </button>
                        );
                      })}
                    </div>

                    <label htmlFor="report-note" className="mt-3 block text-[12px] font-semibold text-[#3d3d3f]">
                      Chi tiết thêm <span className="font-normal text-muted">(không bắt buộc)</span>
                    </label>
                    <textarea
                      id="report-note"
                      value={reportNote}
                      onChange={(event) => setReportNote(event.target.value)}
                      rows={2}
                      maxLength={200}
                      placeholder="Mô tả ngắn gọn vấn đề bạn gặp..."
                      className="mt-1.5 w-full resize-none rounded-[4px] border border-line bg-haze px-3 py-2.5 text-base leading-relaxed text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-ink focus-visible:outline-none"
                    />

                    {reportError && (
                      <p role="alert" className="mt-2 text-[12.5px] font-medium text-[#B42318]">
                        {reportError}
                      </p>
                    )}

                    <div className="mt-3 flex gap-2">
                      <button
                        type="submit"
                        disabled={reportSubmitting}
                        className="flex h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-[13px] font-semibold text-white transition-colors hover:bg-black disabled:opacity-60"
                      >
                        {reportSubmitting && <RefreshIcon size={15} className="spin" />}
                        {reportSubmitting ? 'Đang gửi...' : 'Gửi báo cáo'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReportOpen(false);
                          setReportError(null);
                        }}
                        className="flex h-11 items-center justify-center rounded-full px-4 text-[13px] font-semibold text-muted transition-colors hover:bg-mist hover:text-ink"
                      >
                        Hủy
                      </button>
                    </div>
                  </form>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function SheetSkeleton() {
  return (
    <div aria-hidden="true" className="pt-1">
      <div className="grid grid-cols-[140px_minmax(0,1fr)] gap-4 md:grid-cols-[168px_minmax(0,1fr)] md:gap-5">
        <Skeleton className="aspect-[3/4] w-full rounded-[2px]" />
        <div className="flex flex-col justify-between py-1">
          <div className="space-y-2">
            <Skeleton className="h-7 w-11/12 rounded-full" />
            <Skeleton className="h-7 w-2/3 rounded-full" />
          </div>
          <div className="space-y-2.5">
            <Skeleton className="h-11 w-28 rounded-full" />
            <Skeleton className="h-3 w-24 rounded-full" />
          </div>
        </div>
      </div>
      <div className="mt-5 space-y-2.5">
        <Skeleton className="h-3 w-full rounded-full" />
        <Skeleton className="h-3 w-11/12 rounded-full" />
        <Skeleton className="h-3 w-3/5 rounded-full" />
      </div>
      <div className="mt-7 border-t border-line pt-5">
        <Skeleton className="mx-auto h-[190px] w-[260px] rounded-[8px]" />
        <div className="mt-4 space-y-3">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-3.5 w-full rounded-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
