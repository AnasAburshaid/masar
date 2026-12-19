# Masar Design System & Application Shell

> **Source of Truth:** `frontend/src/app/globals.css`, `frontend/src/app/layout.tsx`, `frontend/src/components/ui/`, and `frontend/src/components/layout/AppLayout.tsx`.

---

## 1. Visual Identity & Design Principles

Masar adopts a Linear-inspired, high-contrast developer productivity aesthetic focused on structural precision, restrained neutral surfaces, crisp hairline borders, and disciplined Indigo emphasis.

- **Operate-Mode Clarity:** Interfaces prioritize rapid scanability, predictable controls, and minimal chrome over ornamental decoration.
- **No Unnecessary Chrome:** Avoid decorative gradients, glassmorphism, drop shadows on flat cards, multi-colored competing accents, and excessive nested cards.
- **Whitespace & Dividers First:** Use alignment, spacing, typography weight, and `1px solid var(--border-subtle)` dividers before wrapping content in cards.
- **WCAG 2.2 AA Compliance:** All surface/ink token combinations maintain at least a `4.5:1` contrast ratio for body text and `>= 3:1` for UI focus indicators (verified automatically by `frontend/src/lib/contrastTokens.test.ts`).

---

## 2. Color Tokens (`globals.css`)

### Light Theme

| Token | Hex / Value | Usage |
| :--- | :--- | :--- |
| `--bg-page` | `#F7F8FA` | Primary workspace canvas background |
| `--bg-surface` | `#FFFFFF` | Sidebar, cards, form containers, tables |
| `--bg-subtle` | `#EFF1F5` | Hover backgrounds, tab rails, secondary chips |
| `--bg-elevated` | `#FFFFFF` | Menus, popovers, dialogs, drawers |
| `--border-subtle` | `#E2E5EB` | Standard hairline dividers and borders |
| `--border-strong` | `#CDD2DC` | Emphasized input/hover borders |
| `--text-main` | `#181B25` | Headings, active copy, primary labels |
| `--text-muted` | `#666D7C` | Secondary descriptions, metadata |
| `--text-on-subtle` | `#4B5262` | Body/tag copy over subtle backgrounds |
| `--brand-accent` | `#5145CD` | Primary CTA fills, active switches |
| `--brand-hover` | `#4338CA` | Primary CTA hover fill |
| `--brand-highlight` | `#5145CD` | Active nav icons, progress fill, focus rings |
| `--brand-soft` | `rgba(81, 69, 205, 0.08)` | Active nav pill, subtle selected row |
| `--brand-border` | `rgba(81, 69, 205, 0.24)` | Active badge/selection border |
| `--brand-text` | `#5145CD` | Brand links and active nav labels |

### Dark Theme (`.dark` / `[data-theme="dark"]`)

| Token | Hex / Value | Usage |
| :--- | :--- | :--- |
| `--bg-page` | `#0D0F14` | Primary dark workspace canvas |
| `--bg-surface` | `#13161E` | Sidebar, cards, tables |
| `--bg-subtle` | `#1B202B` | Secondary subtle surfaces and hover rows |
| `--bg-elevated` | `#181C26` | Floating menus, dialogs, drawers |
| `--border-subtle` | `#262B38` | Standard hairline dark borders |
| `--border-strong` | `#373F52` | Interactive control hover borders |
| `--text-main` | `#F3F4F6` | Primary readable text |
| `--text-muted` | `#9AA2B1` | Secondary metadata and labels |
| `--text-on-subtle` | `#B6BECB` | Labels inside subtle surfaces |
| `--brand-accent` | `#5145CD` | Primary CTA button fill (`#FFFFFF` ink) |
| `--brand-hover` | `#6358E1` | Primary CTA hover fill |
| `--brand-highlight` | `#818CF8` | Active icons, progress bars, focus rings |
| `--brand-soft` | `rgba(129, 140, 248, 0.14)` | Selected row / active nav background |
| `--brand-text` | `#A5B4FC` | High-contrast indigo text links |

### Semantic Status Colors

- **Success (`#15803D` light / `#4ADE80` dark):** Reserved strictly for completed topics/journeys, passed assessments, and verified success states.
- **Warning (`#B45309` light / `#FBBF24` dark):** Due revision counts and review attention notices.
- **Danger (`#DC2626` dot/solid, `#B91C1C` text on tint / `#F87171` dark):** Validation errors, API alerts, and destructive confirmation controls.

---

## 3. Typography, Spacing, Radii & Motion

- **Typefaces (`layout.tsx`):** `Inter` (`--font-inter`) for all UI, headings, and reading copy; `Geist Mono` (`--font-geist-mono`) for code blocks and numeric telemetry (`tabular-nums`).
- **Type Scale:**
  - Page titles: `28–32px` (`text-[28px] sm:text-[30px] font-semibold tracking-[-0.025em]`)
  - Section titles: `18–20px` (`text-[18px] sm:text-[20px] font-semibold tracking-[-0.015em]`)
  - Reading content: `16px` (`text-[16px] leading-[1.6]`)
  - Standard interface text: `14px` (`text-[14px] leading-[1.5]`)
  - Metadata & captions: `12–13px` (`text-[12px]`–`text-[13px]`)
