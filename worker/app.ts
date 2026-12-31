import { Hono } from 'hono';
import type { Context } from 'hono';
import type { ZodError } from 'zod';
import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_BYTES } from '../src/shared/constants';
import {
  characterIdSchema,
  createCharacterSchema,
  leaderboardQuerySchema,
  listCharactersQuerySchema,
  reportRequestSchema,
  voteValuesSchema,
  type ApiErrorDetail,
} from '../src/shared/schemas';
import { identityMiddleware, verifyTurnstile } from './identity';
import {
  decodeCursor,
  encodeCursor,
  escapeLike,
  mapCharacterRow,
  mapUserVote,
  type CharacterDetailDto,
  type CharacterRow,
  type VoteRow,
} from './mappers';
import type { AppEnv, Env } from './types';

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

type ErrorStatus = 400 | 404 | 409 | 413 | 415 | 429 | 500 | 502 | 503;

function errorBody(code: string, message: string, details?: ApiErrorDetail[]) {
  return {
    error: {
      code,
      message,
      ...(details && details.length > 0 ? { details } : {}),
    },
  };
}

function zodDetails(error: ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.join('.') || '(root)',
    message: issue.message,
  }));
}

function readQuery(c: Context<AppEnv>): Record<string, string> {
  const params = new URL(c.req.url).searchParams;
  const result: Record<string, string> = {};
  for (const [key, value] of params) {
    if (value !== '' && result[key] === undefined) result[key] = value;
  }
  return result;
}

async function readJson(c: Context<AppEnv>): Promise<{ ok: true; value: unknown } | { ok: false }> {
  try {
    const value: unknown = await c.req.json();
    return { ok: true, value };
  } catch {
    return { ok: false };
  }
}

/* -------------------------------------------------------------------------- */
/*  SQL                                                                        */
/* -------------------------------------------------------------------------- */

const AGGREGATE_SELECT = `
  c.id, c.name, c.description, c.image_url, c.category, c.status, c.created_at,
  COUNT(v.id) AS votes,
  AVG(v.appearance) AS appearance,
  AVG(v.personality) AS personality,
  AVG(v.iq) AS iq,
  AVG(v.eq) AS eq,
  (AVG(v.appearance) + AVG(v.personality) + AVG(v.iq) + AVG(v.eq)) / 4.0 AS ovr_raw
`;

const HAS_VOTED_SELECT = `
  EXISTS (
    SELECT 1 FROM votes hv
    WHERE hv.character_id = c.id AND hv.voter_hash = ?
  ) AS has_voted
`;

const LIST_SELECT = `
  SELECT ${AGGREGATE_SELECT}, ${HAS_VOTED_SELECT}
  FROM characters c
  LEFT JOIN votes v ON v.character_id = c.id
`;

const LEADERBOARD_METRIC_EXPR: Record<'ovr' | 'appearance' | 'personality' | 'iq' | 'eq', string> = {
  ovr: 'ROUND((AVG(v.appearance) + AVG(v.personality) + AVG(v.iq) + AVG(v.eq)) / 4.0, 2)',
  appearance: 'ROUND(AVG(v.appearance), 2)',
  personality: 'ROUND(AVG(v.personality), 2)',
  iq: 'ROUND(AVG(v.iq), 2)',
  eq: 'ROUND(AVG(v.eq), 2)',
};

async function getCharacterDetail(
  env: Env,
  id: string,
  voterHash: string,
): Promise<CharacterDetailDto | null> {
  const row = await env.DB.prepare(
    `SELECT ${AGGREGATE_SELECT}, ${HAS_VOTED_SELECT}
     FROM characters c
     LEFT JOIN votes v ON v.character_id = c.id
     WHERE c.id = ? AND c.status = 'active'
     GROUP BY c.id`,
  )
    .bind(voterHash, id)
    .first<CharacterRow>();

  if (!row) return null;

  const userVoteRow = await env.DB.prepare(
    `SELECT appearance, personality, iq, eq, created_at, updated_at
     FROM votes
     WHERE character_id = ? AND voter_hash = ?`,
  )
    .bind(id, voterHash)
    .first<VoteRow>();

  return {
    ...mapCharacterRow(row),
    userVote: userVoteRow ? mapUserVote(userVoteRow) : null,
  };
}

