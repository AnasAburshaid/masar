# AGENTS.md — Application Layer (`masar/application/`)

## 1. Role and Purpose

The **Application Layer** coordinates application use cases, orchestrates domain entities, and defines abstract interfaces for persistence and security. It acts as the central mediator between the inner Domain layer and outer Infrastructure and Presentation layers, enforcing business workflows, authorization boundaries, and data transformation.

---

## 2. Directory and Package Organization

```
masar/application/
├── interfaces/                 # Abstractions and contracts (Dependency Inversion)
│   ├── repositories/           # Abstract Base Classes (ABCs) for data persistence
│   │   ├── journey_repository.py
│   │   ├── section_repository.py
│   │   ├── topic_repository.py
│   │   ├── learning_objective_repository.py
│   │   ├── project_requirement_repository.py
│   │   ├── note_repository.py
│   │   ├── user_repository.py
│   │   ├── conversation_repository.py
│   │   ├── action_proposal_repository.py
│   │   ├── document_repository.py
│   │   ├── profile_repository.py
│   │   ├── assessment_repository.py
│   │   ├── revision_repository.py  # Schedules, append-only review records, flashcards, sessions; user-scoped queries + global due lookup
│   ├── notification_repository.py # User-scoped in-app notifications with due-cycle deduplication
│   │   └── __init__.py
│   ├── security/               # Security and cryptography abstractions
│   │   ├── password_hasher.py  # ABC for password hashing and verification
│   │   ├── token_service.py    # ABC for JWT generation and verification
│   │   └── __init__.py
│   ├── ai/                     # AI provider abstractions
│   │   ├── ai_provider.py      # ABC for complete() and chat() LLM operations
│   │   └── __init__.py
│   ├── pdf/                    # PDF rendering abstractions & export DTOs
│   │   ├── profile_pdf_renderer.py # ProfilePdfRenderer ABC & ProfileExportDocument DTOs
│   │   └── __init__.py
│   └── __init__.py
├── schemas/                    # Pydantic v2 DTOs for input validation & output serialization
│   ├── journey.py              # JourneyCreate, JourneyUpdate, JourneyResponse
│   ├── section.py              # SectionCreate, SectionUpdate, SectionResponse
│   ├── topic.py                # TopicCreate, TopicUpdate, TopicResponse
│   ├── learning_objective.py   # LearningObjective CRUD & toggle DTOs
│   ├── project_requirement.py  # ProjectRequirement/deliverable CRUD & toggle DTOs
│   ├── note.py                 # NoteCreate, NoteUpdate, NoteResponse
│   ├── progress.py             # ItemProgressSchema, JourneyProgressSchema, SectionProgressSchema
│   ├── user.py                 # UserCreate, UserLogin, UserResponse
│   ├── token.py                # TokenResponse, TokenData
│   ├── ai.py                   # ChatMessageSchema, CompletionRequestSchema, ChatRequestSchema, AIResponseSchema
│   ├── conversation.py         # ConversationCreate, ConversationDetail, PlanningQuestionnaire, MessageCreate/Response
│   ├── action.py               # ProposedAction, ActionResult, ActionProposal schemas
│   ├── document.py             # DocumentResponse, DocumentDetail, DocumentSummarizeResponse
│   ├── document_extraction.py  # Structured ExtractedRoadmapDocumentSchema hierarchy DTOs
│   ├── journey_generation.py   # Validated structured AI journey generation draft schemas
│   ├── journey_structure.py    # Aggregated FullJourney/Section/Topic response schemas & document-generation DTO
│   ├── profile.py              # ProfileItemSchema, LearningProfileResponseSchema, ProfileExtractionResponseSchema, ProfileBioUpdateSchema
│   ├── recommendation.py       # RecommendationSchema, KnowledgeGapSchema, AdaptiveLearningSummarySchema
│   ├── assessment.py           # Assessment generation, public quiz (no answer leakage), attempt submit & result DTOs
│   ├── revision.py             # User-facing revision, session, flashcard/quiz generation DTOs (no future review dates)
│   ├── notification.py         # User-facing NotificationResponseSchema, UnreadCountResponseSchema (no due_cycle_at)
│   └── __init__.py
├── services/                   # Application Use Cases & Workflows
│   ├── journey_service.py      # CRUD, filtering, and ownership verification for journeys
│   ├── section_service.py      # Section lifecycle with parent journey validation
│   ├── topic_service.py        # Topic lifecycle, completion toggling, ordering, revision eligibility sync
│   ├── learning_objective_service.py # Module/topic objective CRUD, toggling, ownership & item sync
│   ├── project_requirement_service.py # Project requirement/deliverable CRUD, toggling, ownership & project sync
│   ├── note_service.py         # Note CRUD and topic-parent association validation
│   ├── progress_service.py     # Granular progress calculations (item/module/project/section/journey)
│   ├── user_service.py         # User registration, authentication, JWT token issuance
│   ├── ai_service.py           # AI prompt & chat orchestration and domain validation
│   ├── conversation_service.py # Personal mentor workflows, strictly user-isolated & verified-only profile context injection, document-first planning readiness analysis, runtime planning directives, MCQ planning questionnaire parsing, proposal JSON bracket repair/synthesis, and schedule normalization
│   ├── _document_planning.py   # Deterministic structured document completeness & ambiguity analyzer for document-first journey generation
│   ├── tool_registry.py        # Controlled tool catalog (journeys, document-based generation, sections, topics, notes, progress, and learning profile/document extraction) and execution routing
│   ├── action_service.py       # Human-in-the-loop proposal validation, approval, and execution
│   ├── document_extractor.py   # Multi-format layout/checkbox/table-aware text extraction (PDF, TXT, MD)
│   ├── document_structure_extractor.py # Deterministic hierarchical roadmap parser preserving phases/projects/checklists/tables
│   ├── document_service.py     # Document uploads, text extraction, AI summarization, and retrieval
│   ├── journey_generation_service.py # Structured AI conversion & compact enrichment of pre-extracted roadmaps preserving all phases/items/projects/objectives without truncation
│   ├── journey_structure_service.py # Atomic full-tree journey persistence & hierarchical read aggregation
│   ├── profile_intelligence.py # Deterministic 6-section completeness, duplicate/conflict/quality analysis, timeline separation, and activity synthesis
│   ├── profile_export_rules.py # Centralized display deduplication, domain grouping, reverse-chronological ordering, and date-relative status rules for PDF export
│   ├── profile_export_service.py # Assembles non-empty verified Knowledge Profile sections and preserved links for PDF export
│   ├── profile_service.py      # Personal knowledge profile (skills, experience, projects, education, goals), activity logging, intelligence reports, duplicate/conflict detection, unknown-skill filtering, doc extraction with failure tracking
│   ├── recommendation_service.py # Adaptive learning next-steps, knowledge gaps detection, journey improvement
│   ├── assessment_generation_service.py # AI-powered topic MCQ generation prioritizing Topic Title/Notes, conflict/insufficient-context detection & strict JSON validation
│   ├── assessment_service.py   # Assessment retrieval, attempt start/submit lifecycle, server-side scoring, and history
│   ├── revision_generation_service.py # AI-powered flashcard and short revision MCQ quiz generation, target-first validation, persistence & reuse
│   ├── revision_service.py     # Adaptive spaced-repetition orchestration, lifecycle eligibility sync, review recording, and due queries
│   ├── revision_session_service.py # Active revision session lifecycle combining flashcard ratings, MCQ quiz scores, and due summaries
│   ├── notification_service.py # Background due-revision scanner, deduplicated in-app notifications, and read-state management
│   └── __init__.py
├── __init__.py                 # Top-level application re-exports
└── AGENTS.md                   # This specification file
```

