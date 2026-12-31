# TOÀN DIỆN — Ai là người toàn diện nhất?

Nền tảng cộng đồng đánh giá & bình chọn nhân vật: mỗi người chấm bốn chỉ số **Ngoại hình, Tính cách, IQ, EQ** (thang 1–10, bước 0,5), hệ thống tổng hợp thành **OVR** và xếp hạng theo 5 góc nhìn. Giao diện tối giản lấy cảm hứng từ Nike (trắng/đen, chữ in hoa đậm, ảnh chân dung 3:4), tối ưu mobile-first (390px) rồi mở rộng 768px và 1280–1440px.

- **Frontend:** TypeScript + React 18 + Vite + Tailwind CSS + React Router
- **Backend:** Cloudflare Pages Functions (Hono + Zod)
- **Dữ liệu:** Cloudflare D1 (SQLite) + Cloudflare R2 (ảnh)

---

## 1. Tính năng chính

| Trang | Đường dẫn | Nội dung |
| --- | --- | --- |
| Trang chủ | `/` | Hero “AI LÀ NGƯỜI TOÀN DIỆN NHẤT?”, Top 3 OVR, 4 người dẫn đầu theo chỉ số, 3 bước tính điểm, nhân vật mới thêm |
| Bảng xếp hạng | `/bang-xep-hang` | 5 tab chỉ số (OVR, Ngoại hình, Tính cách, IQ, EQ), tìm theo tên, lọc danh mục, `Chính thức (≥ 3 phiếu)` ↔ `Tất cả`, podium Top 3 kiểu tạp chí + danh sách từ #4 |
| Bình chọn | `/binh-chon` | **Chấm nhanh** (`/binh-chon`): một nhân vật lớn, 4 thanh trượt, OVR dự kiến cập nhật trực tiếp, thanh Gửi/Bỏ qua cố định trên mobile. **Lưới khám phá** (`?mode=grid`): lọc `Tất cả` / `Chưa đánh giá` / `Đã đánh giá` + danh mục. `?focus=<id>` đưa nhân vật cụ thể lên đầu hàng đợi |
| Đề cử | `/de-cu` | Form thêm nhân vật: tên (2–60 ký tự), mô tả (≤ 280 ký tự, có bộ đếm), ảnh tải lên (nén bằng Canvas trước khi gửi) hoặc URL, danh mục tùy chọn, xem trước trực tiếp, Turnstile tùy chọn |

Ngoài ra:

- **Chi tiết nhân vật** mở dạng *bottom sheet* trên mobile và *side drawer* bên phải trên desktop: radar 4 trục, 4 thanh điểm, form chấm/cập nhật điểm, báo cáo nội dung vi phạm.
- **Tìm kiếm nhanh** trên header (overlay toàn màn hình, tìm theo tên, mở thẳng chi tiết).
- **Điều hướng:** desktop có navbar cố định (logo • 4 mục ở giữa • nút tìm kiếm); mobile chỉ logo + tìm kiếm ở header và 4 tab cố định dưới đáy (hỗ trợ `safe-area-inset-bottom`).
- Toast ngắn đầu trang, skeleton mảnh, nút bấm ≥ 44×44px, ô nhập liệu 16px (tránh iOS tự phóng to), tôn trọng `prefers-reduced-motion`.

---

## 2. Kiến trúc

```
Trình duyệt (React SPA)
   │  /api/*            → Pages Functions (functions/api/[[route]].ts → worker/app.ts)
   │  tài nguyên tĩnh   → dist/ (Vite build, CDN của Cloudflare Pages)
   ▼
Hono + Zod
   ├── D1 (binding DB)     : characters, votes, reports
   └── R2 (binding IMAGES) : ảnh do người dùng tải lên (characters/<năm>/<uuid>.<ext>)
```

