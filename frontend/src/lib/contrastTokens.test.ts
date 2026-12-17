import test from 'node:test';
import assert from 'node:assert/strict';

function linearizeChannel(channel8Bit: number): number {
  const srgb = channel8Bit / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (
    0.2126 * linearizeChannel(r) +
    0.7152 * linearizeChannel(g) +
    0.0722 * linearizeChannel(b)
  );
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test('Light theme design tokens meet WCAG AA contrast (>= 4.5:1) for text and primary CTAs', () => {
  const lightSurfacePairs: Array<[string, string, string]> = [
    ['--text-main on --bg-page', '#0f172a', '#f8fafc'],
    ['--text-muted on --bg-surface', '#475569', '#ffffff'],
    ['--text-subtle on --bg-subtle', '#475569', '#f1f5f9'],
    ['--brand-on-accent on --brand-accent', '#ffffff', '#0f766e'],
    ['--brand-text on --bg-surface', '#0f766e', '#ffffff'],
    ['--status-success-text on --status-success-bg', '#047857', '#ecfdf5'],
    ['--status-warning-text on --status-warning-bg', '#b45309', '#fffbeb'],
    ['--status-danger-text on --status-danger-bg', '#be123c', '#fff1f2'],
    ['--status-info-text on --status-info-bg', '#0369a1', '#f0f9ff'],
  ];

  for (const [label, fg, bg] of lightSurfacePairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `${label} contrast ${ratio.toFixed(2)} must be >= 4.5`);
  }
});

test('Dark theme design tokens meet WCAG AA contrast (>= 4.5:1) for text and primary CTAs', () => {
  const darkSurfacePairs: Array<[string, string, string]> = [
    ['--text-main on --bg-page', '#f8fafc', '#0b0f17'],
    ['--text-muted on --bg-surface', '#b0becf', '#111827'],
    ['--text-muted on --bg-subtle', '#b0becf', '#1e293b'],
    ['--text-subtle on --bg-surface', '#94a3b8', '#111827'],
    ['--text-subtle on --bg-subtle', '#94a3b8', '#1e293b'],
    ['--brand-on-accent on --brand-accent', '#042f2e', '#14b8a6'],
    ['--brand-text on --bg-surface', '#5eead4', '#111827'],
  ];

  for (const [label, fg, bg] of darkSurfacePairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `${label} contrast ${ratio.toFixed(2)} must be >= 4.5`);
  }
});