/* -------------------------------------------------------------------------- */
/*  App                                                                        */
/* -------------------------------------------------------------------------- */

export const app = new Hono<AppEnv>();

app.use('/api/*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (!c.res.headers.has('Cache-Control')) {
    c.header('Cache-Control', 'no-store');
  }
});

app.get('/api/health', async (c) => {
  try {
    await c.env.DB.prepare('SELECT 1 AS ok').first();
    return c.json({ ok: true, service: 'toan-dien-api' });
  } catch {
    return c.json({ ok: false }, 503);
  }
});

/* ------------------------------ GET /characters ---------------------------- */

app.get('/api/characters', identityMiddleware, async (c) => {
  const query = listCharactersQuerySchema.safeParse(readQuery(c));
  if (!query.success) {
    return c.json(errorBody('VALIDATION_ERROR', 'Tham số truy vấn không hợp lệ.', zodDetails(query.error)), 400);
  }

  const { q, category, filter, limit, cursor } = query.data;
  const voterHash = c.get('voterHash');

  const baseWhere: string[] = ["c.status = 'active'"];
  const baseParams: (string | number)[] = [];

  if (q) {
    baseWhere.push("c.name LIKE ? ESCAPE '\\'");
    baseParams.push(`%${escapeLike(q)}%`);
  }
  if (category) {
    baseWhere.push('c.category = ?');
    baseParams.push(category);
  }
  if (filter === 'voted') {
    baseWhere.push('EXISTS (SELECT 1 FROM votes fv WHERE fv.character_id = c.id AND fv.voter_hash = ?)');
    baseParams.push(voterHash);
  } else if (filter === 'unvoted') {
    baseWhere.push('NOT EXISTS (SELECT 1 FROM votes fv WHERE fv.character_id = c.id AND fv.voter_hash = ?)');
    baseParams.push(voterHash);
  }

  const itemWhere = [...baseWhere];
  const itemParams = [...baseParams];

  if (cursor) {
    const decoded = decodeCursor(cursor);
    if (!decoded) {
      return c.json(errorBody('INVALID_CURSOR', 'Con trỏ phân trang không hợp lệ.'), 400);
    }
    itemWhere.push('(c.created_at < ? OR (c.created_at = ? AND c.id < ?))');
    itemParams.push(decoded.t, decoded.t, decoded.i);
  }

  try {
    const [countRow, listResult] = await Promise.all([
      c.env.DB.prepare(`SELECT COUNT(*) AS total FROM characters c WHERE ${baseWhere.join(' AND ')}`)
        .bind(...baseParams)
        .first<{ total: number }>(),
      c.env.DB.prepare(
        `${LIST_SELECT}
         WHERE ${itemWhere.join(' AND ')}
         GROUP BY c.id
         ORDER BY c.created_at DESC, c.id DESC
         LIMIT ?`,
      )
        .bind(voterHash, ...itemParams, limit + 1)
        .all<CharacterRow>(),
    ]);

    const rows = listResult.results ?? [];
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];

    return c.json({
      items: pageRows.map(mapCharacterRow),
      nextCursor: hasMore && last ? encodeCursor({ t: Number(last.created_at), i: last.id }) : null,
      total: Number(countRow?.total ?? 0),
    });
  } catch (error) {
    console.error('GET /api/characters failed', error);
    return c.json(errorBody('INTERNAL_ERROR', 'Không thể tải danh sách nhân vật.'), 500);
  }
});

/* ---------------------------- POST /characters ----------------------------- */

