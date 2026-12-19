# Masar Design System (`frontend/`)

Refer to [`docs/design-system.md`](../docs/design-system.md) for the full design system specification.

## 1. Core Identity (Linear-Inspired Indigo + Slate)

- **Light Mode (`globals.css`):** Background `#F7F8FA`, Surface `#FFFFFF`, Subtle `#EFF1F5`, Border `#E2E5EB`, Primary Text `#181B25`, Secondary Text `#666D7C`, Primary Accent `#5145CD`.
- **Dark Mode (`globals.css`):** Background `#0D0F14`, Surface `#13161E`, Subtle `#1B202B`, Elevated `#181C26`, Border `#262B38`, Primary Text `#F3F4F6`, Secondary Text `#9AA2B1`, Accent `#5145CD` / Highlight `#818CF8`.
- **Semantic Colors:** Success `#15803D` (`#4ADE80` dark), Warning `#B45309` (`#FBBF24` dark), Error `#DC2626` / `#B91C1C` (`#F87171` dark).

## 2. Typography, Shell & Primitives

- **Fonts:** `Inter` (`--font-inter`) for UI & reading prose, `Geist Mono` (`--font-geist-mono`) for code & `tabular-nums` data.
- **Application Shell (`src/components/layout/AppLayout.tsx`):** `232px` desktop sidebar (`64px` collapsed with tooltips), mobile drawer, grouped `Workspace` / `Personal learning` navigation, bottom `Notifications` + `Appearance` (`Light`/`Dark`/`System`) + `Account` menu, and slide-over `QuickAiWidget` (`Drawer`).
- **UI Primitives (`src/components/ui/`):** `Button` / `IconButton` / `LinkButton`, `FormField` / `Input` / `Select` / `Textarea`, `DropdownMenu`, `Dialog` / `ConfirmDialog`, `Drawer`, `Tabs`, `Badge`, `ProgressBar`, `Tooltip`, `Table` / `ListRow`, `PageHeader`, `Skeleton`, `EmptyState`, `ErrorState`, `InlineAlert`, `Card`, `BrandMark`, `StatTile`.
