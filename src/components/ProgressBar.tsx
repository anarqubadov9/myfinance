
interface ProgressBarProps {
  value: number;
  max?: number;
  color?: string;
  height?: number;
  label?: string;
}

export function ProgressBar({
  value,
  max = 100,
  color = '#478565',
  height = 8,
  label,
}: ProgressBarProps) {
  const validMax =
    Number.isFinite(max) && max > 0
      ? max
      : 100;

  const validValue =
    Number.isFinite(value)
      ? value
      : 0;

  const percentage = Math.max(
    0,
    Math.min(
      100,
      (validValue / validMax) * 100,
    ),
  );

  const exceeded = validValue > validMax;

  return (
    <div
      className="mf-progress"
      style={{ height }}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={validMax}
      aria-valuenow={
        Math.max(
          0,
          Math.min(validMax, validValue),
        )
      }
    >
      <div
        className="mf-progress-fill"
        style={{
          width: `${percentage}%`,
          backgroundColor: exceeded
            ? 'var(--negative)'
            : color,
        }}
      />
    </div>
  );
}
