'use client';

import React from 'react';
import { Check, ChevronRight, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme, type Theme } from '@/context/ThemeContext';
import { DropdownMenu, DropdownMenuItem } from '@/components/ui/DropdownMenu';
import { Tooltip } from '@/components/ui/Tooltip';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  return (
    <button
      onClick={toggleTheme}
      type="button"
      suppressHydrationWarning
      data-testid="theme-toggle"
      data-theme={resolvedTheme}
      className={`relative inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-[var(--radius-md)] text-[var(--text-muted)] hover:text-[var(--text-main)] bg-[var(--bg-subtle)] hover:bg-[var(--border-subtle)] border border-[var(--border-subtle)] transition-colors duration-[140ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-highlight)] cursor-pointer ${className}`.trim()}
      aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
      title={`Switch to ${isDark ? 'light' : 'dark'} mode`}
    >
      {isDark ? (
        <Sun
          data-testid="sun-icon"
          className="w-4 h-4 text-[var(--status-warning-dot)]"
          strokeWidth={1.9}
          aria-hidden="true"
        />
      ) : (
        <Moon
          data-testid="moon-icon"
          className="w-4 h-4 text-[var(--text-main)]"
          strokeWidth={1.9}
          aria-hidden="true"
        />
      )}
    </button>
  );
}

const THEME_OPTIONS: ReadonlyArray<{
  value: Theme;
  label: string;
  Icon: typeof Sun;
}> = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
];

export function AppearanceMenu({ collapsed = false }: { collapsed?: boolean }) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const CurrentIcon =
    theme === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;
  const activeLabel =
    theme === 'system' ? 'System' : theme === 'dark' ? 'Dark' : 'Light';

  const triggerButton = (
    <button
      type="button"
      suppressHydrationWarning
      aria-label={`Appearance: ${activeLabel}`}
      className={`w-full min-h-[40px] sm:min-h-[36px] flex items-center rounded-[var(--radius-md)] text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors duration-[140ms] cursor-pointer ${
        collapsed ? 'justify-center px-2' : 'justify-between px-2.5'
      }`}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <CurrentIcon className="w-4 h-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
        {!collapsed && <span className="truncate">Appearance</span>}
      </span>
      {!collapsed && (
        <span className="flex items-center gap-1 text-[12px] text-[var(--text-muted)] shrink-0">
          <span>{activeLabel}</span>
          <ChevronRight className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
        </span>
      )}
    </button>
  );

  return (
    <DropdownMenu
      label="Appearance theme"
      side="top"
      align="left"
      className="w-full"
      menuClassName={collapsed ? 'md:left-full md:bottom-0 md:ml-2' : 'w-full'}
      trigger={
        collapsed ? (
          <Tooltip content={`Appearance (${activeLabel})`} side="right">
            {triggerButton}
          </Tooltip>
        ) : (
          triggerButton
        )
      }
    >
      {THEME_OPTIONS.map(({ value, label, Icon }) => {
        const isSelected = theme === value;
        return (
          <DropdownMenuItem
            key={value}
            selected={isSelected}
            icon={<Icon className="w-3.5 h-3.5" strokeWidth={1.9} />}
            onClick={() => setTheme(value)}
          >
            <span className="flex items-center justify-between gap-2 w-full">
              <span>{label}</span>
              {isSelected && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            </span>
          </DropdownMenuItem>
        );
      })}
    </DropdownMenu>
  );
}
