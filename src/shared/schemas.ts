import { z } from 'zod';
import {
  CATEGORIES,
  MAX_DESCRIPTION_LENGTH,
  METRICS,
  OFFICIAL_MIN_VOTES,
} from './constants';

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

const SAFE_RELATIVE_IMAGE = /^\/(?:api\/images|seed)\/[A-Za-z0-9][A-Za-z0-9/_.-]*$/;

/** Ảnh hợp lệ: URL http(s) công khai, hoặc đường dẫn nội bộ do hệ thống quản lý. */
export function isAllowedImageUrl(value: string): boolean {
  if (value.startsWith('/')) {
    return SAFE_RELATIVE_IMAGE.test(value) && !value.includes('..') && !value.includes('//');
  }
  return isHttpUrl(value);
}

/* -------------------------------------------------------------------------- */
/*  Primitives                                                                 */
/* -------------------------------------------------------------------------- */

export const categorySchema = z.enum(CATEGORIES);
export const metricSchema = z.enum(METRICS);
export const characterIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/, 'Mã nhân vật không hợp lệ');

export const scoreSchema = z
  .number({ invalid_type_error: 'Điểm phải là một số' })
  .finite('Điểm phải là số hữu hạn')
  .min(1, 'Điểm tối thiểu là 1')
  .max(10, 'Điểm tối đa là 10')
  .refine((value) => Number.isInteger(value * 2), 'Điểm phải theo bước 0.5');

export const voteValuesSchema = z.object({
  appearance: scoreSchema,
  personality: scoreSchema,
  iq: scoreSchema,
  eq: scoreSchema,
});

/* -------------------------------------------------------------------------- */
/*  Characters                                                                 */
/* -------------------------------------------------------------------------- */

export const nameSchema = z
  .string({ required_error: 'Vui lòng nhập tên nhân vật', invalid_type_error: 'Tên nhân vật không hợp lệ' })
  .trim()
  .min(2, 'Tên nhân vật cần ít nhất 2 ký tự')
  .max(60, 'Tên nhân vật tối đa 60 ký tự')
  .refine((value) => !/[\u0000-\u001F\u007F]/.test(value), 'Tên nhân vật chứa ký tự không hợp lệ');

export const descriptionSchema = z
  .string({ required_error: 'Vui lòng nhập mô tả ngắn', invalid_type_error: 'Mô tả không hợp lệ' })
  .trim()
  .min(1, 'Vui lòng nhập mô tả ngắn')
  .max(MAX_DESCRIPTION_LENGTH, `Mô tả tối đa ${MAX_DESCRIPTION_LENGTH} ký tự`)
  .refine(
    (value) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value),
    'Mô tả chứa ký tự không hợp lệ',
  );

export const imageUrlSchema = z
  .string({ required_error: 'Vui lòng thêm ảnh nhân vật', invalid_type_error: 'URL ảnh không hợp lệ' })
  .trim()
  .min(1, 'Vui lòng thêm ảnh nhân vật')
  .max(2048, 'URL ảnh quá dài')
  .refine(isAllowedImageUrl, 'URL ảnh không hợp lệ');

export const turnstileTokenSchema = z
  .string()
  .max(2048, 'Mã xác minh quá dài')
  .optional()
  .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined));

export const createCharacterSchema = z.object({
  name: nameSchema,
  description: descriptionSchema,
  imageUrl: imageUrlSchema,
  category: categorySchema.nullish(),
  turnstileToken: turnstileTokenSchema,
});

export const characterSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  imageUrl: z.string(),
  category: z.string().nullable(),
  status: z.string(),
  createdAt: z.number().int(),
  votes: z.number().int().nonnegative(),
  appearance: z.number().nullable(),
  personality: z.number().nullable(),
  iq: z.number().nullable(),
  eq: z.number().nullable(),
  ovr: z.number().nullable(),
  hasVoted: z.boolean(),
});

export const userVoteSchema = voteValuesSchema.extend({
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
});

export const characterDetailSchema = characterSummarySchema.extend({
  userVote: userVoteSchema.nullable(),
});

export const characterListResponseSchema = z.object({
  items: z.array(characterSummarySchema),
  nextCursor: z.string().nullable(),
  total: z.number().int().nonnegative(),
});

export const createCharacterResponseSchema = z.object({
  character: characterDetailSchema,
});

/* -------------------------------------------------------------------------- */
/*  Voting                                                                     */
/* -------------------------------------------------------------------------- */

export const voteResponseSchema = z.object({
  character: characterDetailSchema,
  updated: z.boolean(),
});

/* -------------------------------------------------------------------------- */
/*  Leaderboard                                                                */
/* -------------------------------------------------------------------------- */

export const leaderboardEntrySchema = characterSummarySchema.extend({
  /** null khi nhân vật chưa có lượt vote nào (chỉ xuất hiện ở chế độ "Tất cả"). */
  rank: z.number().int().positive().nullable(),
});

export const leaderboardResponseSchema = z.object({
  metric: metricSchema,
  minVotes: z.number().int().nonnegative(),
  items: z.array(leaderboardEntrySchema),
});

/* -------------------------------------------------------------------------- */
/*  Uploads / reports                                                          */
/* -------------------------------------------------------------------------- */

export const uploadResponseSchema = z.object({
  url: z.string(),
  key: z.string(),
  size: z.number().int().nonnegative(),
  contentType: z.string(),
});

export const reportRequestSchema = z.object({
  reason: z.string().trim().min(4, 'Vui lòng mô tả ngắn gọn vấn đề').max(300, 'Nội dung báo cáo tối đa 300 ký tự'),
});

export const reportResponseSchema = z.object({
  ok: z.literal(true),
});

/* -------------------------------------------------------------------------- */
/*  Errors                                                                     */
/* -------------------------------------------------------------------------- */

export const apiErrorDetailSchema = z.object({
  path: z.string(),
  message: z.string(),
});

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(apiErrorDetailSchema).optional(),
  }),
});

export type ApiErrorDetail = z.infer<typeof apiErrorDetailSchema>;
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;

/* -------------------------------------------------------------------------- */
/*  Query params (dùng chung kiểu cho client & server)                         */
/* -------------------------------------------------------------------------- */

export const characterFilterSchema = z.enum(['all', 'voted', 'unvoted']);

export const listCharactersQuerySchema = z.object({
  q: z.string().trim().max(80, 'Từ khóa tìm kiếm quá dài').optional(),
  category: categorySchema.optional(),
  filter: characterFilterSchema.default('all'),
  limit: z.coerce.number().int().min(1).max(60).default(12),
  cursor: z.string().max(200).optional(),
});

export const leaderboardQuerySchema = z.object({
  metric: metricSchema.default('ovr'),
  minVotes: z.coerce.number().int().min(0).max(1000).default(OFFICIAL_MIN_VOTES),
  category: categorySchema.optional(),
  q: z.string().trim().max(80, 'Từ khóa tìm kiếm quá dài').optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type CharacterFilter = z.infer<typeof characterFilterSchema>;
export type ListCharactersQuery = z.infer<typeof listCharactersQuerySchema>;
export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>;
export type CreateCharacterInput = z.infer<typeof createCharacterSchema>;
export type ReportRequestInput = z.infer<typeof reportRequestSchema>;
