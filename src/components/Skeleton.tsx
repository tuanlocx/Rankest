import { cn } from '@/lib/cn';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('skeleton', className)} />;
}

/** Khung xương mảnh cho một thẻ nhân vật (ảnh 3:4 + 2 dòng tên). */
export function CharacterCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('w-full', className)} aria-hidden="true">
      <Skeleton className="aspect-[3/4] w-full rounded-[2px]" />
      <div className="flex items-start justify-between gap-3 pt-3">
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-3.5 w-3/5 rounded-full" />
          <Skeleton className="h-2.5 w-2/5 rounded-full" />
        </div>
        <Skeleton className="h-6 w-10 rounded-full" />
      </div>
    </div>
  );
}
