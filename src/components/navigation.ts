import type { ComponentType, SVGProps } from 'react';
import { HomeIcon, PlusIcon, RankIcon, VoteIcon } from '@/components/Icons';

export interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;
  end?: boolean;
}

/** Đúng 4 mục điều hướng dùng chung cho navbar desktop và bottom tab bar mobile. */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Trang chủ', icon: HomeIcon, end: true },
  { to: '/bang-xep-hang', label: 'Bảng xếp hạng', icon: RankIcon },
  { to: '/binh-chon', label: 'Bình chọn', icon: VoteIcon },
  { to: '/de-cu', label: 'Đề cử', icon: PlusIcon },
];

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (item.end) return pathname === item.to;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}
