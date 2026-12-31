import { Link, useLocation } from 'react-router-dom';
import { NAV_ITEMS, isNavItemActive } from '@/components/navigation';
import { cn } from '@/lib/cn';

/** Bottom Tab Bar cố định trên mobile: đúng 4 mục, vùng chạm >= 44px, tôn trọng safe-area. */
export function BottomTabBar() {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom,0px)] md:hidden"
    >
      <div className="mx-auto grid h-[60px] max-w-lg grid-cols-4">
        {NAV_ITEMS.map((item) => {
          const active = isNavItemActive(item, pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex min-h-[44px] select-none flex-col items-center justify-center gap-[5px] px-1 transition-colors duration-200',
                active ? 'text-ink' : 'text-muted active:text-ink',
              )}
            >
              {active && <span aria-hidden="true" className="absolute top-0 h-[2px] w-7 bg-ink" />}
              <Icon size={21} strokeWidth={active ? 2.1 : 1.6} />
              <span
                className={cn(
                  'whitespace-nowrap text-[10.5px] leading-none tracking-[-0.015em]',
                  active ? 'font-bold' : 'font-medium',
                )}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
