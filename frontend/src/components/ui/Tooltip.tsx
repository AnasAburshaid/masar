'use client';

import React, { useId, useState } from 'react';

interface TooltipProps {
  content: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
}

const SIDE_CLASSES: Record<'top' | 'right' | 'bottom' | 'left', string> = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-1.5',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-1.5',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
};

export function Tooltip({
  content,
  side = 'top',
  disabled = false,
  children,
  className = '',
}: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const id = useId();

  if (disabled) {
    return <>{children}</>;
  }

  return (
    <div
      className={`relative inline-flex ${className}`.trim()}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
      aria-describedby={visible ? id : undefined}
    >
      {children}
      {visible && (
        <span
          id={id}
          role="tooltip"
          className={`pointer-events-none fixed md:absolute z-[70] hidden md:inline-flex items-center px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--text-main)] text-[var(--bg-surface)] text-[12px] font-medium whitespace-nowrap shadow-[var(--shadow-popover)] ${SIDE_CLASSES[side]}`}
        >
          {content}
        </span>
      )}
    </div>
  );
}