- Toàn bộ API nằm trong một catch-all Pages Function `functions/api/[[route]].ts`, giao việc cho Hono app trong `worker/app.ts`. Gọi `/api/health` để kiểm tra D1.
- Logic dùng chung (danh mục, nhãn, schema Zod, công thức điểm) đặt ở `src/shared/` và được cả frontend lẫn worker import.
- Trang được Vite build vào `dist/`; khi deep-link vào `/bang-xep-hang`, Cloudflare Pages tự phục vụ `index.html` (SPA fallback) còn `/api/*` đi vào Functions.
- Ảnh seed nằm sẵn trong `public/seed/` (không phụ thuộc R2). Ảnh người dùng tải lên được trả về dưới dạng `/api/images/<key>` (hoặc URL R2 công khai nếu đặt `PUBLIC_R2_BASE_URL`).

### Cấu trúc thư mục

```
.
├── functions/api/[[route]].ts   # Điểm vào Pages Function cho /api/*
├── worker/
│   ├── app.ts                   # Hono app: routes, upload, phục vụ ảnh R2, xử lý lỗi
│   ├── identity.ts              # Cookie ẩn danh td_uid + băm SHA-256 + salt
│   ├── mappers.ts               # Chuyển row D1 → DTO (làm tròn điểm, userVote…)
│   └── types.ts                 # Kiểu Env/Bindings của worker
├── migrations/0001_init.sql     # Tạo bảng characters, votes, reports + index
├── seed.sql                     # 10 nhân vật mẫu + 39 lượt vote (chạy lại không nhân bản)
├── public/
│   ├── _headers                 # CSP, security headers, cache ảnh/font
│   └── seed/*.jpg               # 10 ảnh chân dung mẫu
├── src/
│   ├── api/client.ts            # Fetch + parse Zod + ApiError
│   ├── shared/                  # constants.ts, schemas.ts, score.ts (dùng chung với worker)
│   ├── components/              # Header, BottomTabBar, CharacterDetailSheet, ScoreRadar/Bars…
│   ├── pages/                   # HomePage, LeaderboardPage, VotePage, SubmitPage, NotFoundPage
│   ├── state/                   # ToastContext, RefreshContext, CharacterSheetContext
│   ├── hooks/, lib/             # useDebouncedValue, useEscapeKey, useLockBodyScroll, nén ảnh…
│   ├── App.tsx, main.tsx, index.css
├── wrangler.toml                # Binding D1/R2 + cấu hình Pages
├── vite.config.ts               # Proxy /api → 127.0.0.1:8788 khi dev
├── .dev.vars.example            # Mẫu biến server cho local (.dev.vars)
├── .env.example                 # Mẫu biến client (VITE_TURNSTILE_SITE_KEY)
└── package.json
```

---

## 3. Chạy local

Yêu cầu: **Node.js ≥ 20** và npm. Các lệnh dưới đây dùng `npx wrangler` (đã có trong `devDependencies`).

```bash
npm install

# 1) (Tùy chọn) tạo file biến môi trường cho local
cp .dev.vars.example .dev.vars      # PowerShell: Copy-Item .dev.vars.example .dev.vars
cp .env.example .env.local          # chỉ cần nếu bật Turnstile

# 2) Tạo schema + dữ liệu mẫu trong D1 local (.wrangler/state)
npm run db:migrate:local
npm run db:seed:local

# 3) Chạy toàn bộ (build + API + frontend) tại http://127.0.0.1:8788
npm run preview
```

Các cách chạy khác:

| Lệnh | Việc làm |
| --- | --- |
| `npm run preview` | Build rồi chạy `wrangler pages dev dist` tại `http://127.0.0.1:8788` — **giống production nhất** (có `_headers`, Functions, D1, R2 local) |
| `npm run dev` | Build, rồi chạy song song Vite (`http://127.0.0.1:5173`, hot reload, proxy `/api` sang 8788) và `wrangler pages dev` (8788). Lưu ý: Vite không áp dụng `public/_headers` |
| `npm run dev:web` / `npm run dev:api` | Chạy riêng từng phần (API cần `dist` đã build) |
| `npm run db:reset:local` | Xóa sạch dữ liệu local (chạy lại `0001_init.sql` rồi `seed.sql`) |
| `npm run typecheck` | Kiểm tra kiểu cho app, worker và file cấu hình |
| `npm run build` | `typecheck` + `vite build` ra `dist/` |

