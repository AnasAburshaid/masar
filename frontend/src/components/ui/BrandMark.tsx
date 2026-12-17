'use client';

import React from 'react';
import Link from 'next/link';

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
  const iconSize = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  const textSize = size === 'sm' ? 'text-sm' : 'text-base';

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-accent)]"
    >
      <span
        className={`${iconBoxSize} rounded-lg bg-[var(--brand-accent)] text-[var(--brand-on-accent)] flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-[1.03]`}
      >
        <svg
          className={iconSize}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2.4}
            d="M13 10V3L4 14h7v7l9-11h-7z"
          />
        </svg>
      </span>
      {showWordmark && (
        <span
          className={`${textSize} font-bold tracking-tight text-[var(--text-main)]`}
        >
          Masar
        </span>
      )}
    </Link>
  );
}
