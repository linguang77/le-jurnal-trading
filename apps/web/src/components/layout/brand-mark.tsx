import { cn } from '@/lib/utils';

/**
 * LE JURNAL TRADING — silver star mark.
 * One five-point star with two small sparkles, on a brushed-silver tile.
 */
export function BrandMark({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <span
      className={cn('relative grid shrink-0 place-items-center rounded-lg shadow-[0_2px_10px_rgba(255,255,255,.12)]', className)}
      style={{ width: size, height: size, background: 'linear-gradient(135deg,#F4F6F5 0%,#B9C0BB 45%,#7E8882 100%)' }}
      aria-hidden
    >
      <svg viewBox="0 0 32 32" width={size * 0.72} height={size * 0.72} fill="none">
        <defs>
          <linearGradient id="ljStar" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#14213D" />
            <stop offset="100%" stopColor="#3A413D" />
          </linearGradient>
        </defs>
        {/* main five-point star */}
        <path
          d="M16 8 L17.7 12.65 L22.66 12.84 L18.76 15.9 L20.11 20.66 L16 17.9 L11.89 20.66 L13.24 15.9 L9.34 12.84 L14.3 12.65 Z"
          fill="url(#ljStar)"
        />
        {/* sparkles */}
        <path d="M24.5 5 L25.15 7.1 L27.25 7.75 L25.15 8.4 L24.5 10.5 L23.85 8.4 L21.75 7.75 L23.85 7.1 Z" fill="#14213D" opacity=".85" />
        <path d="M8 20.5 L8.5 22 L10 22.5 L8.5 23 L8 24.5 L7.5 23 L6 22.5 L7.5 22 Z" fill="#14213D" opacity=".7" />
        <circle cx="26.5" cy="24" r="1.1" fill="#14213D" opacity=".6" />
      </svg>
    </span>
  );
}
