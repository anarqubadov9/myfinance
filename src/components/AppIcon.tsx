import { useState } from 'react';

import {
  House,
  Wallet,
  Landmark,
  Banknote,
  CreditCard,
  PiggyBank,
  TrendingUp,
  ChartNoAxesCombined,
  Coffee,
  ShoppingCart,
  ShoppingBag,
  Shirt,
  Plane,
  Car,
  Bus,
  Train,
  Fuel,
  Utensils,
  Pizza,
  Smartphone,
  Wifi,
  Zap,
  Droplets,
  Heart,
  HeartPulse,
  Dumbbell,
  GraduationCap,
  BookOpen,
  Briefcase,
  Gift,
  Music,
  Film,
  Gamepad2,
  Repeat,
  CalendarDays,
  HandCoins,
  CirclePlus,
  CircleMinus,
  ArrowLeftRight,
  Settings,
  Folder,
  Tag,
  Shield,
  CircleHelp,
  Check,
  Palette,
} from 'lucide-react';

import type { LucideIcon } from 'lucide-react';

export const iconRegistry: Record<
  string,
  LucideIcon
> = {
  house: House,
  wallet: Wallet,
  landmark: Landmark,
  banknote: Banknote,
  'credit-card': CreditCard,
  'piggy-bank': PiggyBank,
  'trending-up': TrendingUp,
  'chart-no-axes-combined': ChartNoAxesCombined,
  coffee: Coffee,
  'shopping-cart': ShoppingCart,
  'shopping-bag': ShoppingBag,
  shirt: Shirt,
  plane: Plane,
  car: Car,
  bus: Bus,
  train: Train,
  fuel: Fuel,
  utensils: Utensils,
  pizza: Pizza,
  smartphone: Smartphone,
  wifi: Wifi,
  zap: Zap,
  droplets: Droplets,
  heart: Heart,
  'heart-pulse': HeartPulse,
  dumbbell: Dumbbell,
  'graduation-cap': GraduationCap,
  'book-open': BookOpen,
  briefcase: Briefcase,
  gift: Gift,
  music: Music,
  film: Film,
  'gamepad-2': Gamepad2,
  repeat: Repeat,
  'calendar-days': CalendarDays,
  'hand-coins': HandCoins,
  'circle-plus': CirclePlus,
  'circle-minus': CircleMinus,
  'arrow-left-right': ArrowLeftRight,
  settings: Settings,
  folder: Folder,
  tag: Tag,
  shield: Shield,
};

export const availableIcons =
  Object.keys(iconRegistry);

export const availableColors = [
  // Blue
  '#93C5FD',
  '#60A5FA',
  '#3B82F6',
  '#2563EB',
  '#1E40AF',

  // Cyan
  '#67E8F9',
  '#22D3EE',
  '#06B6D4',
  '#0891B2',
  '#155E75',

  // Green
  '#86EFAC',
  '#4ADE80',
  '#22C55E',
  '#16A34A',
  '#166534',

  // Lime
  '#BEF264',
  '#A3E635',
  '#84CC16',
  '#65A30D',
  '#3F6212',

  // Yellow and orange
  '#FDE047',
  '#FACC15',
  '#F59E0B',
  '#F97316',
  '#C2410C',

  // Red
  '#FCA5A5',
  '#F87171',
  '#EF4444',
  '#DC2626',
  '#991B1B',

  // Pink
  '#F9A8D4',
  '#F472B6',
  '#EC4899',
  '#DB2777',
  '#9D174D',

  // Purple
  '#C4B5FD',
  '#A78BFA',
  '#8B5CF6',
  '#7C3AED',
  '#5B21B6',
];

function isValidHexColor(
  color: string,
): boolean {
  return /^#[0-9a-f]{6}$/i.test(color);
}

function normalizeColor(
  color: string,
): string {
  const trimmed = color.trim();

  const normalized = trimmed.startsWith('#')
    ? trimmed
    : `#${trimmed}`;

  return normalized.toUpperCase();
}

function getRelativeLuminance(
  color: string,
): number {
  const validColor = isValidHexColor(color)
    ? color
    : '#1D4ED8';

  const hex = validColor.slice(1);

  const rgb = [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ].map(channel => {
    const value = channel / 255;

    return value <= 0.04045
      ? value / 12.92
      : Math.pow(
          (value + 0.055) / 1.055,
          2.4,
        );
  });

  return (
    0.2126 * rgb[0] +
    0.7152 * rgb[1] +
    0.0722 * rgb[2]
  );
}

export function getContrastColor(
  backgroundColor: string,
): string {
  const luminance =
    getRelativeLuminance(backgroundColor);

  const whiteContrast =
    1.05 / (luminance + 0.05);

  const blackContrast =
    (luminance + 0.05) / 0.05;

  return whiteContrast >= blackContrast
    ? '#FFFFFF'
    : '#000000';
}

function getReadableIconColor(
  color: string,
): string {
  if (!isValidHexColor(color)) {
    return color;
  }

  let red = parseInt(color.slice(1, 3), 16);
  let green = parseInt(color.slice(3, 5), 16);
  let blue = parseInt(color.slice(5, 7), 16);

  let result = color;

  for (let i = 0; i < 20; i++) {
    const contrast =
      1.05 /
      (getRelativeLuminance(result) + 0.05);

    if (contrast >= 4.5) {
      return result;
    }

    red = Math.floor(red * 0.9);
    green = Math.floor(green * 0.9);
    blue = Math.floor(blue * 0.9);

    result =
      '#' +
      [red, green, blue]
        .map(channel =>
          channel.toString(16).padStart(2, '0'),
        )
        .join('');
  }

  return result;
}

