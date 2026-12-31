export const CATEGORIES = [
  'Điện ảnh',
  'Âm nhạc',
  'Thể thao',
  'Người nổi tiếng',
  'Học đường',
  'Đời thường',
] as const;

export type Category = (typeof CATEGORIES)[number];

export const METRICS = ['ovr', 'appearance', 'personality', 'iq', 'eq'] as const;
export type Metric = (typeof METRICS)[number];

export const VOTE_METRICS = ['appearance', 'personality', 'iq', 'eq'] as const;
export type VoteMetric = (typeof VOTE_METRICS)[number];

export const METRIC_LABELS: Record<Metric, string> = {
  ovr: 'OVR',
  appearance: 'Ngoại hình',
  personality: 'Tính cách',
  iq: 'IQ',
  eq: 'EQ',
};

export const METRIC_DESCRIPTIONS: Record<Metric, string> = {
  ovr: 'Điểm tổng hợp từ 4 chỉ số',
  appearance: 'Ấn tượng thị giác và phong cách',
  personality: 'Cách đối nhân xử thế, sự cuốn hút',
  iq: 'Tư duy, kiến thức và khả năng giải quyết vấn đề',
  eq: 'Thấu cảm, kiểm soát cảm xúc và kết nối',
};

export const OFFICIAL_MIN_VOTES = 3;

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const MAX_DESCRIPTION_LENGTH = 280;
export const MAX_UPLOAD_INPUT_BYTES = 15 * 1024 * 1024;

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const REPORT_REASONS = [
  'Thông tin sai lệch',
  'Ảnh không phù hợp',
  'Nội dung xúc phạm',
  'Spam hoặc quảng cáo',
  'Lý do khác',
] as const;

export const DEFAULT_VOTE_VALUES = {
  appearance: 5,
  personality: 5,
  iq: 5,
  eq: 5,
} as const;
