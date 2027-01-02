# PROJECT_CONTEXT — Rate Đi Bạn (`ratediban`)

## 1. TL;DR & Tech Stack
- Web chấm điểm nhân vật 4 chỉ số (Ngoại hình/Tính cách/IQ/EQ, 1–10 bước 0.5) → OVR + 5 BXH; đề cử, báo cáo. UI Việt, mobile-first, đen/trắng, ảnh 3:4.
- React 18.3 · TypeScript 5.9 (package khai báo ^5.7) · React Router 6 · Vite 6 · Tailwind 3.4 · Zod 3.25 · Fontsource Be Vietnam Pro · `@supabase/supabase-js` 2.121.
- Backend: Supabase (Postgres + RLS + RPC SECURITY DEFINER, Anonymous Auth, Storage). Không có server tự host.
- Node ≥20, npm. Không test/lint/format, không state/query lib ngoài.

## 2. Cấu trúc thư mục & Entry Points
```
.
├─ src/
│  ├─ main.tsx, App.tsx          # entry SPA; router/providers
│  ├─ api/client.ts              # RPC + Storage + Zod + ApiError; ensureSession anonymous
│  ├─ lib/supabase.ts            # createClient từ VITE_SUPABASE_URL/ANON_KEY
│  ├─ lib/image.ts               # nén ảnh Canvas → JPEG trắng ≤1440/1080, mục tiêu 850KB
│  ├─ pages/                     # Home, Leaderboard, Vote, Submit, NotFound
│  ├─ components/                # card, CharacterDetailSheet, SearchOverlay, Score*, Icons...
│  ├─ state/, hooks/             # Toast/Refresh/CharacterSheet; hooks tiện ích
│  └─ shared/                    # constants, schemas, score
├─ supabase/migrations/
│  ├─ 20270101000000_init.sql    # bảng + RLS + helper + 6 RPC + quyền
│  └─ 20270101000100_storage.sql # bucket `characters` + policy
├─ public/                       # favicon.svg, robots.txt
├─ .env.example                  # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
├─ index.html, vite.config.ts, tailwind.config.ts, postcss.config.js
└─ tsconfig*.json, package.json, README.md
```
- Vite thuần, không proxy API; alias `@`→`src`. `npm run build` = typecheck + `vite build` ra `dist/`.

## 3. Kiến trúc & Luồng dữ liệu
- `pages` → `src/api/client.ts` (Zod validate input + RPC + Zod parse output) → Supabase PostgREST RPC → Postgres SECURITY DEFINER → JSON DTO.
- Auth: `ensureSession()` kiểm tra `supabase.auth.getSession()`; nếu chưa có → `signInAnonymously()` (gộp promise tránh gọi song song). Session lưu localStorage, tự refresh. Client không có UI đăng nhập.
- Vote: `voteCharacter` → RPC `vote_character` → upsert `(character_id,voter_id)` → `{character, updated}`. `updated=false` lần đầu, `true` khi cập nhật.
- Đề cử: file → `compressImage` → `uploadImage` (Storage bucket `characters`, key `YYYY/<uuid>.jpg|png|webp`, `upsert:false`) → `getPublicUrl` → `createCharacter` RPC → chi tiết nhân vật.
- Đọc: `list_characters` (cursor base64url `{t,i}` của `created_at` microsecond + `id`, sort `created_at DESC, id DESC`, `limit+1` để lấy nextCursor), `get_character`, `get_leaderboard`.
- State FE: local state + AbortController; URL params BXH `metric,category,q,mode=all`; Vote `mode=grid`, `focus=<id>`; contexts Toast (≤3), Refresh (`version` bump sau vote/đề cử), CharacterSheet (`activeId`).
- Lỗi: client map Supabase/Postgres error → `ApiError{code,status,details}`; P0002→NOT_FOUND, P0001→VALIDATION_ERROR (riêng message "con trỏ phân trang"→INVALID_CURSOR), 28000/PGRST301→UNAUTHENTICATED, 42501→FORBIDDEN, 23505→CONFLICT, PGRST202/205→DATABASE_NOT_READY, anonymous_provider_disabled→ANON_AUTH_DISABLED, thiếu env→CONFIG_ERROR.

