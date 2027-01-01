import { Link, useLocation } from 'react-router-dom';
import { NAV_ITEMS, isNavItemActive } from '@/components/navigation';
import { SearchIcon } from '@/components/Icons';
import { cn } from '@/lib/cn';

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      aria-label="Rate Đi Bạn — về trang chủ"
      className={cn(
        'inline-flex h-11 shrink-0 items-center whitespace-nowrap text-[19px] font-black uppercase leading-none tracking-[-0.05em] text-ink md:text-[22px]',
        className,
      )}
    >
      RATE ĐI BẠN
      <span aria-hidden="true" className="ml-[3px] inline-block h-[7px] w-[7px] bg-ink md:h-2 md:w-2" />
    </Link>
  );
}

/**
 * Header cố định:
 * - Mobile: chỉ Logo + nút tìm kiếm (điều hướng chính nằm ở BottomTabBar).
 * - Desktop (>= 768px): Logo trái, đúng 4 mục ở giữa, nút tìm kiếm bên phải.
 */
export function Header({ onOpenSearch }: { onOpenSearch: () => void }) {
  const { pathname } = useLocation();

  return (
    <header className="safe-top fixed inset-x-0 top-0 z-40 bg-white">
      <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between px-5 md:grid md:h-16 md:grid-cols-[1fr_auto_1fr] md:px-6 lg:px-10">
        <div className="justify-self-start">
          <Wordmark />
        </div>

        <nav aria-label="Điều hướng chính" className="hidden items-center justify-center gap-0.5 md:flex lg:gap-1">
          {NAV_ITEMS.map((item) => {
            const active = isNavItemActive(item, pathname);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex h-11 items-center whitespace-nowrap px-3 text-[13.5px] font-medium tracking-[-0.01em] transition-colors duration-200 lg:px-4 lg:text-[14px]',
                  active ? 'text-ink' : 'text-muted hover:text-ink',
                )}
              >
                {item.label}
                {active && (
                  <span aria-hidden="true" className="absolute inset-x-3 bottom-[5px] h-[2px] bg-ink lg:inset-x-4" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="justify-self-end">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Tìm kiếm nhân vật"
            className="flex h-11 w-11 items-center justify-center gap-2 rounded-full text-ink transition-colors duration-200 hover:bg-mist md:w-auto md:bg-mist md:px-4 md:hover:bg-line"
          >
            <SearchIcon size={20} />
            <span className="hidden text-sm font-medium md:inline">Tìm kiếm</span>
          </button>
        </div>
      </div>
      <div aria-hidden="true" className="h-px w-full bg-line" />
    </header>
  );
}
