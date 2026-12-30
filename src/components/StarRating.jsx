import React, { useState } from 'react';
import { Star } from 'lucide-react';

export function StarDisplay({ rating, size = 16 }) {
  const num = Number(rating) || 0;
  return (
    <span
      style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}
      aria-label={`${num.toFixed(1)} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((i) => {
        const full = num >= i;
        const half = !full && num >= i - 0.5;
        return (
          <span key={i} style={{ position: 'relative', display: 'inline-flex', width: size, height: size }}>
            <Star size={size} fill="var(--star-empty)" color="var(--star-empty)" />
            {(full || half) && (
              <span
                style={{
                  position: 'absolute',
                  inset: 0,
                  overflow: 'hidden',
                  width: full ? '100%' : '50%',
                }}
              >
                <Star size={size} fill="var(--star-fill)" color="var(--star-fill)" />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

export function HalfStarPicker({ value, onChange }) {
  const [hoverVal, setHoverVal] = useState(null);
  const activeVal = hoverVal ?? value;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
      <div
        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
        role="radiogroup"
        aria-label="Select rating from 0.5 to 5 stars"
        onMouseLeave={() => setHoverVal(null)}
      >
        {[1, 2, 3, 4, 5].map((i) => {
          const leftVal = i - 0.5;
          const rightVal = i;
          const full = activeVal >= i;
          const half = !full && activeVal >= leftVal;

          return (
            <span
              key={i}
              style={{ position: 'relative', display: 'inline-flex', width: 32, height: 32 }}
            >
              <Star size={32} fill="var(--star-empty)" color="var(--star-empty)" />
              {(full || half) && (
                <span
                  style={{
                    position: 'absolute',
                    inset: 0,
                    overflow: 'hidden',
                    width: full ? '100%' : '50%',
                    pointerEvents: 'none',
                  }}
                >
                  <Star size={32} fill="var(--star-fill)" color="var(--star-fill)" />
                </span>
              )}
              <button
                type="button"
                role="radio"
                aria-checked={value === leftVal}
                aria-label={`${leftVal} stars`}
                onMouseEnter={() => setHoverVal(leftVal)}
                onClick={() => onChange(leftVal)}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: '50%',
                  height: '100%',
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                }}
              />
              <button
                type="button"
                role="radio"
                aria-checked={value === rightVal}
                aria-label={`${rightVal} stars`}
                onMouseEnter={() => setHoverVal(rightVal)}
                onClick={() => onChange(rightVal)}
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 0,
                  width: '50%',
                  height: '100%',
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                }}
              />
            </span>
          );
        })}
      </div>
      <span className="mono" style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--ink-primary)' }}>
        {Number(activeVal).toFixed(1)} / 5.0
      </span>
    </div>
  );
}
