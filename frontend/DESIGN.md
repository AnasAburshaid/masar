# Masar Design System (`frontend/`)

## 1. Visual Identity

Masar uses a focused **neutral workspace** (`slate`) paired with a **single primary brand accent (Teal)** and constrained semantic status colors.

- **Surfaces (Light / Dark)**:
  - `--bg-page`: `#f8fafc` / `#0b0f17`
  - `--bg-surface`: `#ffffff` / `#111827`
  - `--bg-subtle`: `#f1f5f9` / `#1e293b`
  - `--bg-elevated`: `#ffffff` / `#161f30`
- **Borders & Typography Ink (WCAG AA >= 4.5:1)**:
  - `--border-subtle`: `#e2e8f0` / `#1f2937`
  - `--border-strong`: `#cbd5e1` / `#334155`
  - `--text-main`: `#0f172a` / `#f8fafc`
  - `--text-muted`: `#475569` / `#b0becf`
  - `--text-subtle`: `#475569` / `#94a3b8`
- **Primary Brand Accent (Teal)**:
  - `--brand-accent`: `#0f766e` / `#14b8a6`
  - `--brand-hover`: `#115e59` / `#2dd4bf`
  - `--brand-soft`: `rgba(15, 118, 110, 0.10)` / `rgba(20, 184, 166, 0.14)`
  - `--brand-border`: `rgba(15, 118, 110, 0.28)` / `rgba(20, 184, 166, 0.32)`
  - `--brand-text`: `#0f766e` / `#5eead4`
  - `--brand-on-accent`: `#ffffff` / `#042f2e`
- **Semantic Status Tokens**:
  - `success` (`--status-success-*`): completed items and healthy progress.
  - `info` (`--status-info-*`): active progress and informational insights.
  - `warning` (`--status-warning-*`): due revisions and review attention.
  - `danger` (`--status-danger-*`): errors and destructive confirmations.

## 2. Typography, Spacing & Elevation

- **Typefaces**: `Geist` (`--font-geist-sans`) for UI & reading copy, `Geist Mono` (`--font-geist-mono`) for code & data telemetry. Use `tabular-nums` for percentages and counters.
- **Radii**: `--radius-sm` (`0.5rem`), `--radius-md` (`0.75rem`), `--radius-lg` (`1rem`).
- **Elevation Discipline**: Flat cards use `1px solid var(--border-subtle)` without drop shadows. `--shadow-popover` is reserved strictly for floating menus/popovers (`NotificationBell`, `QuickAiWidget`).

## 3. Core Primitives (`src/components/ui/`)

- `BrandMark` — Unified Masar mark + wordmark across public header and sidebar.
- `Button` / `LinkButton` — Variants: `primary`, `secondary`, `tertiary`, `ghost`, `danger`; sizes: `sm`, `md`, `icon`; loading spinner state (`isLoading`).
- `Badge` — Variants: `neutral`, `brand`, `success`, `warning`, `danger`, `info` (optional `dot` or `icon`).
- `Card` — Variants: `default`, `subtle`, `interactive`.
- `ProgressBar` — Accessible `progressbar` with `brand`, `success`, `info`, `warning`, `danger`, `neutral` tones.
- `EmptyState` — Consistent empty/onboarding callout structure.
- `StatTile` — Compact inline telemetry display with `tabular-nums`.
