import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '@/components/Icons';

export default function NotFoundPage() {
  return (
    <section className="mx-auto flex max-w-[1320px] flex-col items-start px-5 py-14 sm:px-6 md:px-8 md:py-24 lg:px-10">
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Lỗi 404</p>
      <p className="mt-4 text-[92px] font-black leading-[0.82] tracking-[-0.07em] tabular-nums sm:text-[132px] md:text-[168px]">
        404
      </p>
      <h1 className="mt-6 text-balance text-[34px] font-black uppercase leading-[0.92] tracking-[-0.045em] sm:text-[44px] md:text-[56px]">
        Trang này không tồn tại.
      </h1>
      <p className="mt-4 max-w-lg text-[15px] leading-[1.65] text-muted">
        Đường dẫn bạn mở có thể đã đổi hoặc bị gõ nhầm. Quay về trang chủ để tiếp tục khám phá những gương mặt toàn
        diện nhất, hoặc vào thẳng trang bình chọn.
      </p>
      <div className="mt-7 flex flex-wrap gap-2.5">
        <Link
          to="/"
          className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-white transition-colors duration-200 hover:bg-black"
        >
          Về trang chủ
          <ArrowRightIcon size={17} />
        </Link>
        <Link
          to="/binh-chon"
          className="inline-flex h-12 items-center justify-center rounded-full border border-ink bg-white px-6 text-sm font-semibold text-ink transition-colors duration-200 hover:bg-mist"
        >
          Bình chọn ngay
        </Link>
      </div>
    </section>
  );
}