app.post('/api/characters', identityMiddleware, async (c) => {
  const raw = await readJson(c);
  if (!raw.ok) {
    return c.json(errorBody('INVALID_JSON', 'Dữ liệu gửi lên không phải JSON hợp lệ.'), 400);
  }

  const parsed = createCharacterSchema.safeParse(raw.value);
  if (!parsed.success) {
    return c.json(errorBody('VALIDATION_ERROR', 'Dữ liệu đề cử chưa hợp lệ.', zodDetails(parsed.error)), 400);
  }

  const turnstile = await verifyTurnstile(
    c.env.TURNSTILE_SECRET_KEY,
    parsed.data.turnstileToken,
    c.req.header('cf-connecting-ip'),
  );
  if (!turnstile.ok) {
    if (turnstile.reason === 'unavailable') {
      return c.json(errorBody('TURNSTILE_UNAVAILABLE', 'Không thể xác minh chống spam lúc này. Vui lòng thử lại.'), 502);
    }
    return c.json(errorBody('TURNSTILE_FAILED', 'Xác minh chống spam thất bại. Vui lòng thử lại.'), 400);
  }

  const { name, description, imageUrl, category } = parsed.data;

  // Ảnh do hệ thống lưu phải thực sự tồn tại trong R2.
  if (imageUrl.startsWith('/api/images/')) {
    if (!c.env.IMAGES) {
      return c.json(errorBody('STORAGE_UNAVAILABLE', 'Kho lưu trữ ảnh chưa được cấu hình.'), 503);
    }
    const key = imageUrl.slice('/api/images/'.length);
    try {
      const object = await c.env.IMAGES.head(key);
      if (!object) {
        return c.json(errorBody('IMAGE_NOT_FOUND', 'Ảnh tải lên không tồn tại. Vui lòng tải lại ảnh.'), 400);
      }
    } catch (error) {
      console.error('R2 head failed', error);
      return c.json(errorBody('STORAGE_UNAVAILABLE', 'Không thể kiểm tra ảnh lúc này. Vui lòng thử lại.'), 503);
    }
  }

  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);

  try {
    await c.env.DB.prepare(
      `INSERT INTO characters (id, name, description, image_url, category, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?)`,
    )
      .bind(id, name, description, imageUrl, category ?? null, now)
      .run();

    const character = await getCharacterDetail(c.env, id, c.get('voterHash'));
    if (!character) {
      return c.json(errorBody('INTERNAL_ERROR', 'Không thể đọc lại nhân vật vừa tạo.'), 500);
    }
    return c.json({ character }, 201);
  } catch (error) {
    console.error('POST /api/characters failed', error);
    return c.json(errorBody('INTERNAL_ERROR', 'Không thể tạo nhân vật lúc này. Vui lòng thử lại.'), 500);
  }
});

/* --------------------------- GET /characters/:id --------------------------- */

app.get('/api/characters/:id', identityMiddleware, async (c) => {
  const idResult = characterIdSchema.safeParse(c.req.param('id'));
  if (!idResult.success) {
    return c.json(errorBody('VALIDATION_ERROR', 'Mã nhân vật không hợp lệ.'), 400);
  }

  try {
    const character = await getCharacterDetail(c.env, idResult.data, c.get('voterHash'));
    if (!character) {
      return c.json(errorBody('NOT_FOUND', 'Không tìm thấy nhân vật.'), 404);
    }
    return c.json({ character });
  } catch (error) {
    console.error('GET /api/characters/:id failed', error);
    return c.json(errorBody('INTERNAL_ERROR', 'Không thể tải thông tin nhân vật.'), 500);
  }
});

/* ------------------------ POST /characters/:id/vote ------------------------ */

