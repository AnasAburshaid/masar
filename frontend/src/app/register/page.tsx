'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Compass, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/services/api/errors';
import { Button, FormField, InlineAlert, Input } from '@/components/ui';

export default function RegisterPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { register, login } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password || !confirmPassword) {
      setErrorMessage('Please fill in all required fields.');
      return;
    }

    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please re-enter.');
      return;
    }

    setIsLoading(true);
    try {
      await register({ email: email.trim(), password });
      await login({ email: email.trim(), password });
      router.push('/dashboard');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMessage(err.userMessage);
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'Registration failed. Please try again.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const isPasswordLongEnough = password.length >= 8;
  const doPasswordsMatch =
    password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;
  const showConfirmMismatch = confirmPassword.length > 0 && !doPasswordsMatch;

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12 sm:px-6 bg-[var(--bg-page)]">
      <div className="w-full max-w-[380px] space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <Link
            href="/"
            aria-label="Masar home"
            className="w-10 h-10 rounded-[var(--radius-md)] bg-[var(--brand-accent)] text-[var(--brand-on-accent)] flex items-center justify-center transition-transform duration-150 hover:scale-[1.03]"
          >
            <Compass className="w-5 h-5" strokeWidth={2} aria-hidden="true" />
          </Link>
          <div className="space-y-1">
            <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-[var(--text-main)]">
              Create your Masar account
            </h1>
            <p className="text-[13px] text-[var(--text-muted)]">
              Start tracking roadmaps, assessments, and recall
            </p>
          </div>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          {errorMessage && (
            <InlineAlert variant="error" message={errorMessage} />
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <FormField label="Email" htmlFor="email" required>
              <Input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={isLoading}
              />
            </FormField>

            <FormField label="Password" htmlFor="password" required>
              <Input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                disabled={isLoading}
                trailingElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                }
              />
              <div className="flex items-center gap-1.5 text-[12px] pt-0.5">
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    isPasswordLongEnough
                      ? 'bg-[var(--status-success-dot)]'
                      : 'bg-[var(--border-strong)]'
                  }`}
                />
                <span
                  className={
                    isPasswordLongEnough
                      ? 'text-[var(--status-success-text)]'
                      : 'text-[var(--text-muted)]'
                  }
                >
                  At least 8 characters
                </span>
              </div>
            </FormField>

            <FormField
              label="Confirm password"
              htmlFor="confirmPassword"
              required
              error={showConfirmMismatch ? 'Passwords do not match' : null}
            >
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                disabled={isLoading}
                hasError={showConfirmMismatch}
              />
              {doPasswordsMatch && (
                <p className="text-[12px] text-[var(--status-success-text)] pt-0.5">
                  Passwords match
                </p>
              )}
            </FormField>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isLoading}
              className="w-full"
            >
              {isLoading ? 'Creating account...' : 'Create account'}
            </Button>
          </form>
        </div>

        <p className="text-center text-[13px] text-[var(--text-muted)]">
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-medium text-[var(--brand-text)] hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
