import {
  Award,
  BookOpen,
  Briefcase,
  Car,
  Ellipsis,
  Gamepad2,
  HeartPulse,
  Home,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Utensils,
  Wallet,
} from 'lucide-react';
import { CATEGORY_MAP } from '../constants';
import type { CategoryId } from '../types';

interface CategoryIconProps {
  category: CategoryId;
  size?: 'sm' | 'md';
}

function renderGlyph(icon: string, px: number) {
  switch (icon) {
    case 'utensils':
      return <Utensils size={px} strokeWidth={2} />;
    case 'car':
      return <Car size={px} strokeWidth={2} />;
    case 'shopping-bag':
      return <ShoppingBag size={px} strokeWidth={2} />;
    case 'home':
      return <Home size={px} strokeWidth={2} />;
    case 'gamepad':
      return <Gamepad2 size={px} strokeWidth={2} />;
    case 'heart-pulse':
      return <HeartPulse size={px} strokeWidth={2} />;
    case 'book-open':
      return <BookOpen size={px} strokeWidth={2} />;
    case 'briefcase':
      return <Briefcase size={px} strokeWidth={2} />;
    case 'award':
      return <Award size={px} strokeWidth={2} />;
    case 'trending-up':
      return <TrendingUp size={px} strokeWidth={2} />;
    case 'sparkles':
      return <Sparkles size={px} strokeWidth={2} />;
    case 'rotate-ccw':
      return <RotateCcw size={px} strokeWidth={2} />;
    case 'wallet':
      return <Wallet size={px} strokeWidth={2} />;
    default:
      return <Ellipsis size={px} strokeWidth={2} />;
  }
}

export function CategoryIcon({ category, size = 'md' }: CategoryIconProps) {
  const meta = CATEGORY_MAP[category];
  const boxClass = size === 'sm' ? 'h-8 w-8 rounded-xl' : 'h-10 w-10 rounded-2xl';
  const iconPx = size === 'sm' ? 15 : 18;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${boxClass}`}
      style={{ backgroundColor: meta.softBg, color: meta.color }}
      aria-hidden="true"
    >
      {renderGlyph(meta.icon, iconPx)}
    </span>
  );
}
