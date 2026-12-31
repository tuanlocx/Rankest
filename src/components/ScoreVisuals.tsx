import { METRIC_LABELS, VOTE_METRICS, type VoteMetric } from '@/shared/constants';
import { formatScore } from '@/shared/score';
import { cn } from '@/lib/cn';

interface ScoreSource {
  appearance?: number | null;
  personality?: number | null;
  iq?: number | null;
  eq?: number | null;
  ovr?: number | null;
}

function pct(value: number): number {
  return Math.max(0, Math.min(1, value / 10));
}

/* -------------------------------------------------------------------------- */
/*  Thanh ngang 4 chỉ số                                                       */
/* -------------------------------------------------------------------------- */

export function ScoreBars({ scores, className }: { scores: ScoreSource | null; className?: string }) {
  return (
    <div className={cn('space-y-3.5', className)}>
      {VOTE_METRICS.map((metric) => {
        const value = scores ? scores[metric] : null;
        const numberValue = typeof value === 'number' ? value : null;
        return (
          <div key={metric}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[12px] font-medium text-[#3d3d3f]">{METRIC_LABELS[metric]}</span>
              <span className="text-[13px] font-bold tabular-nums tracking-[-0.02em]">
                {formatScore(numberValue)}
              </span>
            </div>
            <div className="mt-1.5 h-[4px] w-full overflow-hidden rounded-full bg-line">
              <div
                className="bar-fill h-full w-full rounded-full bg-ink"
                style={{ transform: `scaleX(${numberValue === null ? 0 : pct(numberValue)})` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Biểu đồ radar đơn sắc                                                      */
/* -------------------------------------------------------------------------- */

const VIEW_W = 320;
const VIEW_H = 230;
const CX = 160;
const CY = 118;
const R = 62;

interface RadarAxis {
  key: VoteMetric;
  label: string;
  angle: number;
  labelX: number;
  labelY: number;
  anchor: 'start' | 'middle' | 'end';
}

const RADAR_AXES: RadarAxis[] = [
  { key: 'appearance', label: 'NGOẠI HÌNH', angle: -Math.PI / 2, labelX: CX, labelY: CY - R - 30, anchor: 'middle' },
  { key: 'iq', label: 'IQ', angle: 0, labelX: CX + R + 18, labelY: CY + 4, anchor: 'start' },
  { key: 'eq', label: 'EQ', angle: Math.PI / 2, labelX: CX, labelY: CY + R + 34, anchor: 'middle' },
  { key: 'personality', label: 'TÍNH CÁCH', angle: Math.PI, labelX: CX - R - 18, labelY: CY + 4, anchor: 'end' },
];

function axisPoint(axis: RadarAxis, fraction: number): [number, number] {
  const radius = R * Math.max(0, Math.min(1, fraction));
  return [CX + Math.cos(axis.angle) * radius, CY + Math.sin(axis.angle) * radius];
}

function polygonPoints(fractions: number[]): string {
  return RADAR_AXES.map((axis, index) => axisPoint(axis, fractions[index] ?? 0).join(',')).join(' ');
}

const GRID_LEVELS = [0.25, 0.5, 0.75, 1];

export function ScoreRadar({
  scores,
  className,
}: {
  scores: ScoreSource | null;
  className?: string;
}) {
  const values = RADAR_AXES.map((axis) => {
    const value = scores ? scores[axis.key] : null;
    return typeof value === 'number' ? value : null;
  });
  const hasData = values.every((value): value is number => value !== null);
  const description = hasData
    ? `Biểu đồ radar: ${RADAR_AXES.map((axis, index) => `${METRIC_LABELS[axis.key]} ${formatScore(values[index])}`).join(', ')}`
    : 'Biểu đồ radar: chưa có lượt đánh giá';

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      role="img"
      aria-label={description}
      className={cn('mx-auto block h-auto w-full max-w-[300px] select-none', className)}
    >
      {GRID_LEVELS.map((level) => (
        <polygon
          key={level}
          points={polygonPoints([level, level, level, level])}
          fill={level === 1 ? '#FAFAFA' : 'none'}
          stroke="#E5E5E5"
          strokeWidth="1"
        />
      ))}

      {RADAR_AXES.map((axis) => {
        const [x, y] = axisPoint(axis, 1);
        return <line key={axis.key} x1={CX} y1={CY} x2={x} y2={y} stroke="#E5E5E5" strokeWidth="1" />;
      })}

      {hasData && (
        <>
          <polygon
            className="radar-shape"
            points={polygonPoints(values.map((value) => value / 10))}
            fill="rgba(17, 17, 17, 0.10)"
            stroke="#111111"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {RADAR_AXES.map((axis, index) => {
            const [x, y] = axisPoint(axis, (values[index] ?? 0) / 10);
            return <circle key={axis.key} cx={x} cy={y} r="3.2" fill="#111111" stroke="#ffffff" strokeWidth="1.2" />;
          })}
        </>
      )}

      {!hasData && (
        <text
          x={CX}
          y={CY + 4}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill="#707072"
          letterSpacing="0.02em"
        >
          Chưa có điểm
        </text>
      )}

      {RADAR_AXES.map((axis) => (
        <text
          key={axis.key}
          x={axis.labelX}
          y={axis.labelY}
          textAnchor={axis.anchor}
          fontSize="10.5"
          fontWeight="700"
          fill="#707072"
          letterSpacing="0.07em"
        >
          {axis.label}
        </text>
      ))}
    </svg>
  );
}