Biến môi trường:

| Biến | Nơi đặt | Bắt buộc | Mô tả |
| --- | --- | --- | --- |
| `VOTER_SALT` | Secret (`.dev.vars` khi local) | Nên đặt | Chuỗi ngẫu nhiên dài (≥ 32 ký tự) để băm ID người dùng ẩn danh. Local không đặt sẽ dùng salt mặc định trong mã nguồn |
| `VITE_TURNSTILE_SITE_KEY` | Biến build của Vite (`.env.local` / `.env.production` / biến môi trường khi build) | Không | Bật widget Turnstile trên form Đề cử và bắt buộc người dùng vượt qua bước xác minh trước khi gửi |
| `TURNSTILE_SECRET_KEY` | Secret phía server | Không | Khi được đặt, server **bắt buộc** mọi yêu cầu `POST /api/characters` phải kèm token Turnstile hợp lệ. Nếu bỏ trống, server bỏ qua bước xác minh (kể cả khi client có gửi token) |
| `PUBLIC_R2_BASE_URL` | Biến/secret phía server | Không | Domain công khai của bucket R2 (vd `https://img.example.com`). Bỏ trống → ảnh phục vụ qua `/api/images/<key>` |

> **Turnstile local:** đặt `TURNSTILE_SECRET_KEY` trong `.dev.vars` và `VITE_TURNSTILE_SITE_KEY` trong `.env.local` rồi build lại. Có thể dùng khóa test chính thức của Cloudflare (`1x00000000000000000000AA` cho site key, `1x0000000000000000000000000000000AA` cho secret) — widget luôn đạt.

---

## 4. Triển khai lên Cloudflare

```bash
# Đăng nhập
npx wrangler login

# 1) Tạo D1 và đưa database_id thật vào wrangler.toml
npx wrangler d1 create toan-dien-db

# 2) Tạo bucket R2
npx wrangler r2 bucket create toan-dien-images

# 3) Tạo Pages project (một lần)
npx wrangler pages project create toan-dien --production-branch main

# 4) Áp migration (+ seed nếu muốn có dữ liệu mẫu) lên D1 remote
npx wrangler d1 migrations apply toan-dien-db --remote   # hoặc: npm run db:migrate:remote
npx wrangler d1 execute toan-dien-db --remote --file=seed.sql   # tùy chọn — hoặc: npm run db:seed:remote

# 5) Đặt secret cho môi trường production
npx wrangler pages secret put VOTER_SALT
npx wrangler pages secret put TURNSTILE_SECRET_KEY     # tùy chọn
# PUBLIC_R2_BASE_URL: có thể đặt bằng `pages secret put` hoặc thêm biến thường trong [vars] của wrangler.toml

# 6) Build (có typecheck) và deploy
npm run deploy
```

Ghi chú quan trọng:

- **Bắt buộc** thay `database_id = "00000000-0000-0000-0000-000000000000"` trong `wrangler.toml` bằng ID thật sau bước 1.
- `npm run deploy` = `npm run build && wrangler pages deploy dist --project-name toan-dien --branch main`; nhánh `main` là production nếu project có production branch là `main`.
- Nếu bật Turnstile, đặt `VITE_TURNSTILE_SITE_KEY` trong môi trường build **trước khi** chạy `npm run deploy` (giá trị được nhúng vào bundle lúc build).
- Nếu dùng `PUBLIC_R2_BASE_URL`, bucket cần được bật truy cập công khai (custom domain / R2.dev). Nếu không, ảnh đi qua `/api/images/<key>` và được cache vĩnh viễn (`Cache-Control: immutable`, hỗ trợ `ETag`/`304`).
- Không bao giờ commit `.dev.vars`, `.env.local` hay secret thật.

### Kiểm tra nhanh sau deploy

```bash
curl https://<project>.pages.dev/api/health
# → {"ok":true,"service":"toan-dien-api"}
```

