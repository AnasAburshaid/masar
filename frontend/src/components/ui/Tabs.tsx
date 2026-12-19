'use client';

import React, { useRef } from 'react';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

interface TabsProps<T extends string = string> {
  items: ReadonlyArray<TabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  variant?: 'segmented' | 'underline';
  className?: string;
}

export function Tabs<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  variant = 'segmented',
  className = '',
}: TabsProps<T>) {
  const listRef = useRef<HTMLDivElement | null>(null);

  const handleKeyDown = (event: React.KeyboardEvent, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;

    if (nextIndex === null) return;
    event.preventDefault();
    const nextItem = items[nextIndex];
    if (!nextItem) return;
    onChange(nextItem.id);
    const tabs = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[nextIndex]?.focus();
  };

  if (variant === 'underline') {
    return (
      <div
        ref={listRef}
        role="tablist"
        aria-label={ariaLabel}
        className={`flex items-center gap-4 border-b border-[var(--border-subtle)] overflow-x-auto ${className}`.trim()}
      >
        {items.map((item, idx) => {
          const active = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`relative py-2.5 text-[13px] whitespace-nowrap border-b-2 transition-colors duration-[140ms] cursor-pointer flex items-center gap-1.5 ${
                active
                  ? 'border-[var(--brand-accent)] text-[var(--text-main)] font-semibold'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)] font-medium'
              }`}
            >
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-1 p-1 rounded-[var(--radius-md)] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] ${className}`.trim()}
    >
      {items.map((item, idx) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`px-2.5 py-1 rounded-[var(--radius-sm)] text-[13px] whitespace-nowrap transition-colors duration-[140ms] cursor-pointer flex items-center gap-1.5 ${
              active
                ? 'bg-[var(--bg-surface)] text-[var(--text-main)] font-medium border border-[var(--border-subtle)]'
                : 'border border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
