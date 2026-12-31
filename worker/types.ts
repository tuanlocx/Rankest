export interface Env {
  DB: D1Database;
  IMAGES: R2Bucket;
  /** Bí mật để băm mã định danh người dùng ẩn danh. Nên đặt bằng `wrangler pages secret put VOTER_SALT`. */
  VOTER_SALT?: string;
  /** Tùy chọn: domain công khai của bucket R2 (ví dụ https://img.example.com). Bỏ trống để phục vụ qua /api/images/*. */
  PUBLIC_R2_BASE_URL?: string;
  /** Tùy chọn: bật Cloudflare Turnstile cho form Đề cử. */
  TURNSTILE_SECRET_KEY?: string;
}

export interface AppVariables {
  voterId: string;
  voterHash: string;
  reporterHash: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: AppVariables;
};
