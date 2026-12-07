
import type {
  ButtonHTMLAttributes,
  ReactNode,
} from 'react';

import { LoaderCircle } from 'lucide-react';

interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'small' | 'medium' | 'large';
  fullWidth?: boolean;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  children,
  variant = 'primary',
  size = 'medium',
  fullWidth = false,
  loading = false,
  icon,
  disabled,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={[
        'mf-button',
        `mf-button--${variant}`,
        `mf-button--${size}`,
        fullWidth ? 'mf-button--full' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      {loading ? (
        <LoaderCircle
          size={18}
          className="mf-spinner"
          aria-hidden="true"
        />
      ) : icon}

      {children}
    </button>
  );
}
