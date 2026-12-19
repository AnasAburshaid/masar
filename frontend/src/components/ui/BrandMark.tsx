'use client';

import React from 'react';
import Link from 'next/link';
import { Compass } from 'lucide-react';

interface BrandMarkProps {
  href?: string;
  size?: 'sm' | 'md';
  showWordmark?: boolean;
}

export function BrandMark({
  href = '/',
  size = 'md',
  showWordmark = true,
}: BrandMarkProps) {
  const iconBoxSize = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const iconSize = size === 'sm' ? 'w-4 h-4' : 'w-[18px] h-[18px]';
  const textSize = size === 'sm' ? 'text-[14px]' : 'text-[15px]';

  return (
    <Link
      href={href}
      aria-label={showWordmark ? undefined : 'Masar'}
      className="inline-flex items-center gap-2.5 group rounded-[var(--radius-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-highlight)] shrink-0"
    >
      <span
        className={`${iconBoxSize} rounded-[var(--radius-md)] bg-[var(--brand-accent)] text-[var(--brand-on-accent)] flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-[1.03]`}
      >
        <Compass className={iconSize} strokeWidth={2} aria-hidden="true" />
      </span>
      {showWordmark && (
        <span
          className={`${textSize} font-semibold tracking-[-0.02em] text-[var(--text-main)]`}
        >
          Masar
        </span>
      )}
    </Link>
  );
}
