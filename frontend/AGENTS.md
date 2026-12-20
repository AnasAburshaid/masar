# AGENTS.md — Frontend Layer (`frontend/`)

## 1. Role and Purpose

The **Frontend Layer** provides the modern, responsive web application for Masar. Built with Next.js 16 (App Router with Turbopack), React 19, and Tailwind CSS v4, it delivers an intuitive user experience for tracking learning journeys, managing roadmap hierarchies (sections and topics), writing contextual notes, toggling topic mastery, and visualizing progress metrics in both Light and Dark themes.

---

## 2. Directory and Package Organization

```
frontend/
├── src/
│   ├── app/                    # Next.js 16 App Router pages and route handlers
│   │   ├── page.tsx            # Landing page (hero, interactive workspace preview, features, workflow)
│   │   ├── layout.tsx          # RootLayout (Inter & Geist Mono fonts, ThemeProvider, AuthProvider)
│   │   ├── globals.css         # Tailwind v4 import, @variant dark override, Indigo + Slate CSS tokens
│   │   ├── login/page.tsx      # Compact accessible Sign-in page using FormField/Input/Button primitives
│   │   ├── register/page.tsx   # Compact accessible Sign-up page with password checks and inline validation
│   │   └── (workspace)/        # Persistent authenticated workspace shell route group (URLs unchanged)
│   │       ├── layout.tsx      # Shared AppLayout persisted across workspace navigations
│   │       ├── dashboard/page.tsx  # Action-oriented learning dashboard using bulk /journeys/progress & parallel fetch
│   │       ├── profile/page.tsx    # Knowledge profile hub (overview, PDF export, document library, completeness, dynamic modals)
│   │       ├── journeys/
│   │       │   ├── page.tsx        # Learning Journeys workspace (bulk progress, search, status tabs, dynamic modals)
│   │       │   ├── [id]/page.tsx   # Learning Journey Detail workspace (tabs, parallel reorders, dynamic modals)
│   │       │   └── [id]/phases/[sectionId]/page.tsx # Topic Study & Phase Workspace (derived from getFullJourney)
│   │       ├── assessments/
│   │       │   ├── page.tsx        # Assessments hub (single-request /assessments/library overview, ListRows)
│   │       │   └── attempts/[attemptId]/page.tsx # Persistent post-submission score, StatTiles, tested-concept Badges
│   │       ├── revision/
│   │       │   └── page.tsx        # Revision Center (compact Due Queue ListRows, focused Flashcards/Quiz/History)
│   │       ├── topics/[topicId]/assessment/
│   │       │   └── page.tsx        # Dedicated topic MCQ configuration, focused quiz runner, retake & attempt links
│   │       └── chat/page.tsx       # AI Mentor Workspace inside automatic fullBleed AppLayout, memoized MarkdownRenderer, isolated elapsed timer, dynamic DocumentManagerModal
│   ├── components/             # Reusable UI components
│   │   ├── common/             # Header, Footer (public routes only), HealthWidget, ThemeToggle & AppearanceMenu
│   │   ├── layout/             # AppLayout (collapsible 232px/64px sidebar, mobile drawer, bottom utilities, QuickAiWidget drawer trigger)
│   │   ├── ui/                 # Standardized Masar primitives (Button, IconButton, LinkButton, Input, Select, Textarea, FormField, DropdownMenu, Dialog, ConfirmDialog, Drawer, Tabs, Tooltip, Table/ListRow, PageHeader, Skeleton, EmptyState, ErrorState, InlineAlert, Badge, BrandMark, Card, ProgressBar, StatTile)
│   │   ├── dashboard/          # Modular dashboard views (ContinueLearningCard, LearningProgressCard, UpNextQueueCard, RevisionOverviewCard, OtherJourneysSection, RecentActivityFeed)
│   │   ├── auth/               # ProtectedRoute (session guard and redirection)
│   │   ├── assessments/        # TopicAssessmentWorkspace (with ConfirmDialog leave guard), AssessmentResultView, & assessmentSummary helpers
│   │   ├── journeys/           # JourneyCatalogCard, JourneyCatalogModals, JourneyOverviewHero, JourneyPhaseCard, LearningModuleWorkspace, ProjectWorkspace, TopicNotesPanel, EditJourneyModal, EditPhaseModal, EditLearningItemModal
│   │   ├── profile/            # ProfileHubNav (horizontal underline tabs + More categories dropdown), ProfileOverviewPanel (display name header + compact readiness rows), ProfileActivityPanel, ProfileDocumentsPanel (table + upload dropzone), ProfileDocumentDetailModal, ProfileDocumentDeleteModal, ProfileReviewBanner, ProfileSectionList (Skills Table, chronological Experience/Education, project cards, Filter DropdownMenu), ProfileSourceBadge, ProfileItemModal, ProfileItemDetailModal (right-side Drawer), ProfileDeleteConfirmModal, ProfileExtractModal
│   │   ├── notifications/      # NotificationBell popover for unread due-revision alerts & mark-read actions
│   │   ├── revision/           # RevisionCenterView, RevisionSessionWorkspace, FlashcardDeck, RevisionQuizRunner, RevisionHistoryList
│   │   └── chat/               # MarkdownRenderer, ActionProposalCard (collapsed phases & outcome summary), PlanningQuizCard, DocumentManagerModal (Drawer), QuickAiWidget
│   ├── lib/                    # Shared pure frontend helpers & validators (workspaceRoutes.ts, journeyEditHelpers.ts, profileHubHelpers.ts, etc.)
│   ├── context/                # Global React context providers
│   │   ├── AuthContext.tsx     # Session state, JWT token storage, login/logout actions
│   │   └── ThemeContext.tsx    # Light/Dark/System theme management with persistence
│   ├── services/api/           # Type-safe API client layer
│   │   ├── client.ts           # ApiClient fetch wrapper (Bearer token injection, error mapping, JSON and binary getBlob)
│   │   ├── errors.ts           # ApiError class with HTTP status and insufficient_topic_context code helpers
│   │   ├── auth.ts             # Auth endpoints (/auth/login, /auth/register, /auth/me)
│   │   ├── journeys.ts         # /journeys CRUD
│   │   ├── sections.ts         # /sections CRUD
│   │   ├── topics.ts           # /topics CRUD and status toggles (/complete, /pending)
│   │   ├── objectives.ts       # /topics/{id}/objectives & /objectives/{id}/toggle CRUD
│   │   ├── requirements.ts     # /topics/{id}/requirements & /requirements/{id}/toggle CRUD
│   │   ├── notes.ts            # /notes CRUD
│   │   ├── conversations.ts    # /conversations CRUD and message submission
│   │   ├── documents.ts        # /documents CRUD, uploads, and AI summarization
│   │   ├── profile.ts          # /profile (getProfile, updateBio, addItem, confirmItem, deleteItem, extract, exportPdf)
│   │   ├── recommendations.ts  # /recommendations (getRecommendations, improveJourney)
│   │   ├── actions.ts          # /conversations/{id}/proposals (list, get, approve, reject)
│   │   ├── assessments.ts      # /topics/{id}/assessments, /assessments/library enriched overview, & /assessments/{id}/attempts lifecycle
│   │   ├── notifications.ts    # /notifications, /unread-count, /{id}/read, /read-all
│   │   ├── revision.ts         # /revision/due, flashcards, quiz, sessions (/start, /rate, /quiz/submit, /complete), & history
│   │   ├── progress.ts         # /journeys/{id}/progress & dashboard metrics aggregator
│   │   └── health.ts           # /health and root status
│   ├── types/                  # TypeScript interfaces (matching backend Pydantic schemas)
│   │   ├── action.ts
│   │   ├── assessment.ts
│   │   ├── auth.ts
│   │   ├── conversation.ts
│   │   ├── document.ts
│   │   ├── health.ts
│   │   ├── journey.ts
│   │   ├── notification.ts
│   │   ├── profile.ts
│   │   ├── progress.ts
│   │   ├── recommendation.ts
│   │   └── revision.ts
│   └── config/env.ts           # Centralized environment variables (NEXT_PUBLIC_API_URL)
├── package.json                # Project dependencies and npm scripts
├── DESIGN.md                   # Standardized Masar Design System tokens & primitives reference
├── tsconfig.json               # TypeScript compiler configuration
└── AGENTS.md                   # This specification file
```