- **Spacing Scale (`globals.css`):** `4, 8, 12, 16, 24, 32, 48px` (`--space-1` through `--space-12`).
  - Desktop workspace padding: `24–32px` (`p-6 lg:p-8`)
  - Mobile workspace padding: `16px` (`p-4`)
- **Radii:** `--radius-sm` (`6px`), `--radius-md` (`8px`), `--radius-lg` (`12px`).
- **Icons:** Consistent `lucide-react` strokes (`strokeWidth={1.8}`–`2.0`).
- **Motion & Elevation:** Purposeful `120–200ms` transitions (`cubic-bezier(0.22, 1, 0.36, 1)`) respecting `prefers-reduced-motion: reduce`. Drop shadows (`--shadow-popover`) are restricted to floating dropdowns, dialogs, drawers, and popovers.

---

## 4. Global Application Shell (`AppLayout.tsx`)

- **Desktop Sidebar:** `232px` expanded (`w-[232px]`) and `64px` collapsed (`w-16`), toggled by a top header button persisted in `localStorage` (`masar_sidebar_collapsed`). Collapsed icons expose accessible `Tooltip` labels on hover/focus.
- **Mobile Navigation:** `56px` slim top bar with menu toggle, current route label, Quick Ask trigger, and Notification bell, opening a slide-over `232px` left drawer on `<768px`.
- **Single Active Destination:** `getActiveNavDestination(pathname)` in `src/lib/workspaceRoutes.ts` guarantees exactly one highlighted sidebar destination across nested routes (`/journeys/[id]`, `/assessments/attempts/[id]`, `/topics/[topicId]/assessment`).
- **Logical Navigation Structure:**
  - **Workspace:** `Dashboard`, `Journeys`, `Assessments`, `Revision Center` (with live due count badge).
  - **Personal learning:** `AI Mentor`, `Knowledge Profile`, and **Quick Ask** (`Ctrl/Cmd+K`).
  - **Bottom Account & Utilities:** `Notifications` (`NotificationBell`), `Appearance` (`Light` / `Dark` / `System` menu in `ThemeToggle.tsx`), and `Account menu` (`Knowledge Profile` + `Sign out`).
- **Non-blocking Quick Ask Drawer:** Quick Ask renders inside a slide-over right `Drawer` triggered from the sidebar, mobile top bar, or `Ctrl/Cmd+K` shortcut instead of floating over page controls or chat composers.

---

## 5. Standardized UI Primitives (`frontend/src/components/ui/`)

| Component | Exported Primitives | Purpose |
| :--- | :--- | :--- |
| `Button.tsx` | `Button`, `IconButton`, `LinkButton`, `buttonClasses` | `primary`, `secondary`, `tertiary`, `ghost`, `danger` variants (`36–40px` desktop, `44px` mobile touch target) |
| `Input.tsx` | `FormField`, `Input`, `Select`, `Textarea` | Standardized controls with inline error messaging and focus rings |
| `DropdownMenu.tsx` | `DropdownMenu`, `DropdownMenuItem`, `DropdownMenuSeparator` | Keyboard-navigable (`ArrowUp`/`ArrowDown`/`Escape`) contextual menus |
| `Dialog.tsx` | `Dialog`, `ConfirmDialog` | Accessible modal & destructive confirmation dialogs |
| `Drawer.tsx` | `Drawer` | Left/right slide-over sheets (`QuickAiWidget` & mobile/detail drawers) |
| `Tabs.tsx` | `Tabs` | WAI-ARIA `tablist` supporting `segmented` and `underline` styles |
| `Badge.tsx` | `Badge` | Status & metadata chips (`neutral`, `brand`, `success`, `warning`, `danger`, `info`) |
| `ProgressBar.tsx` | `ProgressBar` | Accessible linear `progressbar` with semantic tones |
| `Tooltip.tsx` | `Tooltip` | Accessible hover/focus label tooltip for compact controls |
| `DataTable.tsx` | `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHeadCell`, `TableCell`, `ListRow` | Bordered data tables and divider-separated list rows |
| `PageHeader.tsx` | `PageHeader` | Unified workspace header (`28–30px` H1, subtitle, action slot) |
| `Skeleton.tsx` | `Skeleton`, `SkeletonRow`, `SkeletonCard` | Structural loading placeholders |
| `EmptyState.tsx` / `States.tsx` | `EmptyState`, `ErrorState`, `InlineAlert` | Consistent empty onboarding, retryable error states, and inline feedback |
| `BrandMark.tsx` / `Card.tsx` / `StatTile.tsx` | `BrandMark`, `Card`, `StatTile` | Brand mark, hairline surface containers, tabular metric tiles |
