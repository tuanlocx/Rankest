import { z } from 'zod';
import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_BYTES } from '@/shared/constants';
import {
  characterDetailSchema,
  characterIdSchema,
  characterListResponseSchema,
  createCharacterSchema,
  leaderboardQuerySchema,
  leaderboardResponseSchema,
  listCharactersQuerySchema,
  reportRequestSchema,
  reportResponseSchema,
  uploadResponseSchema,
  voteResponseSchema,
  voteValuesSchema,
  type ApiErrorDetail,
  type CharacterFilter,
  type CreateCharacterInput,
} from '@/shared/schemas';
import type { Metric } from '@/shared/constants';
import type { VoteValues } from '@/shared/score';
import { getSupabase, SUPABASE_STORAGE_BUCKET } from '@/lib/supabase';

/* -------------------------------------------------------------------------- */
/*  Kiểu dữ liệu suy ra từ schema                                              */
/* -------------------------------------------------------------------------- */

export type CharacterSummary = z.infer<typeof characterListResponseSchema>['items'][number];
export type CharacterDetail = z.infer<typeof characterDetailSchema>;
export type CharacterListResponse = z.infer<typeof characterListResponseSchema>;
export type LeaderboardEntry = z.infer<typeof leaderboardResponseSchema>['items'][number];
export type LeaderboardResponse = z.infer<typeof leaderboardResponseSchema>;
export type UploadResponse = z.infer<typeof uploadResponseSchema>;
export type VoteResponse = z.infer<typeof voteResponseSchema>;

const createCharacterResponseSchemaShape = z.object({ character: characterDetailSchema });
export type CreateCharacterResponse = z.infer<typeof createCharacterResponseSchemaShape>;

/* -------------------------------------------------------------------------- */
/*  Lỗi API                                                                    */
/* -------------------------------------------------------------------------- */

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: ApiErrorDetail[];

  constructor(message: string, code = 'UNKNOWN_ERROR', status = 0, details: ApiErrorDetail[] = []) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function abortError(): DOMException {
  return new DOMException('Yêu cầu đã bị hủy.', 'AbortError');
}

export function getErrorMessage(error: unknown, fallback = 'Có lỗi xảy ra. Vui lòng thử lại.'): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function zodToApiError(error: z.ZodError, message: string): ApiError {
  return new ApiError(
    message,
    'VALIDATION_ERROR',
    400,
    error.issues.map((issue) => ({
      path: issue.path.join('.') || '(root)',
      message: issue.message,
    })),
  );
}

/* -------------------------------------------------------------------------- */
/*  Supabase helpers                                                           */
/* -------------------------------------------------------------------------- */

interface SupabaseErrorLike {
  message?: string;
  code?: string;
  status?: number;
  statusCode?: string | number;
  name?: string;
}