---

## 3. Architectural Rules & Constraints

1. **Backend as Single Source of Truth:**
   - The frontend must never invent independent business rules or override backend progress calculations.
   - Validation rules, ownership checks, and status transitions are governed by the FastAPI backend.
2. **Strict Inward Dependency (Services First):**
   - UI pages and components must **never** make direct `fetch()` calls. All backend communications must go through the typed API service layer in `src/services/api/`.
3. **Strict Typing & Type Parity:**
   - All API payloads, query parameters, and responses must use explicit TypeScript interfaces located in `src/types/` that mirror backend Pydantic schemas.
4. **Dual-Theme Integrity (Light & Dark Mode):**
   - All components must provide high-contrast, visually pleasing styling for both Light and Dark modes.
   - Never hardcode static dark colors (`bg-slate-950`, `text-slate-100`) without corresponding light mode variants or CSS token variables.
5. **React 19 & Turbopack Concurrency Rules:**
   - **No synchronous `setState` in `useEffect`:** Avoid triggering `react-hooks/set-state-in-effect`. Use async IIFEs, promise callbacks, or `queueMicrotask` when initializing state in effects.
   - **Dynamic Route Params:** In Next.js 15/16 App Router, `params` is a Promise (`params: Promise<{ id: string }>`). Unwrapping via `use(params)` must be enclosed within a `<Suspense>` boundary to enable partial prerendering.
