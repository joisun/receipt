import {
  Award,
  BookOpen,
  Briefcase,
  Car,
  Ellipsis,
  Gamepad2,
  HeartPulse,
  Home,
  Layers,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  Utensils,
  Wallet,
} from 'lucide-react';
import { CATEGORY_MAP } from '../constants';
import type { CategoryId } from '../types';

interface CategoryIconProps {
  category: CategoryId;
  size?: 'sm' | 'md';
  inverted?: boolean;
}

function renderGlyph(icon: string, px: number) {
  switch (icon) {
    case 'utensils':
      return <Utensils size={px} strokeWidth={1.85} />;
    case 'car':
      return <Car size={px} strokeWidth={1.85} />;
    case 'shopping-bag':
      return <ShoppingBag size={px} strokeWidth={1.85} />;
    case 'home':
      return <Home size={px} strokeWidth={1.85} />;
    case 'gamepad':
      return <Gamepad2 size={px} strokeWidth={1.85} />;
    case 'heart-pulse':
      return <HeartPulse size={px} strokeWidth={1.85} />;
    case 'book-open':
      return <BookOpen size={px} strokeWidth={1.85} />;
    case 'briefcase':
      return <Briefcase size={px} strokeWidth={1.85} />;
    case 'award':
      return <Award size={px} strokeWidth={1.85} />;
    case 'trending-up':
      return <TrendingUp size={px} strokeWidth={1.85} />;
    case 'layers':
      return <Layers size={px} strokeWidth={1.85} />;
    case 'rotate-ccw':
      return <RotateCcw size={px} strokeWidth={1.85} />;
    case 'wallet':
      return <Wallet size={px} strokeWidth={1.85} />;
    default:
      return <Ellipsis size={px} strokeWidth={1.85} />;
  }
}

export function CategoryIcon({
  category,
  size = 'md',
  inverted = false,
}: CategoryIconProps) {
  const meta = CATEGORY_MAP[category];
  const boxClass = size === 'sm' ? 'h-8 w-8 rounded-xl' : 'h-10 w-10 rounded-xl';
  const iconPx = size === 'sm' ? 15 : 17;
  const toneClass = inverted
    ? 'bg-zinc-900 text-white'
    : 'bg-[#F4F4F5] text-zinc-700';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center transition-colors ${boxClass} ${toneClass}`}
      aria-hidden="true"
    >
      {renderGlyph(meta.icon, iconPx)}
    </span>
  );
}