function mapSupabaseError(error: unknown): ApiError {
  const err = (error ?? {}) as SupabaseErrorLike;
  const message = typeof err.message === 'string' ? err.message : '';
  const code = typeof err.code === 'string' ? err.code : '';
  const status = typeof err.status === 'number' ? err.status : 0;

  // Lỗi mạng của trình duyệt / fetch.
  if (/failed to fetch|fetch failed|networkerror|network request failed|load failed/i.test(message)) {
    return new ApiError('Không thể kết nối máy chủ. Kiểm tra mạng và thử lại.', 'NETWORK_ERROR');
  }

  if (
    code === 'anonymous_provider_disabled' ||
    /anonymous sign-ins? (are|is) disabled/i.test(message)
  ) {
    return new ApiError(
      'Đăng nhập ẩn danh chưa được bật trên Supabase. Hãy bật Anonymous Sign-Ins trong Dashboard → Authentication → Sign In / Providers.',
      'ANON_AUTH_DISABLED',
      401,
    );
  }

  if (code === 'PGRST202' || code === 'PGRST205') {
    console.error('Supabase schema/RPC chưa sẵn sàng:', error);
    return new ApiError(
      'Cơ sở dữ liệu Supabase chưa được khởi tạo đầy đủ. Hãy chạy file migration trong supabase/migrations.',
      'DATABASE_NOT_READY',
      500,
    );
  }

  if (code === 'P0002') {
    return new ApiError(message || 'Không tìm thấy dữ liệu.', 'NOT_FOUND', 404);
  }
  if (code === 'P0001' && /con trỏ phân trang/i.test(message)) {
    return new ApiError(message || 'Con trỏ phân trang không hợp lệ.', 'INVALID_CURSOR', 400);
  }
  if (code === 'P0001' || code === '23514' || code === '22P02' || code === '22023') {
    return new ApiError(message || 'Dữ liệu gửi lên chưa hợp lệ.', 'VALIDATION_ERROR', 400);
  }
  if (code === '28000' || code === 'PGRST301' || /jwt|not authenticated|unauthenticated/i.test(message)) {
    return new ApiError(message || 'Phiên đăng nhập không hợp lệ. Vui lòng tải lại trang.', 'UNAUTHENTICATED', 401);
  }
  if (code === '42501') {
    return new ApiError('Bạn không có quyền thực hiện thao tác này.', 'FORBIDDEN', 403);
  }
  if (code === '23505') {
    return new ApiError(message || 'Dữ liệu đã tồn tại.', 'CONFLICT', 409);
  }

  const statusCode = typeof err.statusCode === 'number' ? err.statusCode : Number(err.statusCode ?? 0);
  if (statusCode === 413 || status === 413) {
    return new ApiError('Ảnh vượt quá giới hạn 3MB.', 'FILE_TOO_LARGE', 413);
  }
  if (statusCode === 415 || status === 415) {
    return new ApiError('Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP.', 'UNSUPPORTED_TYPE', 415);
  }

  console.error('Supabase error:', error);
  return new ApiError(
    message || 'Yêu cầu không thành công. Vui lòng thử lại.',
    code || 'SUPABASE_ERROR',
    status || (statusCode >= 400 && statusCode < 600 ? statusCode : 0),
  );
}

let sessionPromise: Promise<void> | null = null;

/**
 * Đảm bảo trình duyệt có phiên Supabase (đăng nhập ẩn danh).
 * Gộp các lời gọi song song để chỉ tạo một phiên duy nhất.
 */
async function ensureSession(): Promise<void> {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.getSession();
  if (error) throw mapSupabaseError(error);
  if (data.session) return;

  if (!sessionPromise) {
    sessionPromise = (async () => {
      const { error: signInError } = await supabase.auth.signInAnonymously();
      if (signInError) throw mapSupabaseError(signInError);
    })();
  }
  try {
    await sessionPromise;
  } finally {
    sessionPromise = null;
  }
}

/** Gọi RPC Postgres và kiểm tra dữ liệu trả về bằng Zod. */
async function callRpc<S extends z.ZodTypeAny>(
  fn: string,
  args: Record<string, unknown>,
  schema: S,
  signal?: AbortSignal,
): Promise<z.infer<S>> {
  try {
    const supabase = getSupabase();
    await ensureSession();
    if (signal?.aborted) throw abortError();

    const request = supabase.rpc(fn, args);
    const { data, error } = signal ? await request.abortSignal(signal) : await request;
    if (signal?.aborted) throw abortError();
    if (error) throw mapSupabaseError(error);

    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      console.error(`RPC ${fn} trả về dữ liệu không đúng định dạng:`, parsed.error, data);
      throw new ApiError('Phản hồi từ máy chủ không đúng định dạng mong đợi.', 'INVALID_RESPONSE', 502);
    }
    return parsed.data;
  } catch (caught) {
    if (caught instanceof ApiError) {
      if (signal?.aborted || caught.code === 'ABORTED') throw abortError();
      throw caught;
    }
    if (signal?.aborted || isAbortError(caught)) throw abortError();
    if (caught instanceof Error && /abort/i.test(caught.message)) throw abortError();
    if (caught instanceof Error && caught.message.startsWith('Chưa cấu hình Supabase')) {
      throw new ApiError(caught.message, 'CONFIG_ERROR', 500);
    }
    throw mapSupabaseError(caught);
  }
}

