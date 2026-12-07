
import { useId } from 'react';

import type {
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

interface FieldInformation {
  label: string;
  error?: string;
  hint?: string;
}

type InputProps =
  InputHTMLAttributes<HTMLInputElement> &
  FieldInformation;

export function Input({
  label,
  error,
  hint,
  id,
  className = '',
  ...props
}: InputProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <div className="mf-field">
      <label htmlFor={fieldId}>
        {label}

        {props.required && (
          <span className="mf-required"> *</span>
        )}
      </label>

      <input
        {...props}
        id={fieldId}
        aria-invalid={Boolean(error)}
        aria-describedby={
          error || hint
            ? `${fieldId}-description`
            : undefined
        }
        className={[
          'mf-input',
          error ? 'mf-input--error' : '',
          className,
        ].filter(Boolean).join(' ')}
      />

      {(error || hint) && (
        <span
          id={`${fieldId}-description`}
          className={
            error
              ? 'mf-field-error'
              : 'mf-field-hint'
          }
        >
          {error ?? hint}
        </span>
      )}
    </div>
  );
}

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectProps
  extends SelectHTMLAttributes<HTMLSelectElement>,
    FieldInformation {
  options: SelectOption[];
  placeholder?: string;
}

export function Select({
  label,
  error,
  hint,
  options,
  placeholder,
  id,
  className = '',
  ...props
}: SelectProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <div className="mf-field">
      <label htmlFor={fieldId}>
        {label}

        {props.required && (
          <span className="mf-required"> *</span>
        )}
      </label>

      <select
        {...props}
        id={fieldId}
        aria-invalid={Boolean(error)}
        aria-describedby={
          error || hint
            ? `${fieldId}-description`
            : undefined
        }
        className={[
          'mf-input',
          'mf-select',
          error ? 'mf-input--error' : '',
          className,
        ].filter(Boolean).join(' ')}
      >
        {placeholder !== undefined && (
          <option value="">
            {placeholder}
          </option>
        )}

        {options.map(option => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>

      {(error || hint) && (
        <span
          id={`${fieldId}-description`}
          className={
            error
              ? 'mf-field-error'
              : 'mf-field-hint'
          }
        >
          {error ?? hint}
        </span>
      )}
    </div>
  );
}

type TextareaProps =
  TextareaHTMLAttributes<HTMLTextAreaElement> &
  FieldInformation;

export function Textarea({
  label,
  error,
  hint,
  id,
  className = '',
  rows = 3,
  ...props
}: TextareaProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <div className="mf-field">
      <label htmlFor={fieldId}>
        {label}

        {props.required && (
          <span className="mf-required"> *</span>
        )}
      </label>

      <textarea
        {...props}
        id={fieldId}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-describedby={
          error || hint
            ? `${fieldId}-description`
            : undefined
        }
        className={[
          'mf-input',
          'mf-textarea',
          error ? 'mf-input--error' : '',
          className,
        ].filter(Boolean).join(' ')}
      />

      {(error || hint) && (
        <span
          id={`${fieldId}-description`}
          className={
            error
              ? 'mf-field-error'
              : 'mf-field-hint'
          }
        >
          {error ?? hint}
        </span>
      )}
    </div>
  );
}

interface MoneyInputProps
  extends Omit<
    InputProps,
    'type' | 'inputMode' | 'onChange'
  > {
  onChange: (value: string) => void;
}

export function MoneyInput({
  onChange,
  ...props
}: MoneyInputProps) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      placeholder={props.placeholder ?? '0,00 €'}
      onChange={event => {
        onChange(event.target.value);
      }}
    />
  );
}