---

## 5. API

Base: `/api`. Mọi phản hồi JSON; lỗi có dạng `{ "error": { "code", "message", "details?" } }` trong đó `details[] = { path, message }` (dùng cho lỗi Zod). API trả `Cache-Control: no-store`.

| Phương thức & đường dẫn | Mô tả |
| --- | --- |
| `GET /api/characters` | Danh sách nhân vật đang hoạt động. Query: `q` (≤ 80 ký tự), `category`, `filter=all\|voted\|unvoted` (theo cookie hiện tại), `limit` (1–60, mặc định 12), `cursor` (con trỏ base64url). Trả `{ items, nextCursor, total }`, sắp xếp mới nhất trước |
| `GET /api/characters/:id` | Chi tiết một nhân vật + `userVote` của người gọi. Trả `{ character }` |
| `POST /api/characters` | Đề cử nhân vật mới. Body JSON: `{ name, description, imageUrl, category?, turnstileToken? }`. Trả **201** `{ character }`. Ảnh nội bộ `/api/images/...` phải tồn tại thật trong R2 |
| `POST /api/characters/:id/vote` | Gửi/cập nhật đánh giá. Body: `{ appearance, personality, iq, eq }` (1–10, bội số của 0.5). Trả `{ character, updated }` — `updated: false` khi là phiếu đầu tiên, `true` khi ghi đè phiếu cũ |
| `GET /api/leaderboard` | Bảng xếp hạng. Query: `metric=ovr\|appearance\|personality\|iq\|eq` (mặc định `ovr`), `minVotes` (0–1000, mặc định 3), `category`, `q`, `limit` (1–100, mặc định 50). Trả `{ metric, minVotes, items }` |
| `POST /api/uploads` | Tải ảnh lên (`multipart/form-data`, trường `file`). Chỉ nhận JPEG/PNG/WebP ≤ 3MB, kiểm tra magic bytes khớp định dạng khai báo. Trả **201** `{ url, key, size, contentType }` |
| `GET /api/images/*` | Phục vụ ảnh đã tải lên từ R2 (chỉ key dạng `characters/<năm>/<uuid>.<ext>`), có `ETag`, `304`, cache `immutable` |
| `POST /api/characters/:id/report` | Báo cáo nội dung. Body: `{ reason }` (4–300 ký tự). Trả **201** `{ ok: true }`; báo cáo trùng từ cùng người trong 24 giờ được gộp (vẫn trả `ok: true`) |
| `GET /api/health` | Kiểm tra D1: `{ ok: true, service: "toan-dien-api" }` |

Mã lỗi thường gặp: `VALIDATION_ERROR` (400), `INVALID_JSON` (400), `INVALID_CURSOR` (400), `FILE_REQUIRED` / `EMPTY_FILE` / `INVALID_FORM_DATA` (400), `NOT_FOUND` (404), `FILE_TOO_LARGE` (413), `UNSUPPORTED_TYPE` / `INVALID_IMAGE` / `TYPE_MISMATCH` (415), `IMAGE_NOT_FOUND` (400), `TURNSTILE_FAILED` (400) / `TURNSTILE_UNAVAILABLE` (502), `STORAGE_UNAVAILABLE` (503), `STORAGE_ERROR` (500), `INTERNAL_ERROR` (500).

### Ảnh tải lên

- `<input type="file" accept="image/*">` (thư viện) và `accept="image/*" capture="environment"` (chụp ảnh) trên mobile.
- Trước khi gửi, ảnh được **nén phía client bằng Canvas** (`src/lib/image.ts`): tôn trọng hướng ảnh (EXIF), giữ tỷ lệ gốc với cạnh dài tối đa 1440px (rộng tối đa 1080px), xuất JPEG nền trắng (chất lượng khởi điểm 0.86, tự hạ dần và thu nhỏ thêm nếu vẫn > 850KB), đảm bảo ≤ 3MB. Ảnh gốc tối đa 15MB.
- Server kiểm tra lại kích thước, MIME khai báo và magic bytes (JPEG `FF D8 FF`, PNG, WebP `RIFF…WEBP`); key R2 dạng `characters/<năm>/<uuid>.<ext>`.