interface AppIconProps {
  name: string;
  color?: string;
  size?: number;
  boxed?: boolean;
  boxSize?: number;
}

export function AppIcon({
  name,
  color = '#1D4ED8',
  size = 21,
  boxed = false,
  boxSize = 42,
}: AppIconProps) {
  const Icon = Object.prototype.hasOwnProperty.call(
    iconRegistry,
    name,
  )
    ? iconRegistry[name]
    : CircleHelp;

  if (!boxed) {
    return (
      <Icon
        size={size}
        color={getReadableIconColor(color)}
        aria-hidden="true"
      />
    );
  }

  const backgroundColor =
    isValidHexColor(color)
      ? color
      : '#1D4ED8';

  const foregroundColor =
    getContrastColor(backgroundColor);

  return (
    <span
      className="mf-app-icon"
      style={{
        width: boxSize,
        height: boxSize,
        color: foregroundColor,
        backgroundColor,
        flexShrink: 0,
      }}
    >
      <Icon
        size={size}
        color={foregroundColor}
        aria-hidden="true"
      />
    </span>
  );
}

interface IconPickerProps {
  value: string;
  onChange: (name: string) => void;
  color?: string;
  label?: string;
}

export function IconPicker({
  value,
  onChange,
  color = '#1D4ED8',
  label,
}: IconPickerProps) {
  return (
    <div
      className="mf-icon-picker"
      role="group"
      aria-label={label}
    >
      {availableIcons.map(name => (
        <button
          key={name}
          type="button"
          aria-label={name}
          aria-pressed={value === name}
          title={name}
          className={[
            'mf-icon-option',
            value === name
              ? 'mf-icon-option--selected'
              : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={() => onChange(name)}
        >
          <AppIcon
            name={name}
            color={color}
            size={22}
          />
        </button>
      ))}
    </div>
  );
}

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  label?: string;
}

interface CustomColorInputProps {
  value: string;
  onChange: (color: string) => void;
}

function CustomColorInput({
  value,
  onChange,
}: CustomColorInputProps) {
  const [hexInput, setHexInput] =
    useState(value);

  function handleHexChange(
    nextValue: string,
  ) {
    setHexInput(nextValue);

    const normalized =
      normalizeColor(nextValue);

    if (isValidHexColor(normalized)) {
      onChange(normalized);
    }
  }

  return (
    <input
      type="text"
      className="mf-custom-color-hex"
      value={hexInput}
      maxLength={7}
      placeholder="#1D4ED8"
      aria-label="HEX"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      onChange={event =>
        handleHexChange(event.target.value)
      }
      onBlur={() => {
        const normalized =
          normalizeColor(hexInput);

        if (isValidHexColor(normalized)) {
          setHexInput(normalized);
          onChange(normalized);
        } else {
          setHexInput(value);
        }
      }}
      style={{
        width: '100%',
        minHeight: 44,
        padding: '10px 12px',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius-md)',
        background: 'var(--surface)',
        color: 'var(--text-primary)',
        fontFamily: 'monospace',
        textTransform: 'uppercase',
      }}
    />
  );
}

export function ColorPicker({
  value,
  onChange,
  label,
}: ColorPickerProps) {
  const selectedColor =
    isValidHexColor(value)
      ? value.toUpperCase()
      : '#1D4ED8';

  const [inputVersion, setInputVersion] =
    useState(0);

  function selectColor(color: string) {
    onChange(color.toUpperCase());

    setInputVersion(previous => previous + 1);
  }

  return (
    <div
      className="mf-color-picker-wrapper"
      role="group"
      aria-label={label}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div
        className="mf-color-picker"
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(5, minmax(0, 1fr))',
          gap: 8,
        }}
      >
        {availableColors.map(color => {
          const selected =
            selectedColor === color;

          return (
            <button
              key={color}
              type="button"
              aria-label={color}
              aria-pressed={selected}
              title={color}
              className={[
                'mf-color-option',
                selected
                  ? 'mf-color-option--selected'
                  : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{
                backgroundColor: color,
                width: '100%',
                height: 40,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 10,
                border: selected
                  ? '2px solid var(--text-primary)'
                  : '1px solid rgba(0, 0, 0, 0.08)',
                outline: selected
                  ? '2px solid var(--primary)'
                  : 'none',
                outlineOffset: 2,
              }}
              onClick={() => selectColor(color)}
            >
              {selected && (
                <Check
                  size={20}
                  strokeWidth={3}
                  color={getContrastColor(color)}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      <div
        className="mf-custom-color"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: 12,
          background: 'var(--surface-secondary)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-md)',
        }}
      >
        <Palette
          size={21}
          color="var(--primary)"
          aria-hidden="true"
        />

        <input
          type="color"
          aria-label={
            label
              ? `${label} — HEX`
              : 'HEX'
          }
          value={selectedColor}
          onChange={event =>
            selectColor(event.target.value)
          }
          style={{
            width: 44,
            height: 44,
            padding: 3,
            border: '1px solid var(--border)',
            borderRadius: 10,
            background: 'var(--surface)',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        />

        <CustomColorInput
          key={inputVersion}
          value={selectedColor}
          onChange={onChange}
        />

        <span
          aria-hidden="true"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 40,
            height: 40,
            flexShrink: 0,
            backgroundColor: selectedColor,
            borderRadius: 10,
          }}
        >
          <Check
            size={20}
            color={
              getContrastColor(selectedColor)
            }
          />
        </span>
      </div>
    </div>
  );
}