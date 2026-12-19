'use client';

import React, { useEffect, useRef, useState } from 'react';

interface DropdownMenuProps {
  trigger: React.ReactNode;
  align?: 'left' | 'right';
  side?: 'bottom' | 'top';
  label: string;
  children: React.ReactNode;
  className?: string;
  menuClassName?: string;
}

export function DropdownMenu({
  trigger,
  align = 'right',
  side = 'bottom',
  label,
  children,
  className = '',
  menuClassName = '',
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        return;
      }
      if (!menuRef.current) return;
      const items = Array.from(
        menuRef.current.querySelectorAll<HTMLButtonElement | HTMLAnchorElement>(
          '[role="menuitem"]:not([disabled])'
        )
      );
      if (items.length === 0) return;
      const idx = items.indexOf(
        document.activeElement as HTMLButtonElement | HTMLAnchorElement
      );
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        items[(idx + 1) % items.length]?.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (event.key === 'Home') {
        event.preventDefault();
        items[0]?.focus();
      } else if (event.key === 'End') {
        event.preventDefault();
        items[items.length - 1]?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const positionClass = `${side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} ${
    align === 'left' ? 'left-0' : 'right-0'
  }`;

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`.trim()}>
      <div
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={className.includes('w-full') ? 'flex w-full' : 'inline-flex'}
      >
        {trigger}
      </div>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          onClick={() => setOpen(false)}
          className={`absolute z-50 min-w-[184px] p-1 rounded-[var(--radius-lg)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] shadow-[var(--shadow-popover)] ${positionClass} ${menuClassName}`.trim()}
        >
          {children}
        </div>
      )}
    </div>
  );
}

interface DropdownMenuItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: React.ReactNode;
  danger?: boolean;
  selected?: boolean;
}

export function DropdownMenuItem({
  icon,
  danger = false,
  selected = false,
  className = '',
  children,
  ...props
}: DropdownMenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      className={`w-full flex items-center gap-2 px-2.5 py-2 sm:py-1.5 rounded-[var(--radius-sm)] text-[13px] text-left transition-colors duration-[120ms] cursor-pointer disabled:opacity-50 ${
        danger
          ? 'text-[var(--status-danger-text)] hover:bg-[var(--status-danger-bg)]'
          : selected
            ? 'bg-[var(--brand-soft)] text-[var(--brand-text)] font-medium'
            : 'text-[var(--text-main)] hover:bg-[var(--bg-subtle)]'
      } ${className}`.trim()}
      {...props}
    >
      {icon && (
        <span className="shrink-0 opacity-85" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="flex-1 truncate">{children}</span>
    </button>
  );
}

export function DropdownMenuSeparator() {
  return <div role="separator" className="my-1 h-px bg-[var(--border-subtle)]" />;
}