---

## 3. Architectural Rules & Constraints

1. **Dependency Direction (Strict Inward):**
   - The Application layer depends on the **Domain Layer** (`masar.domain.*`).
   - The Application layer must **NEVER** import or depend on concrete implementations from the **Infrastructure Layer** (`masar.infrastructure.*`) or the **Presentation Layer** (`masar.presentation.*`).
2. **Dependency Inversion Principle (DIP):**
   - Application services receive repository and security dependencies solely as abstract interfaces injected via their `__init__` constructors.
   - Services must never instantiate concrete repositories (e.g. SQLite, JSON, or In-Memory adapters).
3. **No Framework Coupling:**
   - Application services and interfaces must remain independent of delivery frameworks (FastAPI, Starlette, CLI frameworks). They do not take HTTP `Request` or `Response` objects as arguments.
4. **Data Ownership & Cascading Authorization:**
   - Every service operation accessing or mutating user data must enforce ownership guards (`user_id` validation).
   - Child entities (`Section`, `Topic`, `Note`) must verify that their ancestor chain belongs to the calling user before allowing mutations or deletions.
5. **Separation of Concerns:**
   - Each use case service is housed in its own file under `services/`.
   - Each repository interface is housed in its own file under `interfaces/repositories/`.
   - Each DTO schema is housed in its own file under `schemas/`.
6. **Strict Typing:**
   - 100% type coverage with type hints on all function parameters, return types, and class attributes to pass `mypy --strict`.

---

## 4. Implementation Approach & Design Patterns

- **Application Services / Use Case Interactors:**
  - Services orchestrate multi-step business transactions: validating inputs, invoking repository queries, executing domain rules, and saving updated entities.
  - Batch repository contracts (`get_by_ids`, `get_by_journey_ids`, `get_by_section_ids`, `get_by_topic_ids`, `list_assessments_by_topics`, `list_attempts_by_assessments`, `list_flashcard_counts_by_schedule_ids`, `list_existing_due_keys`, `add_many`) eliminate N+1 loops across `ProgressService` (including `calculate_all_journeys_progress`), `JourneyStructureService`, `RecommendationService`, `AssessmentService`, `RevisionService`, `RevisionSessionService`, `ConversationService`, and `NotificationService`.
- **Pydantic Validation & Serialization (DTOs):**
  - Application schemas validate incoming payload shapes (`extra="forbid"`, string length constraints, positive IDs) before passing data to domain models.
- **Repository Pattern (Abstract Base Classes):**
  - Uses Python's `abc.ABC` and `@abstractmethod` to define standard query contracts (`save`, `get_by_id`, `list_by_*`, `update`, `delete`).
- **Cryptographic Abstraction:**
  - `PasswordHasher` and `TokenService` decouple authentication workflows from specific hashing algorithms or JWT libraries.

---

## 5. Tools & Technologies

- **Python 3.12+:** Core language runtime.
- **`abc`:** Abstract Base Classes for repository and service interfaces.
- **Pydantic v2:** High-performance validation schemas and data transfer objects (`BaseModel`, `Field`, `ConfigDict`).
- **`typing`:** Generic protocols and strict type signatures.
- **`mypy --strict`:** Static analysis verification.

---

## 6. Maintenance & Evolution Mandate

Whenever a new use case, repository method, DTO schema, or security contract is added:
- Define the abstract contract under `masar/application/interfaces/` before creating infrastructure implementations.
- Enforce strict inward dependency (no infrastructure imports).
- Verify cascading user authorization guards on any new mutating service method.
- **Update this `AGENTS.md` file** whenever new service patterns, schemas, or architectural constraints are introduced.
