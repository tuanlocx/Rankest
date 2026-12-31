import { computeOvrFromAverages, round2 } from '../src/shared/score';

export interface CharacterRow {
  id: string;
  name: string;
  description: string;
  image_url: string;
  category: string | null;
  status: string;
  created_at: number;
  votes: number;
  appearance: number | null;
  personality: number | null;
  iq: number | null;
  eq: number | null;
  ovr_raw: number | null;
  has_voted: number | boolean | null;
}

export interface VoteRow {
  appearance: number;
  personality: number;
  iq: number;
  eq: number;
  created_at: number;
  updated_at: number;
}

export interface CharacterSummaryDto {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  category: string | null;
  status: string;
  createdAt: number;
  votes: number;
  appearance: number | null;
  personality: number | null;
  iq: number | null;
  eq: number | null;
  ovr: number | null;
  hasVoted: boolean;
}

export interface UserVoteDto {
  appearance: number;
  personality: number;
  iq: number;
  eq: number;
  createdAt: number;
  updatedAt: number;
}

export interface CharacterDetailDto extends CharacterSummaryDto {
  userVote: UserVoteDto | null;
}

function nullableRound(value: number | null | undefined): number | null {
  return value === null || value === undefined ? null : round2(value);
}

export function mapCharacterRow(row: CharacterRow): CharacterSummaryDto {
  const appearance = nullableRound(row.appearance);
  const personality = nullableRound(row.personality);
  const iq = nullableRound(row.iq);
  const eq = nullableRound(row.eq);

  // OVR luôn tính từ AVG gốc rồi mới làm tròn 2 chữ số.
  const ovr =
    row.ovr_raw !== null && row.ovr_raw !== undefined
      ? round2(row.ovr_raw)
      : computeOvrFromAverages({
          appearance: row.appearance ?? null,
          personality: row.personality ?? null,
          iq: row.iq ?? null,
          eq: row.eq ?? null,
        });

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    imageUrl: row.image_url,
    category: row.category ?? null,
    status: row.status,
    createdAt: Number(row.created_at),
    votes: Number(row.votes ?? 0),
    appearance,
    personality,
    iq,
    eq,
    ovr,
    hasVoted: Boolean(row.has_voted),
  };
}

export function mapUserVote(row: VoteRow): UserVoteDto {
  return {
    appearance: row.appearance,
    personality: row.personality,
    iq: row.iq,
    eq: row.eq,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

/* ----------------------------- Cursor helpers ----------------------------- */

export interface CursorPayload {
  t: number;
  i: string;
}

export function encodeCursor(payload: CursorPayload): string {
  const base64 = btoa(JSON.stringify({ t: payload.t, i: payload.i }));
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function decodeCursor(raw: string): CursorPayload | null {
  try {
    const base64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const parsed: unknown = JSON.parse(atob(padded));
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { t, i } = parsed as { t?: unknown; i?: unknown };
    if (typeof t !== 'number' || !Number.isInteger(t) || t < 0) return null;
    if (typeof i !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(i)) return null;
    return { t, i };
  } catch {
    return null;
  }
}

/** Thoát ký tự đại diện của LIKE để tìm kiếm theo nghĩa đen. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}
