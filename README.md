# Rate Đi Bạn

Web cộng đồng chấm điểm nhân vật theo 4 chỉ số **Ngoại hình · Tính cách · IQ · EQ** (1–10, bước 0.5), tổng hợp thành **OVR** và 5 bảng xếp hạng. Người dùng có thể đề cử nhân vật, tải ảnh lên, chấm/cập nhật điểm và báo cáo nội dung vi phạm. Giao diện tiếng Việt, mobile-first, tông đen/trắng, ảnh tỷ lệ 3:4.

## 1. Công nghệ

- **Frontend:** React 18 + TypeScript + Vite 6 + Tailwind CSS + React Router + Zod + Fontsource Be Vietnam Pro.
- **Backend (BaaS):** [Supabase](https://supabase.com) — Postgres (bảng + RLS + RPC `SECURITY DEFINER`), Anonymous Auth, Storage.
- **Không cần server riêng:** toàn bộ đọc/ghi đi thẳng từ trình duyệt tới Supabase qua `@supabase/supabase-js`; dữ liệu nhạy cảm (bảng `votes`, `reports`) bị chặn truy cập trực tiếp, chỉ mở qua hàm RPC.

## 2. Chức năng

| Trang | Đường dẫn | Mô tả |
|---|---|---|
| Trang chủ | `/` | Top 3 OVR, dẫn đầu từng chỉ số, nhân vật mới, khám phá theo danh mục/tìm kiếm, tải thêm (con trỏ). |
| Bảng xếp hạng | `/bang-xep-hang` | 5 chỉ số (`ovr`, `appearance`, `personality`, `iq`, `eq`), lọc danh mục/tìm kiếm, chế độ chính thức (≥ 3 phiếu) hoặc tất cả. |
| Chấm điểm | `/cham-diem` | Chế độ lưới hoặc chấm nhanh từng nhân vật. |
| Đề cử | `/de-cu` | Tên (2–60), mô tả (≤ 280), ảnh tải lên (nén Canvas → JPEG nền trắng) hoặc URL ảnh, danh mục tùy chọn, xem trước trực tiếp. |

- **Chi tiết nhân vật** mở dưới dạng bottom sheet / side drawer: radar 4 trục, điểm từng chỉ số, form chấm/cập nhật điểm, báo cáo nội dung.
- **Định danh ẩn danh:** mỗi trình duyệt tự tạo một phiên Supabase Anonymous Auth (lưu trong localStorage). Mỗi phiên chỉ có 1 phiếu/nhân vật (được phép cập nhật); xóa dữ liệu trình duyệt đồng nghĩa mất phiếu cũ.
- **Báo cáo** trùng từ cùng một người trong vòng 24 giờ được gộp lại (vẫn trả về thành công).

## 3. Cấu trúc thư mục

```
.
├─ src/
│  ├─ main.tsx, App.tsx          # entry SPA, router, providers
│  ├─ api/client.ts              # gọi Supabase RPC + Storage, Zod validate, ApiError
│  ├─ lib/supabase.ts            # khởi tạo Supabase client từ biến môi trường
│  ├─ lib/image.ts               # nén ảnh phía client
│  ├─ pages/                     # Home, Leaderboard, Vote, Submit, NotFound
│  ├─ components/                # card, sheet chi tiết, tìm kiếm, điểm, icon...
│  ├─ state/, hooks/             # context toast/refresh/sheet; hooks tiện ích
│  └─ shared/                    # constants, schemas (Zod), score
├─ supabase/migrations/
│  ├─ 20270101000000_init.sql    # bảng, RLS, hàm RPC, quyền thực thi
│  └─ 20270101000100_storage.sql # bucket ảnh `characters` + policy
├─ public/                       # favicon.svg, robots.txt
├─ index.html, vite.config.ts, tailwind.config.ts, postcss.config.js
├─ .env.example                  # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
└─ package.json, tsconfig*.json
```

## 4. Thiết lập Supabase (chỉ cần tài khoản Supabase, gói Free không cần thẻ)

1. Tạo project tại [supabase.com/dashboard](https://supabase.com/dashboard/projects).
2. Mở **SQL Editor**, dán và chạy lần lượt nội dung hai file:
   - `supabase/migrations/20270101000000_init.sql`
   - `supabase/migrations/20270101000100_storage.sql`
   
   (Nếu dùng Supabase CLI đã `supabase link`, có thể chạy `supabase db push`.)
3. Vào **Authentication → Sign In / Providers** (hoặc **Providers**), bật **Anonymous Sign-Ins** rồi lưu.
4. Vào **Project Settings → API** (một số giao diện gọi là **Data API**), sao chép:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public** key → `VITE_SUPABASE_ANON_KEY`
5. Tạo file `.env.local` từ `.env.example` và điền hai giá trị trên:

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

6. Cài dependency và chạy:

```powershell
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # typecheck + build tĩnh vào dist/
npm run preview    # xem thử bản build
```

> Chỉ dùng **anon public key** ở client. Không bao giờ đưa `service_role` key vào mã nguồn trình duyệt. Khóa anon an toàn vì mọi bảng đều bật RLS và bị thu hồi quyền truy cập trực tiếp.

## 5. Triển khai

`npm run build` tạo thư mục tĩnh `dist/`. Có thể deploy lên bất kỳ static hosting nào (Vercel, Netlify, GitHub Pages, Nginx...):

- Cấu hình biến môi trường build `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` trên hosting.
- Thêm rewrite SPA: mọi đường dẫn không khớp file tĩnh đều trả về `index.html` để deep-link `/bang-xep-hang`, `/cham-diem`, `/de-cu` hoạt động khi tải lại trang.
- Trong Supabase **Authentication → URL Configuration**, thêm domain deploy vào **Site URL / Redirect URLs** nếu cần.

## 6. Cơ sở dữ liệu & RPC

### Bảng

- `characters`: `id uuid`, `name`, `description`, `image_url`, `category`, `status` (`active`/`hidden`), `created_by`, `created_at`. Ẩn nhân vật bằng cách đặt `status = 'hidden'` trong Table Editor.
- `votes`: `character_id`, `voter_id` (auth user), 4 điểm `numeric(3,1)`, `created_at`, `updated_at`; ràng buộc `UNIQUE(character_id, voter_id)`.
- `reports`: `character_id`, `reporter_id`, `reason`, `created_at`.

RLS bật trên cả 3 bảng, không có policy cho `anon`/`authenticated`, đồng thời quyền bảng bị thu hồi. Dữ liệu chỉ đọc/ghi qua các hàm `SECURITY DEFINER` được cấp quyền cho role `authenticated`:

| Hàm RPC | Tham số | Trả về |
|---|---|---|
| `list_characters` | `p_q`, `p_category`, `p_filter` (`all`/`voted`/`unvoted`), `p_limit` (1–60), `p_cursor` | `{ items, nextCursor, total }` — mới nhất trước, con trỏ base64url `{t,i}` |
| `get_character` | `p_id` | Chi tiết nhân vật + `userVote` |
| `get_leaderboard` | `p_metric`, `p_min_votes` (0–1000, mặc định 3), `p_category`, `p_q`, `p_limit` (1–100) | `{ metric, minVotes, items }` mỗi item có `rank` |
| `vote_character` | `p_character_id`, `p_appearance`, `p_personality`, `p_iq`, `p_eq` | `{ character, updated }` |
| `create_character` | `p_name`, `p_description`, `p_image_url`, `p_category` | Chi tiết nhân vật vừa tạo |
| `report_character` | `p_character_id`, `p_reason` | `{ ok: true }` |

### Quy tắc tính điểm

- Điểm từng chỉ số = trung bình cộng các phiếu, làm tròn 2 chữ số thập phân.
- `OVR` = làm tròn 2 chữ số của trung bình cộng **4 giá trị trung bình gốc** (không dùng điểm đã làm tròn).
- Chưa có phiếu: các điểm và `rank` là `null`.
- Bảng xếp hạng: chỉ nhân vật `active`, lọc `category`/`q`, yêu cầu `votes ≥ minVotes`; sắp xếp điểm giảm dần (NULL cuối), `votes` giảm dần, `created_at` giảm dần, `id` tăng dần; `rank` đánh số tuần tự 1..N cho nhân vật có điểm.

### Storage

- Bucket công khai `characters`, giới hạn **3 MB**, chỉ nhận `image/jpeg`, `image/png`, `image/webp`.
- Người dùng đã đăng nhập (kể cả ẩn danh) chỉ được upload theo khóa `YYYY/<uuid>.<jpg|png|webp>`; không có policy sửa/xóa từ client.
- Ảnh được nén phía client trước khi tải lên: giữ tỷ lệ gốc, cạnh dài ≤ 1440px, rộng ≤ 1080px, xuất JPEG nền trắng, mục tiêu ~850 KB.

## 7. Mã lỗi phía client

`ApiError { code, status, details }`:

- `VALIDATION_ERROR`, `INVALID_CURSOR`, `NOT_FOUND`, `UNAUTHENTICATED`, `FORBIDDEN`, `CONFLICT`
- `EMPTY_FILE`, `FILE_TOO_LARGE`, `UNSUPPORTED_TYPE`, `STORAGE_ERROR`
- `ANON_AUTH_DISABLED` — chưa bật Anonymous Sign-Ins trong Dashboard
- `DATABASE_NOT_READY` — chưa chạy migration SQL
- `CONFIG_ERROR` — thiếu `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`
- `NETWORK_ERROR`, `INVALID_RESPONSE`, `SUPABASE_ERROR`

## 8. Lưu ý & giới hạn

- Không còn dữ liệu mẫu; cơ sở dữ liệu bắt đầu trống sau migration.
- Chưa có trang quản trị: xử lý báo cáo và ẩn nhân vật thủ công trong Supabase Table Editor (`reports`, `characters.status`).
- Chưa có rate limit chống spam đề cử/báo cáo/upload; có thể bật Supabase Auth rate limits hoặc bổ sung kiểm duyệt khi mở công khai.
- Ảnh tải lên không tự xóa khi nhân vật bị ẩn/xóa; dọn định kỳ trong Storage nếu cần.
- Chưa có bộ test tự động/lint/format; đã kiểm tra bằng `npm run typecheck`, `npm run build` và test SQL cục bộ với PGlite cho toàn bộ RPC.