app.post('/api/characters/:id/vote', identityMiddleware, async (c) => {
  const idResult = characterIdSchema.safeParse(c.req.param('id'));
  if (!idResult.success) {
    return c.json(errorBody('VALIDATION_ERROR', 'Mã nhân vật không hợp lệ.'), 400);
  }

  const raw = await readJson(c);
  if (!raw.ok) {
    return c.json(errorBody('INVALID_JSON', 'Dữ liệu gửi lên không phải JSON hợp lệ.'), 400);
  }

  const parsed = voteValuesSchema.safeParse(raw.value);
  if (!parsed.success) {
    return c.json(errorBody('VALIDATION_ERROR', 'Điểm đánh giá chưa hợp lệ.', zodDetails(parsed.error)), 400);
  }

  const { appearance, personality, iq, eq } = parsed.data;
  const id = idResult.data;
  const voterHash = c.get('voterHash');

  try {
    const characterRow = await c.env.DB.prepare("SELECT id FROM characters WHERE id = ? AND status = 'active'")
      .bind(id)
      .first<{ id: string }>();
    if (!characterRow) {
      return c.json(errorBody('NOT_FOUND', 'Không tìm thấy nhân vật.'), 404);
    }

    const existing = await c.env.DB.prepare('SELECT id FROM votes WHERE character_id = ? AND voter_hash = ?')
      .bind(id, voterHash)
      .first<{ id: string }>();

    const now = Math.floor(Date.now() / 1000);

    // Mỗi (character_id, voter_hash) chỉ có 1 bản ghi: gửi lại là cập nhật, không cộng dồn.
    await c.env.DB.prepare(
      `INSERT INTO votes (id, character_id, voter_hash, appearance, personality, iq, eq, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(character_id, voter_hash) DO UPDATE SET
         appearance = excluded.appearance,
         personality = excluded.personality,
         iq = excluded.iq,
         eq = excluded.eq,
         updated_at = excluded.updated_at`,
    )
      .bind(crypto.randomUUID(), id, voterHash, appearance, personality, iq, eq, now, now)
      .run();

    const character = await getCharacterDetail(c.env, id, voterHash);
    if (!character) {
      return c.json(errorBody('INTERNAL_ERROR', 'Không thể đọc lại điểm sau khi bình chọn.'), 500);
    }

    return c.json({ character, updated: Boolean(existing) });
  } catch (error) {
    console.error('POST /api/characters/:id/vote failed', error);
    return c.json(errorBody('INTERNAL_ERROR', 'Không thể lưu đánh giá lúc này. Vui lòng thử lại.'), 500);
  }
});

/* ----------------------- POST /characters/:id/report ----------------------- */

app.post('/api/characters/:id/report', identityMiddleware, async (c) => {
  const idResult = characterIdSchema.safeParse(c.req.param('id'));
  if (!idResult.success) {
    return c.json(errorBody('VALIDATION_ERROR', 'Mã nhân vật không hợp lệ.'), 400);
  }

  const raw = await readJson(c);
  if (!raw.ok) {
    return c.json(errorBody('INVALID_JSON', 'Dữ liệu gửi lên không phải JSON hợp lệ.'), 400);
  }

  const parsed = reportRequestSchema.safeParse(raw.value);
  if (!parsed.success) {
    return c.json(errorBody('VALIDATION_ERROR', 'Nội dung báo cáo chưa hợp lệ.', zodDetails(parsed.error)), 400);
  }

  const id = idResult.data;
  const now = Math.floor(Date.now() / 1000);

  try {
    const characterRow = await c.env.DB.prepare("SELECT id FROM characters WHERE id = ? AND status = 'active'")
      .bind(id)
      .first<{ id: string }>();
    if (!characterRow) {
      return c.json(errorBody('NOT_FOUND', 'Không tìm thấy nhân vật.'), 404);
    }

    // Chống spam nhẹ: cùng một người báo cáo cùng nhân vật trong 24h chỉ ghi nhận 1 lần.
    const duplicated = await c.env.DB.prepare(
      'SELECT id FROM reports WHERE character_id = ? AND reporter_hash = ? AND created_at >= ? LIMIT 1',
    )
      .bind(id, c.get('reporterHash'), now - 24 * 60 * 60)
      .first<{ id: string }>();

    if (!duplicated) {
      await c.env.DB.prepare(
        'INSERT INTO reports (id, character_id, reason, reporter_hash, created_at) VALUES (?, ?, ?, ?, ?)',
      )
        .bind(crypto.randomUUID(), id, parsed.data.reason, c.get('reporterHash'), now)
        .run();
    }

    return c.json({ ok: true }, 201);
  } catch (error) {
    console.error('POST /api/characters/:id/report failed', error);
    return c.json(errorBody('INTERNAL_ERROR', 'Không thể gửi báo cáo lúc này. Vui lòng thử lại.'), 500);
  }
});