---

## 6. Quy tắc tính điểm

- **Điểm nhóm** (Ngoại hình, Tính cách, IQ, EQ) = trung bình cộng các phiếu hợp lệ, **làm tròn 2 chữ số thập phân**.
- **OVR** = trung bình cộng của **4 điểm nhóm gốc (chưa làm tròn)**, sau đó **làm tròn 2 chữ số thập phân**. Cách này tránh sai số cộng dồn so với việc lấy trung bình các số đã làm tròn.
- **Xếp hạng** theo chỉ số đang chọn (điểm đã làm tròn 2 chữ số). **Điểm bằng nhau → nhân vật có nhiều phiếu hơn xếp trên**; tiếp theo là nhân vật thêm mới hơn, rồi theo `id` để thứ tự luôn ổn định.
- Nhân vật **0 phiếu** có điểm `null`, không xuất hiện ở chế độ `Chính thức` (và nếu xem `Tất cả` thì `rank: null`, hiển thị “—”, “chưa xếp hạng”).
- Thứ hạng được đánh số tuần tự **trong tập kết quả đã lọc** (theo chỉ số, danh mục, từ khóa, phạm vi phiếu).

### Chống spam & ẩn danh

- Mỗi trình duyệt được cấp cookie `td_uid` (**HttpOnly**, `SameSite=Lax`, `Secure` khi HTTPS, sống 1 năm) — không lưu thông tin cá nhân.
- Server băm `voterHash = SHA-256("voter:" + VOTER_SALT + ":" + uid)`; báo cáo dùng tiền tố `"report:"`. D1 chỉ lưu bản băm.
- **Mỗi người một phiếu hiệu lực cho mỗi nhân vật:** khóa duy nhất `(character_id, voter_hash)`; gửi lại sẽ `UPDATE` phiếu cũ (`updated: true`), số phiếu không tăng.
- Báo cáo được chống trùng theo `(character_id, reporter_hash)` trong vòng 24 giờ.
- **Cloudflare Turnstile** (tùy chọn) bảo vệ form Đề cử; khi bật, cả client và server đều bắt buộc token hợp lệ.
- Ràng buộc dữ liệu: `characters.category` thuộc 6 giá trị (`Điện ảnh`, `Âm nhạc`, `Thể thao`, `Người nổi tiếng`, `Học đường`, `Đời thường`), tên 2–60 ký tự, mô tả 1–280 ký tự, loại bỏ ký tự điều khiển; mọi tham số truy vấn và body đều được Zod kiểm tra ở cả hai phía.

### Cơ sở dữ liệu

`migrations/0001_init.sql` tạo 3 bảng và các index:

- `characters` (`id`, `name`, `description`, `image_url`, `category`, `status` ∈ `active|hidden`, `created_at`) — index `idx_characters_status_created (status, created_at DESC, id DESC)` và `idx_characters_category (category)`.
- `votes` (`id`, `character_id`, `voter_hash`, `appearance`, `personality`, `iq`, `eq`, `created_at`, `updated_at`) — `UNIQUE(character_id, voter_hash)` (mỗi người một phiếu/nhân vật), index `idx_votes_character_id (character_id)`, `CHECK` điểm trong khoảng 1–10; bước 0.5 được Zod kiểm tra ở API.
- `reports` (`id`, `character_id`, `reporter_hash`, `reason`, `created_at`) — index `idx_reports_character_id (character_id, created_at DESC)` và `idx_reports_created_at (created_at DESC)`.