6. **Zero Bloat & Minimal Dependencies:**
   - Avoid bloated UI component libraries. Use utility-first Tailwind CSS v4 and native accessible HTML/React primitives.

---

## 4. Implementation Approach & Design Patterns

- **Typed HTTP Client Pattern (`ApiClient`):**
  - Centralizes request URL construction, Bearer token attachment from `sessionStorage`, HTTP method execution, structured `ApiError` transformation, in-flight GET request deduplication, per-token-isolated short-lived TTL caching with automatic mutation invalidation (`clearCache()` on login/logout), and configurable `forceRefresh` / `cacheTtlMs` options.
- **Persistent Workspace Shell & Code Splitting:**
  - `(workspace)/layout.tsx` keeps `ProtectedRoute` and `AppLayout` mounted across workspace transitions; closed-by-default drawers/modals (`QuickAiWidget`, `DocumentManagerModal`, Journey & Profile modals) load lazily via `next/dynamic(..., { ssr: false })`, and `next.config.ts` enables `optimizePackageImports: ['lucide-react']`.
- **Client-Side Auth Guard (`ProtectedRoute`):**
  - Wraps authenticated routes (`/dashboard`, `/journeys`, etc.) to prevent unauthenticated access and cascading renders during session verification.
- **Micro-Interactions & Optimistic Feedback:**
  - Topic completion status toggles provide immediate visual feedback while asynchronously synchronizing state with the backend.
- **Mobile-First Responsive Layout:**
  - Uses Tailwind breakpoints (`sm:`, `md:`, `lg:`) to deliver optimal layouts from mobile drawer navigation to full split-screen desktop experiences.

---

## 5. Tools & Technologies

- **Next.js 16.4+:** React framework with App Router, Turbopack, and Partial Prerendering.
- **React 19.3+:** Modern component runtime with `use()`, `Suspense`, and strict concurrency guards.
- **Tailwind CSS v4:** Zero-configuration CSS engine with custom selector variant `@variant dark (&:where(.dark, .dark *, [data-theme="dark"], [data-theme="dark"] *));`.
- **Lucide Icons (`lucide-react`):** Standardized vector icon system across shell navigation and shared UI primitives.
- **Node.js Test Runner (`tsx --test`):** Automated unit tests for API services and progress aggregators.
- **ESLint 9:** Code quality enforcement using `eslint-config-next`.

---

## 6. Maintenance & Evolution Mandate

Whenever new pages, components, or API integrations are introduced:
- Create corresponding type definitions under `src/types/`.
- Add typed service methods under `src/services/api/`.
- Verify responsive layout and both Light/Dark themes.
- Run `npm test`, `npm run lint`, and `npm run build` before submitting PRs.
- **Update this `AGENTS.md` file** whenever UI patterns, libraries, or routing paradigms evolve.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
