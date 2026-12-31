export interface VoteValues {
  appearance: number;
  personality: number;
  iq: number;
  eq: number;
}

/** Làm tròn 2 chữ số thập phân, tránh sai số dấu phẩy động kiểu 1.005. */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((total, value) => total + value, 0);
  return round2(sum / values.length);
}

/**
 * OVR = trung bình cộng của 4 điểm trung bình nhóm.
 * Trả về null nếu chưa có lượt vote nào.
 */
export function computeOvrFromAverages(
  values: { appearance: number | null; personality: number | null; iq: number | null; eq: number | null },
): number | null {
  const { appearance, personality, iq, eq } = values;
  if (appearance === null || personality === null || iq === null || eq === null) return null;
  return round2((appearance + personality + iq + eq) / 4);
}

/** Dùng cho bản xem trước khi kéo thanh trượt (chưa qua server). */
export function computeOvrDraft(values: VoteValues): number {
  return round2((values.appearance + values.personality + values.iq + values.eq) / 4);
}

/** Quy đổi OVR thang 10 sang thang 40. */
export function toOutOf40(ovr: number): number {
  return round2(ovr * 4);
}

export function formatScore(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toFixed(digits);
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('vi-VN').format(value);
}

export function rankLabel(rank: number): string {
  return `#${String(rank).padStart(2, '0')}`;
}