`seed.sql` dùng `INSERT OR IGNORE` nên chạy lại nhiều lần không nhân bản dữ liệu. Kết quả seed (chế độ Chính thức, ≥ 3 phiếu): Minh Anh 8.67 (6) › Khánh Linh 8.60 (5) › Thảo Vy 8.43 (5) › Đức Huy 8.38 (4) › Ngọc Hân 8.25 (5) › Quốc Bảo 8.25 (4) › Hoàng Nam 8.05 (5) › Tuấn Kiệt 7.92 (3). Mai Chi (8.50, 2 phiếu) chỉ xuất hiện ở chế độ “Tất cả”; Gia Bình chưa có phiếu nào. Người dẫn đầu từng chỉ số: Ngoại hình — Hoàng Nam 9.20; Tính cách — Khánh Linh 8.90; IQ — Đức Huy 8.88; EQ — Minh Anh 9.00.

---

## 7. Dữ liệu mẫu & bản quyền ảnh

- 10 ảnh chân dung trong `public/seed/` là ảnh minh họa tải từ **Unsplash** và sử dụng theo [Unsplash License](https://unsplash.com/license) cho mục đích demo. Tên nhân vật, mô tả và điểm số trong `seed.sql` là hư cấu, không gắn với người trong ảnh.
- Khi triển khai thật, hãy thay ảnh seed bằng ảnh do bạn sở hữu hoặc có giấy phép phù hợp (và ghi nguồn/credit nếu cần).
- Font **Be Vietnam Pro** được nhúng qua gói `@fontsource/be-vietnam-pro` (SIL Open Font License).

---

## 8. Kiểm thử đã thực hiện

- `npm run typecheck` và `npm run build` sạch lỗi.
- Kiểm thử API đầu-cuối trên `wrangler pages dev` + D1/R2 local: xếp hạng & tie-break, lọc/tìm kiếm, phân trang con trỏ, vote lần đầu/cập nhật (không nhân bản phiếu), upload ảnh thật + từ chối ảnh giả/> 3MB/sai định dạng, tạo nhân vật, báo cáo & chống trùng, lỗi Zod/404.
- Kiểm thử giao diện bằng trình duyệt tự động ở 390×844, 768×1024 và 1440×900: không tràn ngang, không lỗi console, mọi nút/tab/thanh trượt ≥ 44px, luồng chấm điểm, cập nhật phiếu trong sheet, báo cáo, đề cử (validate → nén & tải ảnh → xem trước → thành công → CTA sang trang bình chọn).
- Kiểm thử thêm ở 320/360/1024/1280px (không tràn ngang), deep-link SPA (`/bang-xep-hang` trả `index.html` kèm CSP), cache ảnh seed, và luồng **Turnstile** với khóa test chính thức của Cloudflare (`1x00000000000000000000AA` / `1x0000000000000000000000000000000AA`): widget render trong CSP hiện tại, token được gửi kèm và xác minh thành công ở server.

---

## 9. Giới hạn đã biết

- Danh tính ẩn danh dựa trên cookie trình duyệt: người dùng xóa cookie hoặc dùng tab ẩn danh có thể bình chọn lại. Đây là đánh đổi có chủ đích để giữ ẩn danh, không cần đăng nhập.
- Chưa có trang quản trị/moderation: báo cáo được lưu trong bảng `reports` để xử lý thủ công qua D1; nhân vật vi phạm có thể được ẩn bằng cách đặt `status` khác `'active'`.
- `POST /api/uploads` chưa yêu cầu xác thực hay giới hạn tần suất (chỉ giới hạn loại/kích thước tệp); nên bật Turnstile/WAF hoặc rate limit ở Cloudflare nếu mở công khai.
- Lưới khám phá tải theo trang (24 nhân vật/lần, nút “Tải thêm”); chế độ Chấm nhanh tải tối đa 300 nhân vật chưa chấm.
- Không có tính năng tự động xóa ảnh R2 khi nhân vật bị gỡ; cần dọn thủ công nếu cần.
- Ảnh seed lưu cục bộ trong bundle tĩnh; ảnh do người dùng tải lên phụ thuộc R2 (local dev dùng thư mục `.wrangler/state/v3/r2`).
- Chưa có test tự động trong repo (bộ kiểm thử đã chạy thủ công trong quá trình phát triển).
#   R a n k e s t  
 #   R a n k e s t  
 
