import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface CharacterImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
  eager?: boolean;
  sizes?: string;
  fallback?: ReactNode;
}

/**
 * Ảnh nhân vật tỷ lệ 3:4 (object-cover), tự chuyển sang placeholder gọn nếu ảnh lỗi.
 * Wrapper bên ngoài quyết định tỷ lệ (aspect-[3/4]) và bo góc tối đa 2px.
 */
export function CharacterImage({
  src,
  alt,
  className,
  imgClassName,
  eager = false,
  sizes,
  fallback,
}: CharacterImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className={cn('flex h-full w-full items-center justify-center bg-mist', className)}>
        {fallback ?? (
          <span className="px-3 text-center text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
            Chưa có ảnh
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      {...({ fetchpriority: eager ? 'high' : 'auto' } as Record<string, string>)}
      sizes={sizes}
      draggable={false}
      onError={() => setFailed(true)}
      className={cn('h-full w-full object-cover', imgClassName, className)}
    />
  );
}
