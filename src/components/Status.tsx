
import type { ReactNode } from 'react';

import {
  CircleCheck,
  CircleAlert,
  TriangleAlert,
  Info,
  LoaderCircle,
  Inbox,
} from 'lucide-react';

import { useLanguage } from '../i18n';

import { Button } from './Button';

type StatusType =
  | 'success'
  | 'error'
  | 'warning'
  | 'info';

interface AlertProps {
  type?: StatusType;
  title?: string;
  children: ReactNode;
}

const alertIcons = {
  success: CircleCheck,
  error: CircleAlert,
  warning: TriangleAlert,
  info: Info,
};

export function Alert({
  type = 'info',
  title,
  children,
}: AlertProps) {
  const Icon = alertIcons[type];

  return (
    <div
      className={`mf-alert mf-alert--${type}`}
      role={
        type === 'error'
          ? 'alert'
          : 'status'
      }
    >
      <Icon size={20} aria-hidden="true" />

      <div>
        {title && <strong>{title}</strong>}

        <div>{children}</div>
      </div>
    </div>
  );
}

interface BadgeProps {
  children: ReactNode;
  variant?:
    | 'success'
    | 'error'
    | 'warning'
    | 'neutral'
    | 'info';
}

export function Badge({
  children,
  variant = 'neutral',
}: BadgeProps) {
  return (
    <span
      className={`mf-badge mf-badge--${variant}`}
    >
      {children}
    </span>
  );
}

interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const { t } = useLanguage();

  return (
    <div className="mf-empty-state">
      <div className="mf-empty-icon">
        {icon ?? <Inbox size={28} />}
      </div>

      <h3>{title ?? t('noData')}</h3>

      {description && (
        <p>{description}</p>
      )}

      {actionLabel && onAction && (
        <Button onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function LoadingState() {
  const { t } = useLanguage();

  return (
    <div
      className="mf-loading-state"
      role="status"
    >
      <LoaderCircle
        size={28}
        className="mf-spinner"
      />

      <span>{t('loading')}</span>
    </div>
  );
}
