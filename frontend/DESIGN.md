# Masar Design System (`frontend/`)

## 1. Visual Identity

Masar uses a clean **Blue + Deep Navy + Cool Slate** productivity-platform palette built around restrained neutral surfaces, deep navy structural contrast, and focused blue accents.

- **Surfaces (Light / Dark)**:
  - `--bg-page`: `#F8FAFC` / `#0B1020`
  - `--bg-surface`: `#FFFFFF` / `#111827`
  - `--bg-subtle`: `#F1F5F9` / `#1E293B`
  - `--bg-elevated`: `#FFFFFF` / `#161F30`
- **Borders & Typography Ink (WCAG AA >= 4.5:1)**:
  - `--border-subtle`: `#E2E8F0` / `#334155`
  - `--border-strong`: `#CBD5E1` / `#475569`
  - `--text-main`: `#0F172A` / `#F8FAFC`
  - `--text-muted`: `#64748B` / `#94A3B8`
  - `--text-subtle`: `#64748B` / `#94A3B8`
  - `--text-on-subtle`: `#475569` / `#94A3B8`
- **Primary Brand Identity (Blue + Deep Navy)**:
  - `--brand-navy`: `#0F172A` / `#0B1020`
  - `--brand-accent`: `#2563EB` / `#2563EB`
  - `--brand-hover`: `#1D4ED8` / `#1D4ED8`
  - `--brand-highlight`: `#2563EB` / `#60A5FA`
  - `--brand-soft`: `rgba(37, 99, 235, 0.09)` / `rgba(96, 165, 250, 0.14)`
  - `--brand-border`: `rgba(37, 99, 235, 0.24)` / `rgba(96, 165, 250, 0.34)`
  - `--brand-text`: `#1D4ED8` / `#60A5FA`
  - `--brand-on-accent`: `#FFFFFF` / `#FFFFFF`
- **Semantic Status Tokens**:
  - `success` (`#16A34A`): completed items and healthy progress.
  - `info` (`#2563EB` / `#60A5FA`): active progress and informational insights.
  - `warning` (`#D97706`): due revisions and review attention.
  - `danger` (`#DC2626`): errors and destructive confirmations.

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
