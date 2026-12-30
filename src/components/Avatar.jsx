import React, { useState } from 'react';
import {
  Building2,
  Clapperboard,
  Film,
  Gamepad2,
  Joystick,
  MapPin,
  ShoppingBag,
  Sparkles,
  Trees,
  Trophy,
  Tv,
  Utensils,
} from 'lucide-react';

const AVATAR_COLORS = [
  { bg: '#e0f2fe', fg: '#0369a1' },
  { bg: '#fef3c7', fg: '#b45309' },
  { bg: '#def7ec', fg: '#057a55' },
  { bg: '#fce7f3', fg: '#be185d' },
  { bg: '#ede9fe', fg: '#6d28d9' },
  { bg: '#ffedd5', fg: '#c2410c' },
];

export function Avatar({ name = 'U', username = '', src = '', size = 40 }) {
  const [imgFailed, setImgFailed] = useState(false);
  const useImg = src && !src.includes('dicebear.com') && !imgFailed;

  const initials = (name || username || 'U')
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const hash = (username || name || 'u')
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const palette = AVATAR_COLORS[hash % AVATAR_COLORS.length];

  if (useImg) {
    return (
      <img
        src={src}
        alt={name}
        className="avatar"
        style={{ width: size, height: size }}
        onError={() => setImgFailed(true)}
      />
    );
  }

  return (
    <span
      className="avatar-initials"
      aria-label={name}
      style={{
        width: size,
        height: size,
        background: palette.bg,
        color: palette.fg,
        fontSize: Math.round(size * 0.38),
      }}
    >
      {initials}
    </span>
  );
}

const CAT_ICONS = {
  Movies: Film,
  Series: Clapperboard,
  'TV Shows': Tv,
  Sports: Trophy,
  Games: Gamepad2,
  Places: MapPin,
  Shops: ShoppingBag,
  Malls: Building2,
  Restaurants: Utensils,
  'Gaming Areas': Joystick,
  Parks: Trees,
  'Other items': Sparkles,
};

export function ItemThumb({ src, title, category, className = 'item-thumb', iconSize = 26 }) {
  const [failed, setFailed] = useState(false);
  const Icon = CAT_ICONS[category] || Sparkles;

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={title}
        className={className}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div className={`${className} thumb-fallback`} aria-label={title}>
      <Icon size={iconSize} strokeWidth={1.75} />
    </div>
  );
}
