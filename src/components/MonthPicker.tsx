
import {
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

import {
  useLanguage,
  formatMonthYear,
} from '../i18n';

import {
  getPreviousMonth,
  getNextMonth,
} from '../utils/dates';

import { IconButton } from './IconButton';

interface MonthPickerProps {
  month: string;
  onChange: (month: string) => void;
  minMonth?: string;
  maxMonth?: string;
}

export function MonthPicker({
  month,
  onChange,
  minMonth,
  maxMonth,
}: MonthPickerProps) {
  const { t, language } = useLanguage();

  const previous = getPreviousMonth(month);
  const next = getNextMonth(month);

  return (
    <div className="mf-month-picker">
      <IconButton
        label={t('previousMonth')}
        icon={<ChevronLeft size={22} />}
        disabled={
          minMonth !== undefined &&
          previous < minMonth
        }
        onClick={() => onChange(previous)}
      />

      <span className="mf-month-label">
        {formatMonthYear(month, language)}
      </span>

      <IconButton
        label={t('nextMonth')}
        icon={<ChevronRight size={22} />}
        disabled={
          maxMonth !== undefined &&
          next > maxMonth
        }
        onClick={() => onChange(next)}
      />
    </div>
  );
}
