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

test('Light theme Indigo + Slate design system tokens meet WCAG 2.2 AA contrast (>= 4.5:1)', () => {
  const lightSurfacePairs: Array<[string, string, string]> = [
    ['--text-main on --bg-page', '#181b25', '#f7f8fa'],
    ['--text-main on --bg-surface', '#181b25', '#ffffff'],
    ['--text-muted on --bg-page', '#666d7c', '#f7f8fa'],
    ['--text-muted on --bg-surface', '#666d7c', '#ffffff'],
    ['--text-on-subtle on --bg-subtle', '#4b5262', '#eff1f5'],
    ['--brand-on-accent on --brand-accent', '#ffffff', '#5145cd'],
    ['--brand-text on --bg-surface', '#5145cd', '#ffffff'],
    ['--brand-text on --bg-page', '#5145cd', '#f7f8fa'],
    ['--status-success-text on --status-success-bg', '#15803d', '#f0fdf4'],
    ['--status-warning-text on --status-warning-bg', '#b45309', '#fffbeb'],
    ['--status-danger-text on --status-danger-bg', '#b91c1c', '#fef2f2'],
    ['#ffffff on --status-danger-solid', '#ffffff', '#dc2626'],
  ];

  for (const [label, fg, bg] of lightSurfacePairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `${label} contrast ${ratio.toFixed(2)} must be >= 4.5`);
  }
});

test('Dark theme Obsidian + Indigo design system tokens meet WCAG 2.2 AA contrast (>= 4.5:1)', () => {
  const darkSurfacePairs: Array<[string, string, string]> = [
    ['--text-main on --bg-page', '#f3f4f6', '#0d0f14'],
    ['--text-main on --bg-surface', '#f3f4f6', '#13161e'],
    ['--text-muted on --bg-page', '#9aa2b1', '#0d0f14'],
    ['--text-muted on --bg-surface', '#9aa2b1', '#13161e'],
    ['--text-on-subtle on --bg-subtle', '#b6becb', '#1b202b'],
    ['--brand-on-accent on --brand-accent', '#ffffff', '#5145cd'],
    ['--brand-highlight on --bg-surface', '#818cf8', '#13161e'],
    ['--brand-text on --bg-subtle', '#a5b4fc', '#1b202b'],
    ['--status-success-text on --bg-surface', '#4ade80', '#13161e'],
    ['--status-warning-text on --bg-surface', '#fbbf24', '#13161e'],
    ['--status-danger-text on --bg-surface', '#f87171', '#13161e'],
  ];

  for (const [label, fg, bg] of darkSurfacePairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `${label} contrast ${ratio.toFixed(2)} must be >= 4.5`);
  }
});
