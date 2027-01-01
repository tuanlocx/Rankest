import { Wordmark } from '@/components/Header';

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line md:mt-24">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-3 px-5 py-8 md:flex-row md:items-center md:justify-between md:gap-8 md:px-8 md:py-10 lg:px-10">
        <Wordmark />
        <p className="max-w-md text-[12px] leading-relaxed text-muted">
          Điểm số do cộng đồng đóng góp và chỉ mang tính tham khảo. Mỗi người một lượt cho mỗi nhân vật — gửi lại
          để cập nhật.
        </p>
        <p className="text-[12px] tabular-nums text-muted">© 2026 Rate Đi Bạn</p>
      </div>
    </footer>
  );
}