function getSupabaseOrThrow() {
  try {
    return getSupabase();
  } catch (caught) {
    if (caught instanceof ApiError) throw caught;
    throw new ApiError(getErrorMessage(caught, 'Chưa cấu hình Supabase.'), 'CONFIG_ERROR', 500);
  }
}

/* -------------------------------------------------------------------------- */
/*  Endpoints (Supabase RPC + Storage)                                         */
/* -------------------------------------------------------------------------- */

export interface ListCharactersParams {
  q?: string;
  category?: string;
  filter?: CharacterFilter;
  limit?: number;
  cursor?: string | null;
}

export async function getCharacters(params: ListCharactersParams = {}, signal?: AbortSignal) {
  const parsed = listCharactersQuerySchema.safeParse({
    q: params.q,
    category: params.category,
    filter: params.filter ?? 'all',
    limit: params.limit ?? 12,
    cursor: params.cursor ?? undefined,
  });
  if (!parsed.success) throw zodToApiError(parsed.error, 'Tham số truy vấn không hợp lệ.');

  const { q, category, filter, limit, cursor } = parsed.data;
  return callRpc(
    'list_characters',
    {
      p_q: q || null,
      p_category: category ?? null,
      p_filter: filter,
      p_limit: limit,
      p_cursor: cursor || null,
    },
    characterListResponseSchema,
    signal,
  );
}

/** Đọc chi tiết một nhân vật đang active. */
export async function getCharacter(id: string, signal?: AbortSignal): Promise<CharacterDetail> {
  const parsedId = characterIdSchema.safeParse(id);
  if (!parsedId.success) throw new ApiError('Mã nhân vật không hợp lệ.', 'VALIDATION_ERROR', 400);

  return callRpc('get_character', { p_id: parsedId.data }, characterDetailSchema, signal);
}

export interface LeaderboardParams {
  metric?: Metric;
  minVotes?: number;
  category?: string;
  q?: string;
  limit?: number;
}

export async function getLeaderboard(params: LeaderboardParams = {}, signal?: AbortSignal) {
  const parsed = leaderboardQuerySchema.safeParse({
    metric: params.metric ?? 'ovr',
    minVotes: params.minVotes ?? 3,
    category: params.category,
    q: params.q,
    limit: params.limit ?? 50,
  });
  if (!parsed.success) throw zodToApiError(parsed.error, 'Tham số bảng xếp hạng không hợp lệ.');

  const { metric, minVotes, category, q, limit } = parsed.data;
  return callRpc(
    'get_leaderboard',
    {
      p_metric: metric,
      p_min_votes: minVotes,
      p_category: category ?? null,
      p_q: q || null,
      p_limit: limit,
    },
    leaderboardResponseSchema,
    signal,
  );
}

export async function voteCharacter(id: string, values: VoteValues, signal?: AbortSignal) {
  const parsedId = characterIdSchema.safeParse(id);
  if (!parsedId.success) throw new ApiError('Mã nhân vật không hợp lệ.', 'VALIDATION_ERROR', 400);
  const parsedValues = voteValuesSchema.safeParse(values);
  if (!parsedValues.success) throw zodToApiError(parsedValues.error, 'Điểm đánh giá chưa hợp lệ.');

  return callRpc(
    'vote_character',
    {
      p_character_id: parsedId.data,
      p_appearance: parsedValues.data.appearance,
      p_personality: parsedValues.data.personality,
      p_iq: parsedValues.data.iq,
      p_eq: parsedValues.data.eq,
    },
    voteResponseSchema,
    signal,
  );
}