/* ------------------------------- /leaderboard ------------------------------ */

app.get('/api/leaderboard', identityMiddleware, async (c) => {
  const query = leaderboardQuerySchema.safeParse(readQuery(c));
  if (!query.success) {
    return c.json(errorBody('VALIDATION_ERROR', 'Tham số bảng xếp hạng không hợp lệ.', zodDetails(query.error)), 400);
  }

  const { metric, minVotes, category, q, limit } = query.data;
  const voterHash = c.get('voterHash');
  const scoreExpr = LEADERBOARD_METRIC_EXPR[metric];

  const where: string[] = ["c.status = 'active'"];
  const params: (string | number)[] = [];

  if (category) {
    where.push('c.category = ?');
    params.push(category);
  }
  if (q) {
    where.push("c.name LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLike(q)}%`);
  }

  try {
    const result = await c.env.DB.prepare(
      `SELECT ${AGGREGATE_SELECT}, ${scoreExpr} AS score, ${HAS_VOTED_SELECT}
       FROM characters c
       LEFT JOIN votes v ON v.character_id = c.id
       WHERE ${where.join(' AND ')}
       GROUP BY c.id
       HAVING COUNT(v.id) >= ?
       ORDER BY (${scoreExpr} IS NULL) ASC, ${scoreExpr} DESC, votes DESC, c.created_at DESC, c.id ASC
       LIMIT ?`,
    )
      .bind(voterHash, ...params, minVotes, limit)
      .all<CharacterRow>();

    let rank = 0;
    const items = (result.results ?? []).map((row) => {
      const summary = mapCharacterRow(row);
      if (summary.votes === 0) {
        return { ...summary, rank: null };
      }
      rank += 1;
      return { ...summary, rank };
    });

    return c.json({ metric, minVotes, items });
  } catch (error) {
    console.error('GET /api/leaderboard failed', error);
    return c.json(errorBody('INTERNAL_ERROR', 'Không thể tải bảng xếp hạng.'), 500);
  }
});

/* -------------------------------- POST /uploads ---------------------------- */

function detectImageType(bytes: Uint8Array): (typeof ACCEPTED_IMAGE_TYPES)[number] | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= png.length && png.every((byte, index) => bytes[index] === byte)) {
    return 'image/png';
  }
  const riff = [0x52, 0x49, 0x46, 0x46];
  const webp = [0x57, 0x45, 0x42, 0x50];
  if (
    bytes.length >= 12 &&
    riff.every((byte, index) => bytes[index] === byte) &&
    webp.every((byte, index) => bytes[index + 8] === byte)
  ) {
    return 'image/webp';
  }
  return null;
}

const EXTENSION_BY_TYPE: Record<(typeof ACCEPTED_IMAGE_TYPES)[number], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const IMAGE_KEY_PATTERN = /^characters\/\d{4}\/[a-f0-9-]{36}\.(jpg|png|webp)$/;