## 4. Domain Model / Schema & Interfaces
**Postgres** (`supabase/migrations/20270101000000_init.sql`):
- `characters`: `id uuid PK gen_random_uuid(), name, description, image_url, category?, status active|hidden='active', created_by→auth.users, created_at timestamptz`; index `(status, created_at DESC, id DESC)`, `(category)`. Category CHECK đúng 6 giá trị.
- `votes`: `id uuid, character_id FK CASCADE, voter_id→auth.users, appearance/personality/iq/eq numeric(3,1) CHECK 1–10 & bước 0.5, created_at, updated_at, UNIQUE(character_id, voter_id)`; index `(character_id)`.
- `reports`: `id uuid, character_id FK CASCADE, reporter_id→auth.users, reason, created_at`; index `(character_id, created_at DESC)`, `(reporter_id, character_id, created_at DESC)`.
- RLS bật cả 3 bảng, không policy; `REVOKE ALL` bảng khỏi `anon, authenticated`.
- Helper nội bộ `_character_summary_json(characters, uuid)`, `_character_detail_json(characters, uuid)`: SECURITY DEFINER, thu hồi EXECUTE khỏi public/anon/authenticated.
- RPC (SECURITY DEFINER, `SET search_path=public,pg_temp`, revoke khỏi public/anon, grant EXECUTE cho authenticated, đều yêu cầu `auth.uid()`):
  - `list_characters(p_q text, p_category text, p_filter text, p_limit int, p_cursor text)` → `{items, nextCursor, total}`; filter `all|voted|unvoted`; q tìm case-insensitive trong name/description (`strpos(lower(...))`); total áp dụng cả filter; cursor lỗi → P0001.
  - `get_character(p_id text)` → detail; id so khớp `id::text = lower(p_id)` + status active; không thấy → P0002.
  - `get_leaderboard(p_metric text, p_min_votes int, p_category text, p_q text, p_limit int)` → `{metric, minVotes, items}`; chỉ active, votes≥minVotes; sort score DESC NULLS LAST, votes DESC, created_at DESC, id ASC; rank tuần tự 1..N cho item có score, null nếu 0 phiếu.
  - `vote_character(p_character_id text, p_appearance numeric, p_personality numeric, p_iq numeric, p_eq numeric)` → `{character, updated}`; validate null/1–10/bước 0.5.
  - `create_character(p_name text, p_description text, p_image_url text, p_category text)` → detail; trim + validate 2–60 / 1–280 / URL http(s) ≤2048 / category.
  - `report_character(p_character_id text, p_reason text)` → `{ok:true}`; validate 4–300; nếu đã báo cùng người/nhân vật trong 24h thì không insert, vẫn trả ok.
- **Storage** (`20270101000100_storage.sql`): bucket `characters` public, `file_size_limit=3145728`, MIME `image/jpeg|png|webp`; policy select public theo `bucket_id`; policy insert cho `authenticated` với regex tên `^[0-9]{4}/<uuid>\.(jpg|png|webp)$`; không policy update/delete.
- **DTO/Zod** (`src/shared/schemas.ts`): `CharacterSummary{id,name,description,imageUrl,category|null,status,createdAt,votes,appearance|personality|iq|eq|ovr:number|null,hasVoted}`; `CharacterDetail=Summary+{userVote:VoteValues+{createdAt,updatedAt}|null}`; `LeaderboardEntry=Summary+{rank:number|null}`; `Upload{url,key,size,contentType}`; `Report {ok:true}`.
- Input: name 2–60, description 1–280, imageUrl ≤2048 http(s) (không còn `/api/images` hay `/seed`), category? (6 giá trị trong `constants.ts`), report 4–300; vote 1–10 bước 0.5.
- Score: nhóm `round2(AVG)`; `OVR=round2((AVG.a+AVG.p+AVG.iq+AVG.eq)/4)` từ AVG gốc; SQL dùng `round(numeric,2)`. `OFFICIAL_MIN_VOTES=3`; ảnh ≤3MB; input upload ≤15MB.

