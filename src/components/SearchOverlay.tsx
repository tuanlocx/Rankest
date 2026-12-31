import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getCharacters,
  getErrorMessage,
  isAbortError,
  type CharacterSummary,
} from '@/api/client';
import { CharacterImage } from '@/components/CharacterImage';
import { ArrowUpRightIcon, CloseIcon, SearchIcon } from '@/components/Icons';
import { Skeleton } from '@/components/Skeleton';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll';
import { formatScore } from '@/shared/score';
import { useCharacterSheet } from '@/state/CharacterSheetContext';

interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
}

export function SearchOverlay({ open, onClose }: SearchOverlayProps) {
  const [query, setQuery] = useState('');
  const trimmedQuery = query.trim();
  const debouncedQuery = useDebouncedValue(trimmedQuery, 260);

  const [results, setResults] = useState<CharacterSummary[]>([]);
  const [fetching, setFetching] = useState(false);
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const { openCharacter } = useCharacterSheet();

  useLockBodyScroll(open);
  useEscapeKey(open, onClose);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setResults([]);
    setError(null);
    setLoadedQuery(null);
    setFetching(true);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setFetching(true);
    setError(null);

    getCharacters(
      debouncedQuery ? { q: debouncedQuery, limit: 10 } : { limit: 6 },
      controller.signal,
    )
      .then((response) => {
        if (controller.signal.aborted) return;
        setResults(response.items);
        setLoadedQuery(debouncedQuery);
      })
      .catch((caught: unknown) => {
        if (isAbortError(caught)) return;
        setResults([]);
        setError(getErrorMessage(caught, 'Không thể tìm kiếm lúc này.'));
        setLoadedQuery(debouncedQuery);
      })
      .finally(() => {
        if (!controller.signal.aborted) setFetching(false);
      });

    return () => controller.abort();
  }, [open, debouncedQuery, retryKey]);

  if (!open) return null;

  const showSkeleton = !error && (fetching || trimmedQuery !== debouncedQuery || loadedQuery !== trimmedQuery);
  const showEmpty = !error && !showSkeleton && results.length === 0;
  const heading = trimmedQuery ? `Kết quả cho “${trimmedQuery}”` : 'Mới thêm gần đây';

  const handleSelect = (id: string) => {
    onClose();
    openCharacter(id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tìm kiếm nhân vật"
      className="search-enter fixed inset-0 z-[80] flex flex-col bg-white"
    >
      <div className="safe-top shrink-0 border-b border-line">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-1.5 px-4 md:h-16 md:px-6">
          <SearchIcon size={21} className="shrink-0 text-muted" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tên nhân vật..."
            aria-label="Tìm kiếm theo tên nhân vật"
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={80}
            className="h-11 min-w-0 flex-1 bg-transparent px-2 text-base font-medium text-ink outline-none placeholder:font-normal placeholder:text-muted/80 focus-visible:outline-none"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Xóa từ khóa"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
            >
              <CloseIcon size={17} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 shrink-0 items-center justify-center rounded-full px-3 text-sm font-semibold text-ink transition-colors hover:bg-mist"
          >
            Hủy
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-2xl px-4 pb-10 pt-5 md:px-6">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">{heading}</p>

          {error && (
            <div className="flex flex-col items-start gap-3 border-t border-line py-8">
              <p className="text-sm leading-relaxed text-muted">{error}</p>
              <button
                type="button"
                onClick={() => setRetryKey((key) => key + 1)}
                className="flex h-11 items-center rounded-full border border-line px-5 text-sm font-semibold transition-colors hover:bg-mist"
              >
                Thử lại
              </button>
            </div>
          )}

          {showSkeleton && (
            <ul aria-hidden="true" className="divide-y divide-line border-t border-line">
              {[0, 1, 2, 3].map((item) => (
                <li key={item} className="flex items-center gap-4 py-3.5">
                  <Skeleton className="aspect-[3/4] w-12 rounded-[2px]" />
                  <div className="flex-1 space-y-2.5">
                    <Skeleton className="h-3.5 w-2/5 rounded-full" />
                    <Skeleton className="h-2.5 w-1/4 rounded-full" />
                  </div>
                  <Skeleton className="h-6 w-10 rounded-full" />
                </li>
              ))}
            </ul>
          )}

          {showEmpty && (
            <div className="border-t border-line py-10">
              <p className="text-[22px] font-extrabold uppercase leading-none tracking-[-0.035em]">
                Không tìm thấy.
              </p>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
                Không có nhân vật nào khớp với “{trimmedQuery}”. Thử từ khóa ngắn hơn, hoặc đề cử nhân vật này cho
                cộng đồng.
              </p>
              <Link
                to="/de-cu"
                onClick={onClose}
                className="mt-5 inline-flex h-11 items-center justify-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-black"
              >
                Đề cử nhân vật mới
              </Link>
            </div>
          )}

          {!error && !showSkeleton && results.length > 0 && (
            <ul className="divide-y divide-line border-t border-line">
              {results.map((character) => (
                <li key={character.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(character.id)}
                    className="group flex min-h-[76px] w-full items-center gap-3.5 py-3 text-left transition-colors duration-200 hover:bg-haze focus-visible:bg-haze md:px-2"
                  >
                    <div className="aspect-[3/4] w-[48px] shrink-0 overflow-hidden rounded-[2px] bg-mist">
                      <CharacterImage
                        src={character.imageUrl}
                        alt=""
                        imgClassName="transition-transform duration-500 ease-swift group-hover:scale-[1.04]"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold leading-tight tracking-[-0.015em]">
                        {character.name}
                      </p>
                      <p className="mt-1.5 truncate text-[10px] font-semibold uppercase tracking-[0.13em] text-muted">
                        {character.category ?? 'Chưa phân loại'}
                        {character.votes > 0 ? (
                          <span className="tabular-nums"> · {character.votes} phiếu</span>
                        ) : (
                          ' · Chưa có điểm'
                        )}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[19px] font-bold leading-none tracking-[-0.04em] tabular-nums">
                        {formatScore(character.ovr)}
                      </p>
                      <p className="mt-1.5 text-[8.5px] font-bold uppercase tracking-[0.16em] text-muted">OVR</p>
                    </div>
                    <ArrowUpRightIcon size={18} className="shrink-0 text-muted transition-colors group-hover:text-ink" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
