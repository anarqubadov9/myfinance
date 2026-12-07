
import { formatMoney } from '../utils/money';

interface MoneyDisplayProps {
  amount: number;
  size?: 'small' | 'medium' | 'large' | 'hero';
  tone?: 'default' | 'auto' | 'positive' | 'negative';
  showPlus?: boolean;
  className?: string;
}

export function MoneyDisplay({
  amount,
  size = 'medium',
  tone = 'default',
  showPlus = false,
  className = '',
}: MoneyDisplayProps) {
  const resolvedTone =
    tone === 'auto'
      ? amount < 0
        ? 'negative'
        : amount > 0
          ? 'positive'
          : 'default'
      : tone;

  return (
    <span
      className={[
        'mf-money',
        `mf-money--${size}`,
        `mf-money--${resolvedTone}`,
        className,
      ].filter(Boolean).join(' ')}
    >
      {showPlus && amount > 0 ? '+' : ''}
      {formatMoney(amount)}
    </span>
  );
}
