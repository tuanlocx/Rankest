import { METRIC_DESCRIPTIONS, METRIC_LABELS, VOTE_METRICS, type VoteMetric } from '@/shared/constants';
import type { VoteValues } from '@/shared/score';
import { cn } from '@/lib/cn';

interface ScoreSlidersProps {
  values: VoteValues;
  onChange: (next: VoteValues) => void;
  idPrefix: string;
  className?: string;
  disabled?: boolean;
}

/**
 * Bộ 4 thanh trượt cảm ứng (1–10, bước 0.5).
 * Track được vẽ bằng div thật (không dùng gradient), thumb 28px, vùng chạm 44px.
 */
export function ScoreSliders({ values, onChange, idPrefix, className, disabled = false }: ScoreSlidersProps) {
  const update = (metric: VoteMetric, value: number) => {
    onChange({ ...values, [metric]: value });
  };

  return (
    <div className={cn('divide-y divide-line', className)}>
      {VOTE_METRICS.map((metric) => {
        const value = values[metric];
        const percent = ((value - 1) / 9) * 100;
        const inputId = `${idPrefix}-${metric}`;
        const label = METRIC_LABELS[metric];

        return (
          <div key={metric} className="py-2">
            <div className="flex items-baseline justify-between gap-3">
              <label
                htmlFor={inputId}
                className="text-[13px] font-semibold leading-none tracking-[-0.01em] md:text-sm"
                title={METRIC_DESCRIPTIONS[metric]}
              >
                {label}
              </label>
              <output
                htmlFor={inputId}
                className="min-w-[3.4ch] text-right text-[15px] font-bold leading-none tracking-[-0.02em] tabular-nums"
              >
                {value.toFixed(1)}
              </output>
            </div>

            <div className="relative mt-0.5 flex h-11 items-center">
              <div className="pointer-events-none absolute inset-x-[14px] h-[4px] rounded-full bg-line">
                <div
                  className="h-full w-full origin-left rounded-full bg-ink transition-transform duration-75 ease-out"
                  style={{ transform: `scaleX(${percent / 100})` }}
                />
              </div>
              <input
                id={inputId}
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={value}
                disabled={disabled}
                onChange={(event) => update(metric, Number(event.target.value))}
                className="range relative z-10"
                aria-label={`${label} — ${METRIC_DESCRIPTIONS[metric]}`}
                aria-valuetext={`${value.toFixed(1)} trên 10`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
