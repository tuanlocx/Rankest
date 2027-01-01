-- seed.sql — 10 nhân vật mẫu + 39 lượt vote đa dạng
-- Chạy sau migration:
--   Local : wrangler d1 execute ratediban-db --local --file=seed.sql
--   Remote: wrangler d1 execute ratediban-db --remote --file=seed.sql
--
-- Ghi chú:
-- * Dùng INSERT OR IGNORE để có thể chạy lại mà không nhân đôi dữ liệu.
-- * Thời gian tính tương đối so với thời điểm chạy để danh sách "mới thêm" luôn hợp lý.
-- * Hình ảnh nằm trong public/seed/ (Unsplash License), không phụ thuộc R2 khi chạy thử.
-- * 8 nhân vật đủ điều kiện "Chính thức" (>= 3 vote); Mai Chi có 2 vote và Gia Bình chưa có
--   vote nào — dùng để minh hoạ bộ lọc Chính thức / Tất cả và trạng thái "Chưa có điểm".

/* ------------------------------- Nhân vật -------------------------------- */

INSERT OR IGNORE INTO characters (id, name, description, image_url, category, status, created_at) VALUES
  ('minh-anh', 'Minh Anh',
   'Kiến trúc sư trẻ làm việc tại Đà Nẵng. Nổi bật với nụ cười cởi mở, gu thời trang tối giản và khả năng giữ bình tĩnh trong những cuộc họp căng thẳng.',
   '/seed/minh-anh.jpg', 'Đời thường', 'active', CAST(strftime('%s', 'now') AS INTEGER) - 12 * 86400),
  ('khanh-linh', 'Khánh Linh',
   'Ca sĩ – nhạc sĩ theo đuổi dòng indie. Giọng hát mộc, ca từ giàu hình ảnh và những buổi diễn acoustic ở quán cà phê nhỏ là chất riêng của cô.',
   '/seed/khanh-linh.jpg', 'Âm nhạc', 'active', CAST(strftime('%s', 'now') AS INTEGER) - 11 * 86400),
  ('hoang-nam', 'Hoàng Nam',
   'Vận động viên bơi lội từng đoạt HCV giải trẻ quốc gia. Ít nói, sống kỷ luật, dậy lúc 5 giờ sáng và luôn là người ở lại dọn dẹp sau buổi tập.',
   '/seed/hoang-nam.jpg', 'Thể thao', 'active', CAST(strftime('%s', 'now') AS INTEGER) - 9 * 86400),
  ('duc-huy', 'Đức Huy',
   'Diễn viên gạo cội của sân khấu kịch. Chuyên đóng vai phản diện nhưng ngoài đời lại hiền lành, thích đọc sách lịch sử và nấu ăn cho cả đoàn.',
   '/seed/duc-huy.jpg', 'Điện ảnh', 'active', CAST(strftime('%s', 'now') AS INTEGER) - 8 * 86400),
  ('thao-vy', 'Thảo Vy',
   'Lớp trưởng lớp 12 chuyên Toán, đồng thời là thành viên ban tổ chức câu lạc bộ tình nguyện. Làm việc có kế hoạch và luôn nhớ sinh nhật bạn bè.',
   '/seed/thao-vy.jpg', 'Học đường', 'active', CAST(strftime('%s', 'now') AS INTEGER) - 7 * 86400),
  ('ngoc-han', 'Ngọc Hân',
   'Biên kịch trẻ với hai phim ngắn đoạt giải tại liên hoan sinh viên. Yêu thích điện ảnh châu Á, viết chậm nhưng chỉnh sửa rất kỹ.',
   '/seed/ngoc-han.jpg', 'Điện ảnh', 'active', CAST(strftime('%s', 'now') AS INTEGER) - 6 * 86400),
  ('quoc-bao', 'Quốc Bảo',
   'Streamer chuyên game giải đố, nổi tiếng nhờ lối dẫn chuyện điềm tĩnh và những buổi trò chuyện đêm khuya với người hâm mộ.',
   '/seed/quoc-bao.jpg', 'Người nổi tiếng', 'active', CAST(strftime('%s', 'now') AS INTEGER) - 5 * 86400),
  ('tuan-kiet', 'Tuấn Kiệt',
   'Huấn luyện viên thể hình tại một phòng tập cộng đồng. Kiên nhẫn với người mới, nghiêm khắc với chính mình và rất ghét việc bỏ dở giữa chừng.',
   '/seed/tuan-kiet.jpg', 'Thể thao', 'active', CAST(strftime('%s', 'now') AS INTEGER) - 3 * 86400),
  ('mai-chi', 'Mai Chi',
   'Nhà sản xuất âm nhạc độc lập, phối nhạc cho các dự án phim ngắn. Làm việc chủ yếu vào ban đêm, mê synth cũ và đồ uống không đường.',
   '/seed/mai-chi.jpg', 'Âm nhạc', 'active', CAST(strftime('%s', 'now') AS INTEGER) - 1 * 86400),
  ('gia-binh', 'Gia Bình',
   'Đầu bếp quán ăn gia đình ở Hội An. Món ăn không cầu kỳ, chủ yếu dựa vào nguyên liệu theo mùa và sự tử tế với thực khách.',
   '/seed/gia-binh.jpg', 'Đời thường', 'active', CAST(strftime('%s', 'now') AS INTEGER) - 2 * 3600);

