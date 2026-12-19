'use client';

import React, { useId } from 'react';

const CONTROL_BASE =
  'w-full rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[14px] text-[var(--text-main)] placeholder:text-[var(--text-muted)] transition-[border-color,box-shadow] duration-[140ms] focus:outline-none focus:border-[var(--brand-accent)] focus:ring-2 focus:ring-[var(--brand-soft)] disabled:opacity-55 disabled:cursor-not-allowed';

const CONTROL_ERROR =
  'border-[var(--status-danger-dot)] focus:border-[var(--status-danger-dot)] focus:ring-[var(--status-danger-bg)]';

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  rightMeta?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function FormField({
  label,
  htmlFor,
  hint,
  error,
  required,
  rightMeta,
  className = '',
  children,
}: FormFieldProps) {
  return (
    <div className={`space-y-1.5 ${className}`.trim()}>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={htmlFor}
          className="block text-[13px] font-medium text-[var(--text-main)]"
        >
          {label}
          {required && (
            <span className="text-[var(--status-danger-text)] ml-0.5" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {rightMeta}
      </div>
      {children}
      {error ? (
        <p role="alert" className="text-[12px] text-[var(--status-danger-text)]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12px] text-[var(--text-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  leadingIcon?: React.ReactNode;
  trailingElement?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input(
    { hasError = false, leadingIcon, trailingElement, className = '', ...props },
    ref
  ) {
    const paddingClass = `${leadingIcon ? 'pl-9' : 'px-3'} ${
      trailingElement ? 'pr-11' : 'px-3'
    } h-10 sm:h-9 py-2`;

    return (
      <div className="relative">
        {leadingIcon && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] flex items-center"
          >
            {leadingIcon}
          </span>
        )}
        <input
          ref={ref}
          aria-invalid={hasError || undefined}
          className={`${CONTROL_BASE} ${paddingClass} ${
            hasError ? CONTROL_ERROR : ''
          } ${className}`.trim()}
          {...props}
        />
        {trailingElement && (
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center">
            {trailingElement}
          </div>
        )}
      </div>
    );
  }
);

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  function Select({ hasError = false, className = '', children, ...props }, ref) {
    return (
      <select
        ref={ref}
        aria-invalid={hasError || undefined}
        className={`${CONTROL_BASE} h-10 sm:h-9 px-3 py-1.5 ${
          hasError ? CONTROL_ERROR : ''
        } ${className}`.trim()}
        {...props}
      >
        {children}
      </select>
    );
  }
);

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea({ hasError = false, className = '', rows = 3, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        rows={rows}
        aria-invalid={hasError || undefined}
        className={`${CONTROL_BASE} px-3 py-2 resize-y ${
          hasError ? CONTROL_ERROR : ''
        } ${className}`.trim()}
        {...props}
      />
    );
  }
);

export function useFieldId(explicitId?: string): string {
  const generated = useId();
  return explicitId ?? generated;
}
