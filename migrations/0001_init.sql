-- 0001_init.sql — Khởi tạo lược đồ D1 cho Rate Đi Bạn (ratediban)
-- Áp dụng: wrangler d1 migrations apply ratediban-db --local (hoặc --remote)

CREATE TABLE IF NOT EXISTS characters (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL,
  image_url   TEXT NOT NULL,
  category    TEXT,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'hidden')),
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS votes (
  id           TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  voter_hash   TEXT NOT NULL,
  appearance   REAL NOT NULL CHECK (appearance >= 1 AND appearance <= 10),
  personality  REAL NOT NULL CHECK (personality >= 1 AND personality <= 10),
  iq           REAL NOT NULL CHECK (iq >= 1 AND iq <= 10),
  eq           REAL NOT NULL CHECK (eq >= 1 AND eq <= 10),
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  UNIQUE (character_id, voter_hash)
);

CREATE TABLE IF NOT EXISTS reports (
  id           TEXT PRIMARY KEY,
  character_id TEXT NOT NULL,
  reason       TEXT NOT NULL,
  reporter_hash TEXT,
  created_at   INTEGER NOT NULL,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
);

-- Truy vấn gom điểm theo nhân vật và kiểm tra lượt vote của người dùng hiện tại.
CREATE INDEX IF NOT EXISTS idx_votes_character_id ON votes (character_id);

-- Danh sách nhân vật đang hoạt động, sắp xếp mới nhất trước (phân trang cursor).
CREATE INDEX IF NOT EXISTS idx_characters_status_created ON characters (status, created_at DESC, id DESC);

-- Lọc theo danh mục và tra cứu báo cáo.
CREATE INDEX IF NOT EXISTS idx_characters_category ON characters (category);
CREATE INDEX IF NOT EXISTS idx_reports_character_id ON reports (character_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_created_at ON reports (created_at DESC);
