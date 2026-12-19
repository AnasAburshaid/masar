'use client';

import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { Button } from './Button';

export type FeedbackVariant = 'error' | 'success' | 'warning' | 'info';

const ALERT_CLASSES: Record<FeedbackVariant, string> = {
  error:
    'bg-[var(--status-danger-bg)] border-[var(--status-danger-border)] text-[var(--status-danger-text)]',
  success:
    'bg-[var(--status-success-bg)] border-[var(--status-success-border)] text-[var(--status-success-text)]',
  warning:
    'bg-[var(--status-warning-bg)] border-[var(--status-warning-border)] text-[var(--status-warning-text)]',
  info: 'bg-[var(--status-info-bg)] border-[var(--status-info-border)] text-[var(--status-info-text)]',
};

function FeedbackIcon({ variant }: { variant: FeedbackVariant }) {
  const cls = 'w-4 h-4 shrink-0 mt-0.5';
  switch (variant) {
    case 'success':
      return <CheckCircle2 className={cls} aria-hidden="true" />;
    case 'warning':
      return <AlertTriangle className={cls} aria-hidden="true" />;
    case 'info':
      return <Info className={cls} aria-hidden="true" />;
    case 'error':
    default:
      return <AlertCircle className={cls} aria-hidden="true" />;
  }
}

interface InlineAlertProps {
  variant?: FeedbackVariant;
  title?: string;
  message: string;
  action?: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}

export function InlineAlert({
  variant = 'info',
  title,
  message,
  action,
  onDismiss,
  className = '',
}: InlineAlertProps) {
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`rounded-[var(--radius-md)] border px-3.5 py-2.5 text-[13px] flex items-start justify-between gap-3 ${ALERT_CLASSES[variant]} ${className}`.trim()}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <FeedbackIcon variant={variant} />
        <div className="min-w-0 space-y-0.5 leading-snug">
          {title && <p className="font-semibold">{title}</p>}
          <p>{message}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {action}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss message"
            className="p-1 rounded-[var(--radius-sm)] opacity-75 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = 'Unable to load this view',
  message,
  onRetry,
  retryLabel = 'Try again',
  className = '',
}: ErrorStateProps) {
  return (
    <section
      role="alert"
      className={`rounded-[var(--radius-lg)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)]/70 p-6 text-center space-y-3 ${className}`.trim()}
    >
      <div className="mx-auto w-9 h-9 rounded-[var(--radius-md)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)] border border-[var(--status-danger-border)] flex items-center justify-center">
        <AlertCircle className="w-4 h-4" aria-hidden="true" />
      </div>
      <h2 className="text-[16px] font-semibold text-[var(--text-main)]">{title}</h2>
      <p className="text-[13px] text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
        {message}
      </p>
      {onRetry && (
        <div className="pt-1">
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      )}
    </section>
  );
}
