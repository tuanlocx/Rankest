import { z } from 'zod';
import {
  apiErrorSchema,
  characterDetailSchema,
  characterListResponseSchema,
  createCharacterResponseSchema,
  leaderboardResponseSchema,
  reportResponseSchema,
  uploadResponseSchema,
  voteResponseSchema,
  type ApiErrorDetail,
  type CharacterFilter,
  type CreateCharacterInput,
} from '@/shared/schemas';
import type { Metric } from '@/shared/constants';
import type { VoteValues } from '@/shared/score';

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
export type CreateCharacterResponse = z.infer<typeof createCharacterResponseSchema>;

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

export function getErrorMessage(error: unknown, fallback = 'Có lỗi xảy ra. Vui lòng thử lại.'): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/* -------------------------------------------------------------------------- */
/*  Request core                                                               */
/* -------------------------------------------------------------------------- */

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: BodyInit | null;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

async function request<S extends z.ZodTypeAny>(
  path: string,
  schema: S,
  options: RequestOptions = {},
): Promise<z.infer<S>> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? 'GET',
      body: options.body ?? null,
      signal: options.signal,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(options.headers ?? {}),
      },
    });
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiError('Không thể kết nối máy chủ. Kiểm tra mạng và thử lại.', 'NETWORK_ERROR');
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const parsedError = apiErrorSchema.safeParse(payload);
    if (parsedError.success) {
      const { code, message, details } = parsedError.data.error;
      throw new ApiError(message, code, response.status, details ?? []);
    }
    throw new ApiError(
      response.status >= 500
        ? 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau ít phút.'
        : 'Yêu cầu không thành công. Vui lòng thử lại.',
      'HTTP_ERROR',
      response.status,
    );
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiError('Phản hồi từ máy chủ không đúng định dạng mong đợi.', 'INVALID_RESPONSE', response.status);
  }
  return parsed.data;
}

function postJson<S extends z.ZodTypeAny>(path: string, body: unknown, schema: S, signal?: AbortSignal) {
  return request(path, schema, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
    signal,
  });
}

function toQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

/* -------------------------------------------------------------------------- */
/*  Endpoints                                                                  */
/* -------------------------------------------------------------------------- */

export interface ListCharactersParams {
  q?: string;
  category?: string;
  filter?: CharacterFilter;
  limit?: number;
  cursor?: string | null;
}

export function getCharacters(params: ListCharactersParams = {}, signal?: AbortSignal) {
  return request(`/api/characters${toQuery({ ...params })}`, characterListResponseSchema, { signal });
}

const characterEnvelopeSchema = z.object({ character: characterDetailSchema });

/** GET /api/characters/:id → { character } */
export async function getCharacter(id: string, signal?: AbortSignal): Promise<CharacterDetail> {
  const data = await request(`/api/characters/${encodeURIComponent(id)}`, characterEnvelopeSchema, { signal });
  return data.character;
}

export interface LeaderboardParams {
  metric?: Metric;
  minVotes?: number;
  category?: string;
  q?: string;
  limit?: number;
}

export function getLeaderboard(params: LeaderboardParams = {}, signal?: AbortSignal) {
  return request(`/api/leaderboard${toQuery({ ...params })}`, leaderboardResponseSchema, { signal });
}

export function voteCharacter(id: string, values: VoteValues, signal?: AbortSignal) {
  return postJson(`/api/characters/${encodeURIComponent(id)}/vote`, values, voteResponseSchema, signal);
}

export function createCharacter(input: CreateCharacterInput, signal?: AbortSignal) {
  return postJson('/api/characters', input, createCharacterResponseSchema, signal);
}

export function reportCharacter(id: string, reason: string, signal?: AbortSignal) {
  return postJson(`/api/characters/${encodeURIComponent(id)}/report`, { reason }, reportResponseSchema, signal);
}

export function uploadImage(blob: Blob, filename = 'character.jpg', signal?: AbortSignal) {
  const form = new FormData();
  form.append('file', blob, filename);
  return request('/api/uploads', uploadResponseSchema, { method: 'POST', body: form, signal });
}
