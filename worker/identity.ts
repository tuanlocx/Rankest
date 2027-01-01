import type { MiddlewareHandler } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from './types';

const COOKIE_NAME = 'ratediban_uid';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 năm
const DEV_SALT = 'ratediban-local-dev-salt-change-me';
const UID_PATTERN = /^[a-f0-9-]{16,64}$/i;

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function isHttpsRequest(url: string, forwardedProto: string | undefined | null): boolean {
  return url.startsWith('https://') || forwardedProto === 'https';
}

/**
 * Cấp một mã định danh ẩn danh (HttpOnly cookie) và băm nó cùng salt ở server.
 * - Cookie không chứa thông tin cá nhân, JS phía client không đọc được.
 * - voter_hash = SHA-256("voter:" + salt + ":" + uid) → ổn định cho mỗi thiết bị/trình duyệt.
 * - reporter_hash dùng tiền tố riêng để báo cáo không liên kết trực tiếp với lượt vote.
 */
export const identityMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  let uid = getCookie(c, COOKIE_NAME);
  const isNew = !uid || !UID_PATTERN.test(uid);

  if (isNew) {
    uid = crypto.randomUUID();
    setCookie(c, COOKIE_NAME, uid, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: isHttpsRequest(c.req.url, c.req.header('x-forwarded-proto')),
      path: '/',
      maxAge: COOKIE_MAX_AGE,
    });
  }

  const salt = c.env.VOTER_SALT?.trim() || DEV_SALT;
  const voterId = uid as string;

  c.set('voterId', voterId);
  c.set('voterHash', await sha256Hex(`voter:${salt}:${voterId}`));
  c.set('reporterHash', await sha256Hex(`report:${salt}:${voterId}`));

  await next();
};

export interface TurnstileResult {
  ok: boolean;
  reason?: 'missing' | 'invalid' | 'unavailable';
}

export async function verifyTurnstile(
  secret: string | undefined,
  token: string | undefined,
  remoteIp: string | undefined,
): Promise<TurnstileResult> {
  if (!secret) return { ok: true };
  if (!token) return { ok: false, reason: 'missing' };

  try {
    const form = new FormData();
    form.append('secret', secret);
    form.append('response', token);
    if (remoteIp) form.append('remoteip', remoteIp);

    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });

    if (!response.ok) return { ok: false, reason: 'unavailable' };

    const data = (await response.json()) as { success?: boolean };
    return data.success ? { ok: true } : { ok: false, reason: 'invalid' };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}
