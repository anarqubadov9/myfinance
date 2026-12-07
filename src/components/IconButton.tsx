
import type {
  ButtonHTMLAttributes,
  ReactNode,
} from 'react';

interface IconButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: ReactNode;
  label: string;
  variant?: 'default' | 'primary' | 'danger';
}

export function IconButton({
  icon,
  label,
  variant = 'default',
  className = '',
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      {...props}
      type={type}
      aria-label={label}
      title={label}
      className={[
        'mf-icon-button',
        `mf-icon-button--${variant}`,
        className,
      ].filter(Boolean).join(' ')}
    >
      {icon}
    </button>
  );
}