/* -------------------------------- Lượt vote --------------------------------
   voter_hash mẫu (64 ký tự hex) — chỉ dùng cho dữ liệu seed.
   a1b2c3d4... = V1 | b2c3d4e5... = V2 | c3d4e5f6... = V3 | d4e5f6a7... = V4 | e5f6a7b8... = V5
   f6a7b8c9... = V6 | a7b8c9d0... = V7 | b8c9d0e1... = V8 | c9d0e1f2... = V9 | d0e1f2a3... = V10
--------------------------------------------------------------------------- */

INSERT OR IGNORE INTO votes (id, character_id, voter_hash, appearance, personality, iq, eq, created_at, updated_at) VALUES
  -- Minh Anh (6 vote) — OVR 8.67 | Ngoại hình 8.92 · Tính cách 8.58 · IQ 8.17 · EQ 9.00
  ('v-minh-anh-1', 'minh-anh', 'a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4', 9.0, 8.5, 8.0, 9.0, CAST(strftime('%s', 'now') AS INTEGER) - 11 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 11 * 86400),
  ('v-minh-anh-2', 'minh-anh', 'b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5', 9.5, 9.0, 8.5, 9.5, CAST(strftime('%s', 'now') AS INTEGER) - 10 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 10 * 86400),
  ('v-minh-anh-3', 'minh-anh', 'c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6', 8.5, 8.0, 8.0, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 9 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 9 * 86400),
  ('v-minh-anh-4', 'minh-anh', 'd4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7', 9.0, 8.5, 8.0, 9.0, CAST(strftime('%s', 'now') AS INTEGER) - 8 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 8 * 86400),
  ('v-minh-anh-5', 'minh-anh', 'e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8', 8.5, 8.5, 8.5, 9.0, CAST(strftime('%s', 'now') AS INTEGER) - 7 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 7 * 86400),
  ('v-minh-anh-6', 'minh-anh', 'f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9', 9.0, 9.0, 8.0, 9.0, CAST(strftime('%s', 'now') AS INTEGER) - 6 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 5 * 86400),

  -- Khánh Linh (5 vote) — OVR 8.60 | 8.50 · 8.90 · 8.40 · 8.60
  ('v-khanh-linh-1', 'khanh-linh', 'a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4', 8.5, 9.0, 8.5, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 10 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 10 * 86400),
  ('v-khanh-linh-2', 'khanh-linh', 'c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6', 8.0, 8.5, 8.0, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 9 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 9 * 86400),
  ('v-khanh-linh-3', 'khanh-linh', 'd4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7', 9.0, 9.5, 9.0, 9.0, CAST(strftime('%s', 'now') AS INTEGER) - 8 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 8 * 86400),
  ('v-khanh-linh-4', 'khanh-linh', 'f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9', 8.5, 8.5, 8.0, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 7 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 7 * 86400),
  ('v-khanh-linh-5', 'khanh-linh', 'a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0', 8.5, 9.0, 8.5, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 5 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 5 * 86400),

  -- Hoàng Nam (5 vote) — OVR 8.05 | 9.20 · 7.80 · 7.60 · 7.60  (dẫn đầu Ngoại hình)
  ('v-hoang-nam-1', 'hoang-nam', 'a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4', 9.5, 8.0, 7.5, 7.5, CAST(strftime('%s', 'now') AS INTEGER) - 8 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 8 * 86400),
  ('v-hoang-nam-2', 'hoang-nam', 'b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5', 9.0, 7.5, 7.5, 8.0, CAST(strftime('%s', 'now') AS INTEGER) - 7 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 7 * 86400),
  ('v-hoang-nam-3', 'hoang-nam', 'c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6', 9.0, 7.5, 7.0, 7.0, CAST(strftime('%s', 'now') AS INTEGER) - 6 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 6 * 86400),
  ('v-hoang-nam-4', 'hoang-nam', 'd4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7', 9.5, 8.0, 8.0, 7.5, CAST(strftime('%s', 'now') AS INTEGER) - 5 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 5 * 86400),
  ('v-hoang-nam-5', 'hoang-nam', 'e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8', 9.0, 8.0, 8.0, 8.0, CAST(strftime('%s', 'now') AS INTEGER) - 4 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 4 * 86400),

  -- Đức Huy (4 vote) — OVR 8.38 | 8.25 · 8.25 · 8.88 · 8.13  (dẫn đầu IQ)
  ('v-duc-huy-1', 'duc-huy', 'b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5', 8.5, 8.5, 9.5, 8.0, CAST(strftime('%s', 'now') AS INTEGER) - 7 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 7 * 86400),
  ('v-duc-huy-2', 'duc-huy', 'd4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7', 8.0, 8.0, 9.0, 8.0, CAST(strftime('%s', 'now') AS INTEGER) - 6 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 6 * 86400),
  ('v-duc-huy-3', 'duc-huy', 'f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9', 8.0, 8.0, 8.5, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 5 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 5 * 86400),
  ('v-duc-huy-4', 'duc-huy', 'b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1', 8.5, 8.5, 8.5, 8.0, CAST(strftime('%s', 'now') AS INTEGER) - 4 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 3 * 86400),

  -- Thảo Vy (5 vote) — OVR 8.43 | 8.00 · 8.50 · 8.50 · 8.70
  ('v-thao-vy-1', 'thao-vy', 'a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4', 8.0, 8.5, 8.5, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 6 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 6 * 86400),
  ('v-thao-vy-2', 'thao-vy', 'c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6', 8.0, 8.5, 9.0, 9.0, CAST(strftime('%s', 'now') AS INTEGER) - 5 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 5 * 86400),
  ('v-thao-vy-3', 'thao-vy', 'e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8', 7.5, 8.0, 8.5, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 4 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 4 * 86400),
  ('v-thao-vy-4', 'thao-vy', 'a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0', 8.5, 9.0, 8.5, 9.0, CAST(strftime('%s', 'now') AS INTEGER) - 3 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 3 * 86400),
  ('v-thao-vy-5', 'thao-vy', 'c9d0e1f2c9d0e1f2c9d0e1f2c9d0e1f2c9d0e1f2c9d0e1f2c9d0e1f2c9d0e1f2', 8.0, 8.5, 8.0, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 2 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 2 * 86400),

  -- Ngọc Hân (5 vote) — OVR 8.25 | 8.70 · 8.10 · 8.00 · 8.20
  -- Bằng OVR với Quốc Bảo (4 vote) nhưng xếp trên nhờ nhiều lượt vote hơn.
  ('v-ngoc-han-1', 'ngoc-han', 'b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5', 9.0, 8.0, 8.0, 8.0, CAST(strftime('%s', 'now') AS INTEGER) - 5 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 5 * 86400),
  ('v-ngoc-han-2', 'ngoc-han', 'c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6', 8.5, 8.0, 8.0, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 4 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 4 * 86400),
  ('v-ngoc-han-3', 'ngoc-han', 'e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8e5f6a7b8', 8.5, 8.5, 8.0, 8.0, CAST(strftime('%s', 'now') AS INTEGER) - 3 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 3 * 86400),
  ('v-ngoc-han-4', 'ngoc-han', 'b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1', 9.0, 8.0, 8.0, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 2 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 2 * 86400),
  ('v-ngoc-han-5', 'ngoc-han', 'd0e1f2a3d0e1f2a3d0e1f2a3d0e1f2a3d0e1f2a3d0e1f2a3d0e1f2a3d0e1f2a3', 8.5, 8.0, 8.0, 8.0, CAST(strftime('%s', 'now') AS INTEGER) - 1 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 1 * 86400),

  -- Quốc Bảo (4 vote) — OVR 8.25 | 7.88 · 8.38 · 8.25 · 8.50
  ('v-quoc-bao-1', 'quoc-bao', 'a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4', 8.0, 8.5, 8.0, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 4 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 4 * 86400),
  ('v-quoc-bao-2', 'quoc-bao', 'd4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7d4e5f6a7', 8.0, 8.0, 8.5, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 3 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 3 * 86400),
  ('v-quoc-bao-3', 'quoc-bao', 'a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0a7b8c9d0', 7.5, 8.5, 8.0, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 2 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 2 * 86400),
  ('v-quoc-bao-4', 'quoc-bao', 'c9d0e1f2c9d0e1f2c9d0e1f2c9d0e1f2c9d0e1f2c9d0e1f2c9d0e1f2c9d0e1f2', 8.0, 8.5, 8.5, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 1 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 1 * 86400),

  -- Tuấn Kiệt (3 vote — vừa đủ ngưỡng "Chính thức") — OVR 7.92 | 7.67 · 8.00 · 7.83 · 8.17
  ('v-tuan-kiet-1', 'tuan-kiet', 'b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5b2c3d4e5', 7.5, 8.0, 8.0, 8.0, CAST(strftime('%s', 'now') AS INTEGER) - 2 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 2 * 86400),
  ('v-tuan-kiet-2', 'tuan-kiet', 'f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9f6a7b8c9', 7.5, 8.0, 7.5, 8.0, CAST(strftime('%s', 'now') AS INTEGER) - 1 * 86400, CAST(strftime('%s', 'now') AS INTEGER) - 1 * 86400),
  ('v-tuan-kiet-3', 'tuan-kiet', 'd0e1f2a3d0e1f2a3d0e1f2a3d0e1f2a3d0e1f2a3d0e1f2a3d0e1f2a3d0e1f2a3', 8.0, 8.0, 8.0, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 12 * 3600, CAST(strftime('%s', 'now') AS INTEGER) - 12 * 3600),

  -- Mai Chi (2 vote — chưa đủ "Chính thức") — OVR 8.50 | 8.25 · 8.50 · 8.75 · 8.50
  -- Nếu chọn "Tất cả", cô sẽ xuất hiện ở vị trí rất cao dù mới chỉ có 2 phiếu.
  ('v-mai-chi-1', 'mai-chi', 'c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6c3d4e5f6', 8.0, 8.5, 8.5, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 20 * 3600, CAST(strftime('%s', 'now') AS INTEGER) - 20 * 3600),
  ('v-mai-chi-2', 'mai-chi', 'b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1b8c9d0e1', 8.5, 8.5, 9.0, 8.5, CAST(strftime('%s', 'now') AS INTEGER) - 10 * 3600, CAST(strftime('%s', 'now') AS INTEGER) - 10 * 3600);

-- Gia Bình (0 vote) — xuất hiện ở cuối bảng "Tất cả" với trạng thái "Chưa có điểm".