app.post('/api/uploads', async (c) => {
  if (!c.env.IMAGES) {
    return c.json(errorBody('STORAGE_UNAVAILABLE', 'Kho lưu trữ ảnh (R2) chưa được cấu hình.'), 503);
  }

  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    return c.json(errorBody('INVALID_FORM_DATA', 'Dữ liệu tải ảnh lên không hợp lệ.'), 400);
  }

  // @cloudflare/workers-types định kiểu FormData.get() là string | null, trong khi runtime trả về File.
  const entry: unknown = form.get('file');
  const file = entry instanceof File ? entry : null;
  if (!file) {
    return c.json(errorBody('FILE_REQUIRED', 'Vui lòng chọn một tệp ảnh.'), 400);
  }
  if (file.size === 0) {
    return c.json(errorBody('EMPTY_FILE', 'Tệp ảnh rỗng.'), 400);
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return c.json(errorBody('FILE_TOO_LARGE', 'Ảnh vượt quá giới hạn 3MB.'), 413);
  }

  const declaredType = (file.type || '').toLowerCase();
  if (!ACCEPTED_IMAGE_TYPES.includes(declaredType as (typeof ACCEPTED_IMAGE_TYPES)[number])) {
    return c.json(errorBody('UNSUPPORTED_TYPE', 'Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP.'), 415);
  }

  try {
    const buffer = await file.arrayBuffer();
    const detected = detectImageType(new Uint8Array(buffer));
    if (!detected) {
      return c.json(errorBody('INVALID_IMAGE', 'Nội dung tệp không phải ảnh JPEG, PNG hoặc WebP hợp lệ.'), 415);
    }
    if (detected !== declaredType) {
      return c.json(errorBody('TYPE_MISMATCH', 'Định dạng khai báo không khớp với nội dung ảnh.'), 415);
    }

    const now = new Date();
    const year = String(now.getUTCFullYear());
    const key = `characters/${year}/${crypto.randomUUID()}.${EXTENSION_BY_TYPE[detected]}`;

    await c.env.IMAGES.put(key, buffer, {
      httpMetadata: {
        contentType: detected,
        cacheControl: 'public, max-age=31536000, immutable',
      },
      customMetadata: {
        uploadedAt: now.toISOString(),
        originalName: file.name.replace(/[^\w.\-]+/g, '_').slice(0, 120),
      },
    });

    const base = c.env.PUBLIC_R2_BASE_URL?.trim().replace(/\/+$/, '');
    const url = base ? `${base}/${key}` : `/api/images/${key}`;

    return c.json({ url, key, size: file.size, contentType: detected }, 201);
  } catch (error) {
    console.error('POST /api/uploads failed', error);
    return c.json(errorBody('STORAGE_ERROR', 'Không thể lưu ảnh lên R2. Vui lòng thử lại.'), 500);
  }
});

/* ------------------------------ GET /images/* ------------------------------ */

app.get('/api/images/*', async (c) => {
  if (!c.env.IMAGES) {
    return c.json(errorBody('STORAGE_UNAVAILABLE', 'Kho lưu trữ ảnh (R2) chưa được cấu hình.'), 503);
  }

  const pathname = new URL(c.req.url).pathname;
  const prefix = '/api/images/';
  let key: string;
  try {
    key = decodeURIComponent(pathname.slice(pathname.indexOf(prefix) + prefix.length));
  } catch {
    return c.json(errorBody('NOT_FOUND', 'Không tìm thấy ảnh.'), 404);
  }

  if (!IMAGE_KEY_PATTERN.test(key)) {
    return c.json(errorBody('NOT_FOUND', 'Không tìm thấy ảnh.'), 404);
  }

  try {
    const object = await c.env.IMAGES.get(key);
    if (!object) {
      return c.json(errorBody('NOT_FOUND', 'Không tìm thấy ảnh.'), 404);
    }

    const headers = new Headers();
    headers.set('Content-Type', object.httpMetadata?.contentType || 'application/octet-stream');
    headers.set('Content-Length', String(object.size));
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('ETag', object.httpEtag);

    if (c.req.header('if-none-match') === object.httpEtag) {
      return new Response(null, { status: 304, headers });
    }

    return new Response(object.body as unknown as ReadableStream, { status: 200, headers });
  } catch (error) {
    console.error('GET /api/images failed', error);
    return c.json(errorBody('STORAGE_ERROR', 'Không thể tải ảnh lúc này.'), 500);
  }
});

/* ------------------------------- Error handlers ---------------------------- */

app.notFound((c) => c.json(errorBody('NOT_FOUND', 'Không tìm thấy API được yêu cầu.'), 404));

app.onError((error, c) => {
  console.error('Unhandled API error', error);
  const status: ErrorStatus = 500;
  return c.json(errorBody('INTERNAL_ERROR', 'Có lỗi xảy ra phía máy chủ. Vui lòng thử lại sau.'), status);
});

export type { ErrorStatus };