export async function createCharacter(input: CreateCharacterInput, signal?: AbortSignal) {
  const parsed = createCharacterSchema.safeParse(input);
  if (!parsed.success) throw zodToApiError(parsed.error, 'Dữ liệu đề cử chưa hợp lệ.');

  const { name, description, imageUrl, category } = parsed.data;
  const character = await callRpc(
    'create_character',
    {
      p_name: name,
      p_description: description,
      p_image_url: imageUrl,
      p_category: category ?? null,
    },
    characterDetailSchema,
    signal,
  );
  return { character };
}

export async function reportCharacter(id: string, reason: string, signal?: AbortSignal) {
  const parsedId = characterIdSchema.safeParse(id);
  if (!parsedId.success) throw new ApiError('Mã nhân vật không hợp lệ.', 'VALIDATION_ERROR', 400);
  const parsed = reportRequestSchema.safeParse({ reason });
  if (!parsed.success) throw zodToApiError(parsed.error, 'Nội dung báo cáo chưa hợp lệ.');

  return callRpc(
    'report_character',
    { p_character_id: parsedId.data, p_reason: parsed.data.reason },
    reportResponseSchema,
    signal,
  );
}

const EXTENSION_BY_TYPE: Record<(typeof ACCEPTED_IMAGE_TYPES)[number], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const SUPABASE_IMAGE_KEY_PATTERN = /^\d{4}\/[a-f0-9-]{36}\.(jpg|png|webp)$/;

/**
 * Tải ảnh lên Supabase Storage (bucket công khai `characters`).
 * Ảnh đã được nén phía client; bucket giới hạn 3MB và chỉ nhận JPEG/PNG/WebP.
 */
export async function uploadImage(blob: Blob, _filename = 'character.jpg'): Promise<UploadResponse> {
  const contentType = blob.type.toLowerCase() as (typeof ACCEPTED_IMAGE_TYPES)[number];
  if (!ACCEPTED_IMAGE_TYPES.includes(contentType)) {
    throw new ApiError('Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP.', 'UNSUPPORTED_TYPE', 415);
  }
  if (blob.size === 0) throw new ApiError('Tệp ảnh rỗng.', 'EMPTY_FILE', 400);
  if (blob.size > MAX_IMAGE_BYTES) throw new ApiError('Ảnh vượt quá giới hạn 3MB.', 'FILE_TOO_LARGE', 413);

  const supabase = getSupabaseOrThrow();
  const year = String(new Date().getUTCFullYear());
  const key = `${year}/${crypto.randomUUID()}.${EXTENSION_BY_TYPE[contentType]}`;
  if (!SUPABASE_IMAGE_KEY_PATTERN.test(key)) {
    throw new ApiError('Không thể tạo đường dẫn ảnh hợp lệ.', 'STORAGE_ERROR', 500);
  }

  try {
    await ensureSession();
    const { error: uploadError } = await supabase.storage.from(SUPABASE_STORAGE_BUCKET).upload(key, blob, {
      contentType,
      cacheControl: '31536000',
      upsert: false,
    });
    if (uploadError) {
      console.error('Supabase Storage upload error:', uploadError);
      throw mapSupabaseError(uploadError);
    }

    const { data } = supabase.storage.from(SUPABASE_STORAGE_BUCKET).getPublicUrl(key);
    const parsed = uploadResponseSchema.safeParse({
      url: data.publicUrl,
      key,
      size: blob.size,
      contentType,
    });
    if (!parsed.success) {
      throw new ApiError('Phản hồi từ máy chủ không đúng định dạng mong đợi.', 'INVALID_RESPONSE', 502);
    }
    return parsed.data;
  } catch (caught) {
    if (caught instanceof ApiError) throw caught;
    if (caught instanceof Error && caught.message.startsWith('Chưa cấu hình Supabase')) {
      throw new ApiError(caught.message, 'CONFIG_ERROR', 500);
    }
    throw mapSupabaseError(caught);
  }
}
