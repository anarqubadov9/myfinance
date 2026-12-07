
import type {
  HTMLAttributes,
  ReactNode,
} from 'react';

interface CardProps
  extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  variant?: 'default' | 'highlight' | 'soft';
  padding?: 'none' | 'small' | 'medium' | 'large';
}

export function Card({
  children,
  variant = 'default',
  padding = 'medium',
  className = '',
  ...props
}: CardProps) {
  return (
    <div
      {...props}
      className={[
        'mf-card',
        `mf-card--${variant}`,
        `mf-card--padding-${padding}`,
        className,
      ].filter(Boolean).join(' ')}
    >
      {children}
    </div>
  );
}

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function CardHeader({
  title,
  subtitle,
  action,
}: CardHeaderProps) {
  return (
    <div className="mf-card-header">
      <div>
        <h2 className="mf-card-title">
          {title}
        </h2>

        {subtitle && (
          <p className="mf-card-subtitle">
            {subtitle}
          </p>
        )}
      </div>

      {action && (
        <div className="mf-card-action">
          {action}
        </div>
      )}
    </div>
  );
}
