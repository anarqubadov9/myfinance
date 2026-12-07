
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

interface AppIconProps {
  name: string;
  color?: string;
  size?: number;
  boxed?: boolean;
  boxSize?: number;
}

export function AppIcon({
  name,
  color = '#315C4C',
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
        color={color}
        aria-hidden="true"
      />
    );
  }

  return (
    <span
      className="mf-app-icon"
      style={{
        width: boxSize,
        height: boxSize,
        color,
        backgroundColor:
          /^#[0-9a-f]{6}$/i.test(color)
            ? `${color}20`
            : 'var(--primary-light)',
      }}
    >
      <Icon
        size={size}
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
  color = '#315C4C',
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
          ].filter(Boolean).join(' ')}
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

export const availableColors = [
  '#315C4C',
  '#78988A',
  '#478565',
  '#C5A263',
  '#7895B2',
  '#B65C5C',
  '#967DA8',
  '#D0926E',
  '#648F9C',
  '#9B946D',
  '#64736C',
  '#293832',
];

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  label?: string;
}

export function ColorPicker({
  value,
  onChange,
  label,
}: ColorPickerProps) {
  return (
    <div
      className="mf-color-picker"
      role="group"
      aria-label={label}
    >
      {availableColors.map(color => (
        <button
          key={color}
          type="button"
          aria-label={color}
          aria-pressed={value === color}
          title={color}
          className={[
            'mf-color-option',
            value === color
              ? 'mf-color-option--selected'
              : '',
          ].filter(Boolean).join(' ')}
          style={{
            backgroundColor: color,
          }}
          onClick={() => onChange(color)}
        />
      ))}
    </div>
  );
}
