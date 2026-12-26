<div align="center">

# Masar

**AI-Powered Developer Learning & Roadmap Platform**

Structured technical roadmaps, verified knowledge profiling, grounded AI mentoring, MCQ assessments, and adaptive FSRS-4.5 spaced repetition — built with Clean Architecture.

[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)](pyproject.toml)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.100%2B-009688?logo=fastapi&logoColor=white)](masar/presentation/api/app.py)
[![Next.js 16](https://img.shields.io/badge/Next.js-16.4-000000?logo=nextdotjs&logoColor=white)](frontend/package.json)
[![React 19](https://img.shields.io/badge/React-19.3-149ECA?logo=react&logoColor=white)](frontend/package.json)
[![TypeScript 5](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](frontend/package.json)
[![SQLAlchemy 2.0](https://img.shields.io/badge/SQLAlchemy-2.0-D71F00?logo=sqlalchemy&logoColor=white)](pyproject.toml)
[![mypy strict](https://img.shields.io/badge/mypy-strict-2A6DB2)](pyproject.toml)

[Preview](#workspace-preview) · [Why Masar?](#why-masar) · [Core Features](#core-features) · [Architecture](#system-architecture) · [Getting Started](#getting-started) · [AI Integration](#ai-integration)

</div>

---

## Overview

**Masar** (*Developer Learning Tracker*) is an AI-powered learning management platform designed to help software engineers and technical learners move from collecting scattered tutorials to executing structured, measurable learning plans.

It brings together hierarchical learning roadmaps, document-driven skill extraction, verified knowledge profiling with PDF export, grounded AI mentoring with human-in-the-loop approvals, topic MCQ assessments, and FSRS-4.5 spaced repetition in a unified workspace—alongside a local Python CLI backed by the same domain and application services.

---

## Workspace Preview

The Masar workspace surfaces active roadmap progress, scheduled spaced-repetition reviews, assessment-driven recommendations, and recent learning activity in one view:

<p align="center">
  <img src="Screenshots/Dashboard.png" alt="Masar Workspace Dashboard showing active AI Engineer Roadmap progress, spaced reviews due, topic completion metrics, and recommendations" width="900" />
</p>
<p align="center"><em>Masar Dashboard — resume active journeys, track topic completion, monitor due spaced-repetition reviews, and act on targeted recommendations.</em></p>

---

## Why Masar?

| Learning Challenge | How Masar Addresses It |
| :--- | :--- |
| **Unstructured learning & scattered resources** | Organizes curricula into hierarchical **Journeys → Phases (Sections) → Modules & Practical Projects (Topics)** with granular checklists (`LearningObjective`, `ProjectRequirement`), Markdown study notes, and uploaded `.pdf`/`.md`/`.txt` source documents. |
| **Difficulty structuring realistic technical goals** | Builds tailored roadmaps directly from uploaded syllabus/curriculum documents or through an interactive 5-option planning interview capturing career goal, background, weekly hours, and timeline. |
| **Generic, ungrounded AI advice** | Grounds the AI Mentor strictly in the authenticated user's **confirmed** Knowledge Profile facts and uploaded documents, while requiring explicit human approval before mutating workspace state. |
| **Hard-to-measure understanding** | Tracks completion percentages across checklists, topics, and phases, and generates topic-specific MCQ assessments with server-side grading, concept breakdowns, and persisted attempt history. |
| **Forgetting learned concepts over time** | Schedules due reviews using a deterministic **FSRS-4.5** spaced-repetition engine paired with active-recall flashcards, short revision quizzes, and periodic due-review notifications. |

---

## Core Features

### 1. Personalized Learning Journeys & Progress Tracking

- **Hierarchical Curriculum Structure:** Organize learning plans into multi-phase **Journeys** containing ordered **Sections (Phases)**, **Topics (Learning Modules)**, and **Practical Projects** (`ProjectDetails` with problem statement, expected deliverables, tech stack, and difficulty).
- **Granular Checklists & Notes:** Track sub-item completion across `LearningObjective` items and `ProjectRequirement` items alongside topic-level study `Note` entries.
- **Calculated Progress:** Automatically computes completion counts and percentages across sub-items, topics, sections, and journeys (`ProgressService`), alongside interactive filtering (`All`, `Remaining`, `Completed`).
- **Dual Delivery:** Manage journeys through the Next.js workspace or the built-in Python CLI (`masar`).

<p align="center">
  <img src="Screenshots/journey.png" alt="Masar Learning Journey view displaying the AI Engineer Roadmap with phase completion bars, topic filters, and checklist progress" width="900" />
</p>
<p align="center"><em>Learning Journey workspace — inspect phases, module/project counts, checklist sub-item completion, and phase drill-downs.</em></p>

### 2. AI-Powered Roadmap Generation

Masar supports two structured roadmap generation paths:

- **Document-First Extraction:** Upload a syllabus, study guide, or curriculum outline (`.pdf`, `.txt`, `.md`). `DocumentExtractor` normalizes PDF layouts, tables, and checkbox markers, and `DocumentStructureExtractor` / `JourneyGenerationService` evaluates structural readiness so complete documents can generate full multi-phase journeys directly via `JourneyStructureService`.
- **Interactive Planning Questionnaire:** When starting from scratch or from an unstructured resume/CV, the AI Mentor presents a structured 5-option `planning_questions` quiz covering **target career role**, **current experience**, **weekly study availability**, and **target timeline**, keeping workload realistic and honoring explicit conversational goals over prior journeys.

### 3. AI Mentor & Human-in-the-Loop Workflows

- **Context-Aware Multi-Turn Mentoring:** Persists user-isolated conversations (`Conversation`, `ConversationMessage`) with prompt starters, document attachment drawer integration, and a Quick Ask entry point across workspace views.
- **Explicit Approval Before Mutation (`ActionProposal`):** When the AI Mentor proposes creating a journey, adding phases/topics, logging notes, or updating profile records, it emits a structured proposal card (`status="pending"`). Changes only execute when the user explicitly clicks **Approve**, dispatching validated steps sequentially via `ActionService` and `ToolRegistry` (29 registered tools supporting `$0.id` / `$prev.id` ID chaining and destructive-action flags). Users can **Reject** proposals with zero side effects.
- **Adaptive Study Recommendations:** `RecommendationService` analyzes journey completion states and note difficulty across topics to surface prioritized next-step and refresher recommendations on the Dashboard.

<p align="center">
  <img src="Screenshots/AiMentor.png" alt="Masar AI Mentor conversation interface with quick-start actions for roadmap planning, resume analysis, journey refinement, and concept clarification" width="900" />
</p>
<p align="center"><em>AI Mentor — plan roadmaps grounded in verified profile facts, analyze uploaded documents, refine existing journeys, or break down technical concepts.</em></p>

### 4. Knowledge Profiling & ATS-Friendly PDF Export

- **Structured Knowledge Profile:** Maintain a categorized developer profile spanning `skill`, `technology`, `language`, `experience`, `project`, `education`, `knowledge`, and `goal` entries, plus bio, activity audit logs (`ProfileActivity`), and uploaded source documents.
- **Upload & Extract with Confirmation Gate:** Extract structured items from uploaded resumes, syllabi, or portfolios (`POST /profile/extract/{document_id}`). Extracted items enter as unconfirmed suggestions (`is_confirmed=False`) and include alias/duplicate intelligence (`profile_intelligence.py`) so unverified extractions never pollute confirmed facts until reviewed and confirmed.

<p align="center">
  <img src="Screenshots/KnowledgeProfile.png" alt="Masar Knowledge Profile page showing categorized projects, Confirmed status badges, technology chips, source PDF attribution, and Export as PDF button" width="900" />
</p>
<p align="center"><em>Knowledge Profile hub — review extracted skills, projects, experience, documents, and confirmation status before exporting or mentoring.</em></p>

- **Professional PDF Export (`GET /profile/export/pdf`):** Generates a clean, multi-page, ATS-friendly technical profile PDF using `fpdf2` (`FpdfProfilePdfRenderer`) powered by centralized grouping and deduplication rules (`profile_export_rules.py`):
  - **Skills at a Glance + Detailed Appendix:** Deduplicates near-identical aliases (e.g., `.NET` / `C#`, SQL variants), groups items by technical domain, separates spoken vs. programming languages, and sorts strictly by proficiency (`Expert → Advanced → Intermediate → Beginner`) with grayscale-safe visual indicators.
  - **Chronological Projects & Experience:** Orders in-progress work first followed by reverse-chronological entries, derives time-relative statuses, wraps long descriptions and technology chips cleanly, preserves clickable URLs extracted from existing profile fields and documents, and avoids orphaned headings or split cards.

<p align="center">
  <img src="Screenshots/PDF_Export.png" alt="Sample exported Masar Knowledge Profile PDF showing header, domain-grouped Skills at a Glance, and structured Projects section" width="820" />
</p>
<p align="center"><em>Exported Knowledge Profile PDF — selectable ATS-friendly text, domain-grouped skills, chronological project highlights, and clickable contact/project links.</em></p>

### 5. Knowledge Assessments

- **Curriculum-Grounded MCQ Generation:** `AssessmentGenerationService` generates targeted multiple-choice assessments for any topic using its title, description, learning objectives, project requirements, and the user's saved study notes (`InsufficientTopicContextError` prevents generation when context is too sparse).
- **Blind Delivery & Server-Side Scoring:** Assessment delivery endpoints strip correct answer keys prior to submission, evaluate answers server-side in `AssessmentService`, persist `AssessmentAttempt` history, and return detailed per-question explanations and concept scores.

### 6. Smart Revision System (FSRS-4.5)

- **Adaptive Spaced Repetition:** Built around a pure-Python **FSRS-4.5** forgetting-curve engine (`SpacedRepetitionEngine` in `masar/domain/services/spaced_repetition.py`) computing stability, difficulty, retrievability, and next review intervals across completed topics and sections.
- **Active Recall Flashcards & Revision Quizzes:** `RevisionGenerationService` creates reusable front/back flashcard decks (`3`, `5`, or `8` cards) and short MCQ revision quizzes grounded in topic/section notes and objectives.
- **Combined Signal Rating & Notifications:** `RevisionSessionService` combines flashcard recall ratings, quiz scores (weighted 60% MCQ / 40% flashcards when both exist), or explicit self-ratings (`again`, `hard`, `good`, `easy`) to reschedule future reviews. A periodic FastAPI lifespan worker scans due schedules and generates deduplicated in-app notifications.

<p align="center">
  <img src="Screenshots/RevisionCenter.png" alt="Masar Revision Center displaying the due queue, unread revision alerts, flashcard generator options, and FSRS recall rating buttons" width="900" />
</p>
<p align="center"><em>Revision Center — work through due topics and phases with AI-generated flashcards, short quizzes, and FSRS-4.5 recall scheduling.</em></p>

---

## System Architecture

Masar enforces a **strict inward dependency rule** inspired by Clean Architecture:

- **Domain Layer (`masar/domain/`):** Pure Python dataclasses/models (`Journey`, `Section`, `Topic`, `Note`, `User`, `LearningProfile`, `Document`, `Conversation`, `ActionProposal`, `Assessment`, `RevisionSchedule`, `RevisionSession`, `Notification`), domain exceptions, and the deterministic `SpacedRepetitionEngine`. Zero dependencies on frameworks, DB drivers, or HTTP clients.
- **Application Layer (`masar/application/`):** Business use-case services, Pydantic v2 DTO schemas (`schemas/`), `ToolRegistry`, and abstract interfaces (`interfaces/repositories/`, `interfaces/security/`, `interfaces/ai/`, `interfaces/pdf/`). Never imports concrete infrastructure adapters.
- **Infrastructure Layer (`masar/infrastructure/`):** Swappable concrete adapters:
  - **Persistence:** SQLAlchemy 2.0 ORM repositories (`repositories/database/`), atomic lock-guarded `JsonStorage` adapters (`repositories/json/`), and fast `InMemory` repositories (`repositories/in_memory/`).
  - **Security:** `Pbkdf2PasswordHasher` (PBKDF2-HMAC-SHA256, 100,000 iterations, random 16-byte per-user salt) and `JwtTokenService` (`PyJWT`, `HS256`).
  - **AI & PDF:** `OpenRouterProvider` (sync `httpx` client with automatic retries and fallback model list), `MockAIProvider`, and `FpdfProfilePdfRenderer` (`fpdf2`).
- **Presentation Layer (`masar/presentation/`):** FastAPI REST API (`presentation/api/` with 16 route modules, centralized domain-to-HTTP exception mapping, request-scoped SQLAlchemy session cleanup, and CORS handling) plus the interactive CLI (`presentation/cli.py`).
- **Composition Root (`masar/container.py`):** Wires concrete Infrastructure adapters into Application services based on `Settings` (`storage_type`: `json`, `database`/`postgres`, or `in_memory`).
- **Frontend Layer (`frontend/`):** Next.js 16 (App Router + Turbopack) + React 19 + TypeScript + Tailwind CSS v4 with centralized CSS design tokens (Light/Dark/System modes via `ThemeContext`), typed API client with in-flight GET request deduplication and short-lived response caching, and Bearer JWT authentication.

```mermaid
flowchart TB
    User["Developer / Learner"] --> Web["Next.js 16 Web App (frontend/)"]
    User --> CLI["Python CLI (masar/presentation/cli.py)"]

    Web -->|"REST + Bearer JWT"| API["FastAPI Presentation Layer (masar/presentation/api/)"]
    CLI --> Container["Composition Root (masar/container.py)"]
    API --> Container

    API --> Auth["PyJWT & PBKDF2 Security"]
    API --> AppServices["Application Services & ToolRegistry (masar/application/)"]
    CLI --> AppServices

    AppServices --> Domain["Domain Models, Exceptions & FSRS-4.5 Engine (masar/domain/)"]
    AppServices --> RepoIface["Repository, AI & PDF Interfaces"]

    InfraDB["SQLAlchemy 2.0 Repositories (PostgreSQL / SQLite)"] -.->|"implements"| RepoIface
    InfraJSON["JsonStorage & In-Memory Repositories"] -.->|"implements"| RepoIface
    InfraAI["OpenRouterProvider / MockAIProvider (httpx)"] -.->|"implements"| RepoIface
    InfraPDF["FpdfProfilePdfRenderer (fpdf2)"] -.->|"implements"| RepoIface

    InfraDB --> Postgres[("PostgreSQL / Relational DB")]
    InfraJSON --> JsonFile[("masar_data.json")]
    InfraAI --> OpenRouter["OpenRouter LLM API"]
```

### Authentication & Per-User Data Isolation

Every protected endpoint resolves `current_user` via `Depends(get_current_user)` using signed JWT Bearer tokens. Application services verify ancestor ownership (`user_id`) across journeys, sections, topics, objectives, requirements, notes, conversations, action proposals, documents, profile items, assessments, revision schedules, and notifications before returning or mutating records.

<p align="center">
  <img src="Screenshots/LogIn.png" alt="Masar Sign In page with email/password authentication, account registration link, and theme toggle" width="850" />
</p>
<p align="center"><em>Authentication portal — stateless JWT login backed by PBKDF2-HMAC-SHA256 salted password hashing and Light/Dark theme persistence.</em></p>

---

## Technology Stack

| Layer | Technologies & Libraries Used |
| :--- | :--- |
| **Frontend** | Next.js `16.4.6` (App Router, Turbopack), React `19.3`, TypeScript `5`, Tailwind CSS v4 (`@tailwindcss/turbopack`), `lucide-react` |
| **Backend & Validation** | Python `3.10+`, FastAPI `>=0.100.0`, Uvicorn `>=0.20.0`, Pydantic `>=2.0.0`, `pydantic-settings`, `python-multipart` |
| **Database & Persistence** | SQLAlchemy `2.0+` (22 normalized tables), Alembic `>=1.12.0` (14 schema migrations), PostgreSQL (`psycopg2-binary`), SQLite, atomic `JsonStorage` |
| **Authentication & Security** | `PyJWT` (`>=2.8.0`, `HS256` Bearer tokens), `hashlib.pbkdf2_hmac` (`PBKDF2-HMAC-SHA256`) |
| **AI Integration** | OpenRouter REST API (OpenAI-compatible) via `httpx` (`>=0.24.0`), `MockAIProvider` for offline deterministic testing |
| **Document & PDF Engine** | `pypdf` (`>=4.0.0`) for PDF text/layout extraction, `fpdf2` (`>=2.8.0`) for ATS-friendly PDF rendering |
| **Testing & Quality** | Backend `unittest` (`51` test modules), `mypy --strict`, Frontend `tsx --test` (`26` test files), ESLint `9` (`eslint-config-next`) |
| **Deployment / Infrastructure** | Not yet configured in-repo (no `Dockerfile`, `Procfile`, PaaS manifests, or CI/CD workflows currently exist; configured via standard ASGI `uvicorn` and Next.js build scripts) |

---

## Repository Structure

```text
masar/
├── alembic/
│   ├── env.py
│   └── versions/                 # 14 Alembic database migrations (001..014)
├── frontend/
│   ├── .env.local.example        # Frontend API base URL template
│   ├── next.config.ts            # Next.js configuration (cacheComponents, partialPrefetching)
│   └── src/
│       ├── app/                  # App Router pages: /, /login, /register, (workspace)/*
│       ├── components/           # Feature UI modules (auth, chat, dashboard, journeys, profile, revision, assessments, ui)
│       ├── context/              # AuthContext & ThemeContext
│       ├── services/api/         # Typed REST client with GET dedupe, TTL caching & Bearer auth
│       └── types/                # TypeScript domain & API interfaces
├── masar/
│   ├── __main__.py               # Module entry point (python -m masar)
│   ├── container.py              # Composition root & dependency injection wiring
│   ├── config/
│   │   └── settings.py           # Centralized Pydantic BaseSettings (env_prefix="MASAR_")
│   ├── domain/
│   │   ├── models/               # Pure entities (Journey, Section, Topic, LearningProfile, Assessment, RevisionSchedule, etc.)
│   │   ├── exceptions/           # Domain-specific exception hierarchy
│   │   └── services/             # Pure deterministic SpacedRepetitionEngine (FSRS-4.5)
│   ├── application/
│   │   ├── interfaces/           # Repository, AIProvider, Security, and ProfilePdfRenderer contracts
│   │   ├── schemas/              # Pydantic v2 DTOs & validation schemas
│   │   └── services/             # Use-case orchestration, ToolRegistry, profile export rules, document extractors
│   ├── infrastructure/
│   │   ├── ai/                   # OpenRouterProvider (with retries & fallbacks) & MockAIProvider
│   │   ├── database/             # SQLAlchemy 2.0 session scoping & 22 ORM table models
│   │   ├── pdf/                  # FpdfProfilePdfRenderer implementation
│   │   ├── repositories/         # Concrete database, json, and in_memory repositories
│   │   ├── security/             # Pbkdf2PasswordHasher & JwtTokenService
│   │   └── storage/              # Thread/lock-guarded JsonStorage atomic file persistence
│   └── presentation/
│       ├── cli.py                # Terminal CLI controller
│       └── api/                  # FastAPI app factory, dependency providers, and 16 route modules
├── Screenshots/                  # Workspace screenshots used in this README
├── tests/                        # Backend unittest suite (domain, repositories, API, AI, auth, migrations)
├── alembic.ini                   # Alembic migration runner configuration
└── pyproject.toml                # Package metadata, dependencies, CLI script, and mypy --strict config
```

---

## Getting Started

### Prerequisites

- **Python `3.10+`**
- **Node.js & npm** (for the Next.js 16 frontend)
- **PostgreSQL** *(optional — local development defaults to `storage_type=json` using `masar_data.json`, or switch to `database` / PostgreSQL via environment variables)*
- **OpenRouter API Key** *(required for live AI features; set `MASAR_AI_PROVIDER=mock` for offline testing)*

### 1. Clone the Repository

```bash
git clone https://github.com/AnasAburshaid/masar.git
cd masar
```

### 2. Backend Setup (`masar/`)

Create and activate a virtual environment:

```powershell
# Windows (PowerShell)
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

```bash
# Linux / macOS
python3 -m venv .venv
source .venv/bin/activate
```

Install the package and dependencies in editable mode:

```bash
pip install -e .
```

### 3. Environment Configuration

> **Note:** No root `.env.example` template is currently included in the repository. Create a `.env` file in the repository root using the settings defined in [`masar/config/settings.py`](masar/config/settings.py):

```env
# Persistence ("json", "database", "postgres", or "in_memory")
MASAR_STORAGE_TYPE=json
MASAR_DATA_FILE=masar_data.json

# Used when MASAR_STORAGE_TYPE=database or postgres
MASAR_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/masar

# Security & CORS (replace JWT secret with a strong random key before production)
MASAR_ENVIRONMENT=development
MASAR_JWT_SECRET_KEY=replace-with-a-strong-random-secret-key
MASAR_JWT_EXPIRE_MINUTES=60
MASAR_CORS_ORIGINS=["http://localhost:3000","http://127.0.0.1:3000"]

# AI Provider ("openrouter" or "mock")
MASAR_AI_PROVIDER=openrouter
OPENROUTER_API_KEY=your-openrouter-api-key
MASAR_AI_MODEL=nvidia/nemotron-3-ultra-550b-a55b:free
MASAR_AI_FALLBACK_MODELS=["nvidia/nemotron-3.5-lightning:free","openrouter/free"]
MASAR_AI_BASE_URL=https://openrouter.ai/api/v1
MASAR_AI_TIMEOUT_SECONDS=45.0
MASAR_AI_TEMPERATURE=0.7
```

<details>
<summary>All supported backend configuration keys from <code>masar/config/settings.py</code></summary>

| Variable | Default | Notes |
| :--- | :--- | :--- |
| `MASAR_STORAGE_TYPE` | `"json"` | `"json"`, `"database"`, `"postgres"`, or `"in_memory"` |
| `MASAR_DATA_FILE` | `"masar_data.json"` | JSON file path when using `json` storage |
| `MASAR_DATABASE_URL` | `"postgresql://postgres:postgres@localhost:5432/masar"` | SQLAlchemy connection URL (`database`/`postgres` modes) |
| `MASAR_JWT_SECRET_KEY` | dev fallback string | Signing key for HS256 JWT tokens |
| `MASAR_JWT_ALGORITHM` | `"HS256"` | JWT signing algorithm |
| `MASAR_JWT_EXPIRE_MINUTES` | `60` | Access token lifetime in minutes |
| `MASAR_ENVIRONMENT` | `"development"` | `"development"`, `"testing"`, or `"production"` |
| `MASAR_STRICT_AUTH` | `false` | Enforce strict auth even when `testing` |
| `MASAR_CORS_ORIGINS` | `["http://localhost:3000","http://127.0.0.1:3000"]` | Allowed frontend origins |
| `MASAR_AI_PROVIDER` | `"openrouter"` | `"openrouter"` or `"mock"` |
| `OPENROUTER_API_KEY` | `""` | Also accepts `MASAR_AI_API_KEY` or `AI_API_KEY` |
| `MASAR_AI_MODEL` | `"nvidia/nemotron-3-ultra-550b-a55b:free"` | Primary OpenRouter model |
| `MASAR_AI_FALLBACK_MODELS` | `["nvidia/nemotron-3.5-lightning:free","openrouter/free"]` | Ordered fallbacks on `502`/`503`/`504`/`429`/timeout |
| `MASAR_AI_BASE_URL` | `"https://openrouter.ai/api/v1"` | OpenAI-compatible API base URL |
| `MASAR_AI_TIMEOUT_SECONDS` | `45.0` | HTTP completion timeout |
| `MASAR_AI_REASONING_ENABLED` | `false` | Enable extended reasoning tokens when supported |
| `MASAR_REVISION_CHECK_INTERVAL_SECONDS` | `60.0` | Due-revision worker scan interval |
| `MASAR_ENABLE_BACKGROUND_REVISION_WORKER` | `None` | Defaults to enabled outside `"testing"` |

</details>

### 4. Database Setup & Migrations *(When Using PostgreSQL / SQL)*

When using `MASAR_STORAGE_TYPE=database` (or `postgres`), ensure your target database exists, set `MASAR_DATABASE_URL` in `.env` (or `alembic.ini`), and apply all migrations before starting the API:

```bash
alembic upgrade head
```

*(Note: When `alembic.ini` retains its placeholder `sqlalchemy.url`, [`alembic/env.py`](alembic/env.py) automatically falls back to `MASAR_DATABASE_URL` via `get_settings().database_url`, or accepts `-x db_url=...` as an explicit CLI override.)*

### 5. Run the Backend & CLI

Start the FastAPI server:

```bash
uvicorn masar.presentation.api.app:app --reload --port 8000
```

- API root: `http://localhost:8000`
- Health check: `http://localhost:8000/health`
- Interactive Swagger docs: `http://localhost:8000/docs`

Or run the terminal CLI:

```bash
python -m masar
# or after pip install -e .
masar
```

### 6. Frontend Setup & Run (`frontend/`)

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev
```

`frontend/.env.local.example` configures `NEXT_PUBLIC_API_URL=http://localhost:8000`. Once running, open `http://localhost:3000`.

### 7. Verification Commands

Run backend tests & strict static typing from the repository root:

```bash
python -m unittest discover -s tests -p "test_*.py" -v
mypy masar
```

Run frontend unit tests, linting, and production build checks inside `frontend/`:

```bash
npm test
npm run lint
npm run build
```

---

## Application Workflows

```mermaid
flowchart LR
    Start["Register / Sign In (JWT Auth)"] --> Upload["Upload Docs (PDF / TXT / MD) & Extract Profile"]
    Upload --> Confirm["Review & Confirm Profile Items"]
    Confirm --> Plan{"Roadmap Source?"}
    Plan -->|"Structured Document"| DocPlan["Document-First Extraction"]
    Plan -->|"Conversation"| Quiz["5-Option Planning Quiz (Goal, Level, Hours, Timeline)"]
    DocPlan --> Proposal["AI Mentor ActionProposal (Pending)"]
    Quiz --> Proposal
    Proposal -->|"User Approves"| Journey["Active Learning Journey (Phases, Topics, Notes)"]
    Journey --> Assess["Topic MCQ Assessment & Explanations"]
    Journey --> Complete["Mark Topic / Phase Complete"]
    Complete --> FSRS["FSRS-4.5 Schedule + Flashcards & Revision Quiz"]
    Confirm --> Export["Export ATS-Friendly Knowledge Profile PDF"]
```

1. **Onboard & Build Your Knowledge Profile:** Sign up at `/register` or sign in at `/login`, optionally upload resumes/syllabi via **Profile → Extract from Document**, and explicitly confirm extracted skills, projects, and experience.
2. **Plan a Grounded Roadmap with AI Mentor:** Attach a structured curriculum document in **AI Mentor** (`/chat`) for immediate extraction, or answer the guided 5-option planning questionnaire. Review the structured `ActionProposal` tree card and click **Approve** to create the journey.
3. **Study & Track Granular Progress:** Work through phases, modules, practical projects, checklists, and Markdown study notes under **Journeys**, while monitoring dashboard completion metrics.
4. **Assess & Retain Long-Term:** Generate topic MCQ assessments under **Assessments** to validate understanding and detect gaps; once topics are completed, review scheduled items in **Revision Center** (`/revision`) using active-recall flashcards and short quizzes rated with FSRS-4.5 (`Again`, `Hard`, `Good`, `Easy`).
5. **Export Verified Profile:** Generate a clean, multi-page PDF snapshot of your confirmed Knowledge Profile at any time from `/profile`.

---

## AI Integration

Masar treats LLMs as **validated, context-grounded assistants** behind strict domain and schema boundaries rather than unrestricted autonomous agents:

- **Provider Abstraction & Resilience:** `AIService` communicates exclusively through the `AIProvider` interface. In production, `OpenRouterProvider` calls OpenRouter's OpenAI-compatible completions endpoint via `httpx` with bounded wall-clock timeouts (`45s` default), automatic retries, and ordered fallback models (`MASAR_AI_FALLBACK_MODELS`) on upstream `429`/`502`/`503`/`504` or timeout errors. Automated tests swap in `MockAIProvider` for deterministic, zero-network verification.
- **Verified Context Grounding (No Vector RAG):** Masar does **not** use a vector database or retrieval-augmented generation (RAG) pipeline. Instead, `ConversationService` deterministically constructs a bounded context window (`_MAX_CONTEXT_MESSAGES = 24`) combined with user-isolated **confirmed-only** (`is_confirmed=True`) Knowledge Profile entries, existing journey summaries, and parsed user-owned document metadata. Runtime directives strictly forbid fabricating credentials, assuming career targets silently from prior journeys, or overriding explicit conversational goals.
- **Structured Output Repair & Validation:** AI outputs for roadmap proposals, document extraction, MCQ assessments (`GeneratedAssessmentSchema`), and flashcard/quiz generation (`GeneratedFlashcardsSchema`) are validated against Pydantic v2 schemas and domain bounds before acceptance. Minor JSON bracket formatting errors in mentor `proposal` blocks are repaired cleanly, and explicit schedule/hour constraints are preserved.
- **Human-in-the-Loop Execution:** `ConversationService` saves AI mutations as `pending` `ActionProposal` records. No database or workspace change occurs until the user triggers `POST /conversations/{id}/proposals/{proposal_id}/approve`, at which point `ActionService` executes each action sequentially through `ToolRegistry` with ownership enforcement and rollback-safe parameter resolution.

---

## Future Improvements

The following capabilities are **not currently implemented** and represent realistic next steps for the platform:

- **Full Arabic / RTL PDF Shaping:** Enable optional `uharfbuzz` text shaping in `fpdf2` (`FpdfProfilePdfRenderer`) for full contextual Arabic glyph shaping in exported Knowledge Profile PDFs.
- **Public Profile / Shareable Roadmaps:** Allow learners to optionally publish read-only roadmaps or anonymized template journeys.
- **Streaming AI Responses:** Support Server-Sent Events (SSE) streaming in `OpenRouterProvider` and `/chat` to display mentor tokens progressively during long roadmap generations.

---

## License

No `LICENSE` file is currently present in this repository. All rights remain with the repository author until an explicit open-source or proprietary license is added.
