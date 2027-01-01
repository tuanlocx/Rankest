import { CharacterImage } from '@/components/CharacterImage';
import { cn } from '@/lib/cn';
import { formatScore } from '@/shared/score';

export interface CharacterCardData {
  id: string;
  name: string;
  imageUrl: string;
  category: string | null;
  ovr: number | null;
  votes: number;
}

interface CharacterCardProps {
  character: CharacterCardData;
  onClick?: () => void;
  eager?: boolean;
  className?: string;
  badge?: string;
  showVotes?: boolean;
}

/** Thẻ nhân vật tối giản: ảnh 3:4 + tên + OVR (tabular-nums). */
export function CharacterCard({
  character,
  onClick,
  eager = false,
  className,
  badge,
  showVotes = true,
}: CharacterCardProps) {
  const content = (
    <>
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-[2px] bg-mist">
        <CharacterImage
          src={character.imageUrl}
          alt={character.name}
          eager={eager}
          sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
          imgClassName="transition-transform duration-500 ease-swift group-hover:scale-[1.035] group-active:scale-[1.01]"
        />
        {badge && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-white px-2.5 py-1 text-[9.5px] font-bold uppercase leading-none tracking-[0.12em] text-ink">
            {badge}
          </span>
        )}
      </div>
      <div className="flex items-start justify-between gap-2.5 pt-2.5 md:pt-3">
        <div className="min-w-0">
          <p className="truncate text-[14.5px] font-semibold leading-tight tracking-[-0.015em] md:text-[15.5px]">
            {character.name}
          </p>
          <p className="mt-1 text-[9.5px] font-semibold uppercase leading-[1.35] tracking-[0.13em] text-muted md:text-[10px]">
            <span className="break-words">{character.category ?? 'Chưa phân loại'}</span>
            {showVotes && character.votes > 0 ? (
              <span className="tabular-nums"> · {character.votes} phiếu</span>
            ) : null}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[17px] font-bold leading-none tracking-[-0.035em] tabular-nums md:text-[19px]">
            {formatScore(character.ovr)}
          </p>
          <p className="mt-1 text-[8.5px] font-bold uppercase leading-none tracking-[0.16em] text-muted">OVR</p>
        </div>
      </div>
    </>
  );

  // flex-col để nội dung luôn bám mép trên khi thẻ bị kéo cao bằng hàng (tránh lệch tên giữa các thẻ).
  const baseClass = cn('group flex w-full flex-col text-left', className);

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass} aria-label={`Xem chi tiết ${character.name}`}>
        {content}
      </button>
    );
  }

  return <article className={baseClass}>{content}</article>;
}