## 5. Cấu hình & Biến môi trường
- `.env.local` (không commit): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (anon public key, nhúng vào bundle).
- Supabase Dashboard cần bật **Anonymous Sign-Ins**; chạy 2 migration theo thứ tự trong SQL Editor hoặc `supabase db push`.
- Không có secret phía server trong repo.

## 6. Quy ước & Bất biến
- TS strict, `noUnused*`, `noUncheckedIndexedAccess`; không import React/DOM trong `shared`.
- 1 vote/người/nhân vật (upsert), report dedupe 24h, không lộ voter_id/reporter_id ra client (DTO chỉ có `hasVoted`, `userVote` của chính mình); bảng không truy cập trực tiếp được.
- OVR lấy trung bình 4 AVG gốc rồi làm tròn 2; 0 vote → điểm null; BXH xếp hạng tuần tự không đồng hạng.
- Ảnh: client nén JPEG trắng; bucket giới hạn MIME/size; URL ảnh ngoài vẫn được chấp nhận khi đề cử bằng URL.
- UI mobile-first: navbar từ `md`; mobile `BottomTabBar` 4 mục; input 16px; touch ≥44px; bo góc ≤2px; màu `ink/muted/line/mist/haze`; `prefers-reduced-motion`.

## 7. Lệnh thường dùng
```powershell
npm install
Copy-Item .env.example .env.local   # rồi điền URL + anon key
npm run dev        # Vite http://127.0.0.1:5173
npm run typecheck
npm run build      # dist/
npm run preview
```

## 8. Trạng thái hiện tại & Việc cần làm
- Đã xong trong mã nguồn: gỡ toàn bộ backend cũ, captcha, ảnh và 10 nhân vật mẫu; thêm Supabase client + RPC + Storage; viết 2 migration; cập nhật docs; `npm run typecheck` và `npm run build` pass.
- Đã kiểm chứng SQL bằng PGlite (môi trường giả lập auth/RLS): toàn bộ RPC, phân trang cursor, tìm kiếm/lọc, tính điểm/OVR/rank, vote lần đầu/cập nhật, report dedupe, chặn truy cập bảng trực tiếp và quyền anon đều pass.
- **Đã kết nối Supabase thật:** project `ratediban` (ref `rlfuhayquiyqxunswduf`, region `ap-southeast-1`, org `ratediban`), đã chạy cả 2 migration, bật Anonymous Sign-Ins, tạo bucket `characters` + policy. `.env.local` đã điền URL + anon key; `.supabase.local` (đều bị gitignore) lưu project ref/URL và mật khẩu database để dùng khi cần kết nối trực tiếp qua pooler `aws-1-ap-southeast-1.pooler.supabase.com`.
- Đã test end-to-end thật: đăng nhập ẩn danh, upload ảnh lên Storage + đọc public URL, tạo nhân vật, vote lần đầu/cập nhật, lấy chi tiết, BXH, danh sách, report + dedupe, chặn truy cập bảng trực tiếp; test UI Chrome (đề cử + nén/upload ảnh, chấm điểm, BXH). Dữ liệu test đã xóa sạch (0 character/vote/report, bucket trống); còn 1 anonymous user của phiên trình duyệt test.
- Việc còn lại (tùy chọn): bật CAPTCHA/rate limit cho anonymous sign-ins & upload, thêm admin/moderation UI, tự xóa ảnh mồ côi, thêm test/lint tự động.
