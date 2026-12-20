"""Composition root and dependency injection setup for Masar."""

from pathlib import Path

from masar.application.interfaces.ai import AIProvider
from masar.application.interfaces.repositories import (
    ActionProposalRepository,
    AssessmentRepository,
    ConversationRepository,
    DocumentRepository,
    JourneyRepository,
    LearningObjectiveRepository,
    NoteRepository,
    NotificationRepository,
    ProfileRepository,
    ProjectRequirementRepository,
    RevisionRepository,
    SectionRepository,
    TopicRepository,
    UserRepository,
)
from masar.application.services import (
    ActionService,
    AIService,
    AssessmentGenerationService,
    AssessmentService,
    ConversationService,
    DocumentService,
    JourneyGenerationService,
    JourneyService,
    JourneyStructureService,
    LearningObjectiveService,
    NoteService,
    NotificationService,
    ProfileExportService,
    ProfileService,
    ProgressService,
    ProjectRequirementService,
    RecommendationService,
    RevisionGenerationService,
    RevisionService,
    RevisionSessionService,
    SectionService,
    ServicesBundle,
    ToolRegistry,
    TopicService,
    UserService,
)
from masar.config.settings import Settings, get_settings
from masar.infrastructure.ai import MockAIProvider, OpenRouterProvider
from masar.infrastructure.repositories.in_memory import (
    InMemoryJourneyRepository,
    InMemoryLearningObjectiveRepository,
    InMemoryNoteRepository,
    InMemoryProjectRequirementRepository,
    InMemoryRevisionRepository,
    InMemorySectionRepository,
    InMemoryTopicRepository,
)
from masar.infrastructure.repositories.json import (
    JsonJourneyRepository,
    JsonLearningObjectiveRepository,
    JsonNoteRepository,
    JsonProjectRequirementRepository,
    JsonRevisionRepository,
    JsonSectionRepository,
    JsonTopicRepository,
)
from masar.infrastructure.storage.json_storage import JsonStorage
from masar.presentation.cli import CLI


def build_container(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    revision_repository: RevisionRepository | None = None,
    assessment_repository: AssessmentRepository | None = None,
    learning_objective_repository: LearningObjectiveRepository | None = None,
    project_requirement_repository: ProjectRequirementRepository | None = None,
) -> tuple[
    JourneyService, SectionService, TopicService, NoteService, ProgressService
]:
    """Instantiate and wire up concrete repositories and application services."""
    active_settings = settings or get_settings()
    resolved_storage = storage_type if storage_type is not None else active_settings.storage_type
    resolved_data_file = data_file if data_file is not None else active_settings.data_file

    journey_repo: JourneyRepository
    section_repo: SectionRepository
    topic_repo: TopicRepository
    note_repo: NoteRepository
    rev_repo: RevisionRepository
    objective_repo: LearningObjectiveRepository
    requirement_repo: ProjectRequirementRepository
    assess_repo: AssessmentRepository

    if resolved_storage == "json":
        from masar.infrastructure.repositories.json.assessment_repository import (
            JsonAssessmentRepository,
        )

        storage = JsonStorage(resolved_data_file)
        journey_repo = JsonJourneyRepository(storage)
        section_repo = JsonSectionRepository(storage)
        topic_repo = JsonTopicRepository(storage)
        note_repo = JsonNoteRepository(storage)
        rev_repo = revision_repository or JsonRevisionRepository(storage)
        objective_repo = learning_objective_repository or JsonLearningObjectiveRepository(storage)
        requirement_repo = project_requirement_repository or JsonProjectRequirementRepository(storage)
        assess_repo = assessment_repository or JsonAssessmentRepository(storage)
    elif resolved_storage == "in_memory":
        from masar.infrastructure.repositories.in_memory.assessment_repository import (
            InMemoryAssessmentRepository,
        )

        journey_repo = InMemoryJourneyRepository()
        section_repo = InMemorySectionRepository()
        topic_repo = InMemoryTopicRepository()
        note_repo = InMemoryNoteRepository()
        rev_repo = revision_repository or InMemoryRevisionRepository()
        objective_repo = learning_objective_repository or InMemoryLearningObjectiveRepository()
        requirement_repo = project_requirement_repository or InMemoryProjectRequirementRepository()
        assess_repo = assessment_repository or InMemoryAssessmentRepository()
    elif resolved_storage in ("database", "postgres"):
        from masar.infrastructure.database.session import Base, get_engine, get_session_factory
        from masar.infrastructure.repositories.database import (
            SqlJourneyRepository,
            SqlLearningObjectiveRepository,
            SqlNoteRepository,
            SqlProjectRequirementRepository,
            SqlRevisionRepository,
            SqlSectionRepository,
            SqlTopicRepository,
        )
        from masar.infrastructure.repositories.database.assessment_repository import (
            SqlAssessmentRepository,
        )

        resolved_db_url = database_url if database_url is not None else active_settings.database_url
        engine = get_engine(resolved_db_url)
        Base.metadata.create_all(bind=engine)
        session_factory = get_session_factory(resolved_db_url)
        db_session = session_factory()
        journey_repo = SqlJourneyRepository(db_session)
        section_repo = SqlSectionRepository(db_session)
        topic_repo = SqlTopicRepository(db_session)
        note_repo = SqlNoteRepository(db_session)
        rev_repo = revision_repository or SqlRevisionRepository(db_session)
        objective_repo = learning_objective_repository or SqlLearningObjectiveRepository(db_session)
        requirement_repo = project_requirement_repository or SqlProjectRequirementRepository(db_session)
        assess_repo = assessment_repository or SqlAssessmentRepository(db_session)
    else:
        raise ValueError(f"Unknown storage type: {resolved_storage}")

    revision_service = RevisionService(
        revision_repository=rev_repo,
        topic_repository=topic_repo,
        section_repository=section_repo,
        journey_repository=journey_repo,
        assessment_repository=assess_repo,
    )

    journey_service = JourneyService(
        repository=journey_repo,
        section_repository=section_repo,
        topic_repository=topic_repo,
        note_repository=note_repo,
        revision_repository=rev_repo,
        learning_objective_repository=objective_repo,
        project_requirement_repository=requirement_repo,
        assessment_repository=assess_repo,
    )
    section_service = SectionService(
        section_repository=section_repo,
        journey_repository=journey_repo,
        topic_repository=topic_repo,
        note_repository=note_repo,
        revision_repository=rev_repo,
        learning_objective_repository=objective_repo,
        project_requirement_repository=requirement_repo,
        assessment_repository=assess_repo,
    )
    topic_service = TopicService(
        topic_repository=topic_repo,
        section_repository=section_repo,
        note_repository=note_repo,
        journey_repository=journey_repo,
        revision_service=revision_service,
        learning_objective_repository=objective_repo,
        project_requirement_repository=requirement_repo,
        assessment_repository=assess_repo,
    )
    note_service = NoteService(
        note_repository=note_repo,
        topic_repository=topic_repo,
        section_repository=section_repo,
        journey_repository=journey_repo,
    )
    progress_service = ProgressService(
        journey_repository=journey_repo,
        section_repository=section_repo,
        topic_repository=topic_repo,
        learning_objective_repository=objective_repo,
        project_requirement_repository=requirement_repo,
    )
    return (
        journey_service,
        section_service,
        topic_service,
        note_service,
        progress_service,
    )


def build_cli(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
) -> CLI:
    """Build and configure the CLI presentation with wired application services."""
    (
        journey_service,
        section_service,
        topic_service,
        note_service,
        progress_service,
    ) = build_container(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=settings,
    )
    return CLI(
        journey_service=journey_service,
        section_service=section_service,
        topic_service=topic_service,
        note_service=note_service,
        progress_service=progress_service,
    )


def build_user_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
) -> UserService:
    """Instantiate and wire up UserRepository and UserService."""
    active_settings = settings or get_settings()
    resolved_storage = storage_type if storage_type is not None else active_settings.storage_type

    user_repo: UserRepository

    if resolved_storage in ("database", "postgres"):
        from masar.infrastructure.database.session import Base, get_engine, get_session_factory
        from masar.infrastructure.repositories.database.user_repository import SqlUserRepository

        resolved_db_url = database_url if database_url is not None else active_settings.database_url
        engine = get_engine(resolved_db_url)
        Base.metadata.create_all(bind=engine)
        session_factory = get_session_factory(resolved_db_url)
        db_session = session_factory()
        user_repo = SqlUserRepository(db_session)
    elif resolved_storage == "json":
        from masar.infrastructure.repositories.json.user_repository import JsonUserRepository

        resolved_data_file = data_file if data_file is not None else active_settings.data_file
        user_repo = JsonUserRepository(resolved_data_file)
    elif resolved_storage == "in_memory":
        from masar.infrastructure.repositories.in_memory.user_repository import InMemoryUserRepository

        user_repo = InMemoryUserRepository()
    else:
        raise ValueError(f"Unknown storage type: {resolved_storage}")

    from masar.infrastructure.security.jwt_token import JwtTokenService
    from masar.infrastructure.security.password import Pbkdf2PasswordHasher

    hasher = Pbkdf2PasswordHasher()
    token_service = JwtTokenService(
        secret_key=active_settings.jwt_secret_key,
        algorithm=active_settings.jwt_algorithm,
        expire_minutes=active_settings.jwt_expire_minutes,
    )
    return UserService(
        user_repository=user_repo,
        password_hasher=hasher,
        token_service=token_service,
    )


def build_ai_service(
    provider_type: str | None = None,
    api_key: str | None = None,
    model: str | None = None,
    base_url: str | None = None,
    timeout_seconds: float | None = None,
    settings: Settings | None = None,
    provider: AIProvider | None = None,
) -> AIService:
    """Instantiate and wire up AIProvider and AIService."""
    if provider is not None:
        return AIService(provider=provider)

    active_settings = settings or get_settings()
    resolved_provider = (
        provider_type if provider_type is not None else active_settings.ai_provider
    ).lower()

    resolved_model = model if model is not None else active_settings.ai_model
    resolved_timeout = (
        timeout_seconds if timeout_seconds is not None else active_settings.ai_timeout_seconds
    )

    ai_provider: AIProvider
    if resolved_provider == "openrouter":
        resolved_key = api_key if api_key is not None else active_settings.ai_api_key
        resolved_base_url = (
            base_url if base_url is not None else active_settings.ai_base_url
        )
        ai_provider = OpenRouterProvider(
            api_key=resolved_key,
            base_url=resolved_base_url,
            default_model=resolved_model,
            timeout_seconds=resolved_timeout,
            default_temperature=active_settings.ai_temperature,
            default_max_tokens=active_settings.ai_max_tokens,
            reasoning_enabled=active_settings.ai_reasoning_enabled,
            fallback_models=active_settings.ai_fallback_models,
        )
    elif resolved_provider == "mock":
        ai_provider = MockAIProvider(default_model=resolved_model)
    else:
        raise ValueError(f"Unknown AI provider: {resolved_provider}")

    return AIService(ai_provider=ai_provider)


def build_action_service(
    storage_type: str | None = None,
    database_url: str | None = None,
    data_file: str | Path | None = None,
    settings: Settings | None = None,
    services_bundle: ServicesBundle | None = None,
    action_proposal_repository: ActionProposalRepository | None = None,
    tool_registry: ToolRegistry | None = None,
) -> ActionService:
    """Instantiate and wire up ActionProposalRepository, ToolRegistry, and ActionService."""
    active_settings = settings or get_settings()

    resolved_bundle: ServicesBundle
    if services_bundle is not None:
        resolved_bundle = services_bundle
    else:
        services = build_container(
            storage_type=storage_type,
            data_file=data_file,
            database_url=database_url,
            settings=active_settings,
        )
        resolved_bundle = ServicesBundle(
            journey_service=services[0],
            section_service=services[1],
            topic_service=services[2],
            note_service=services[3],
            progress_service=services[4],
            profile_service=build_profile_service(
                storage_type=storage_type,
                database_url=database_url,
                data_file=data_file,
                settings=active_settings,
            ),
        )

    resolved_registry = tool_registry or ToolRegistry()

    if action_proposal_repository is not None:
        return ActionService(
            proposal_repository=action_proposal_repository,
            tool_registry=resolved_registry,
            services_bundle=resolved_bundle,
        )

    resolved_storage = (
        storage_type if storage_type is not None else active_settings.storage_type
    )

    proposal_repo: ActionProposalRepository
    if resolved_storage in ("database", "postgres"):
        from masar.infrastructure.database.session import Base, get_engine, get_session_factory
        from masar.infrastructure.repositories.database.action_proposal_repository import (
            SqlActionProposalRepository,
        )

        resolved_db_url = (
            database_url if database_url is not None else active_settings.database_url
        )
        engine = get_engine(resolved_db_url)
        Base.metadata.create_all(bind=engine)
        session_factory = get_session_factory(resolved_db_url)
        db_session = session_factory()
        proposal_repo = SqlActionProposalRepository(db_session)
    elif resolved_storage == "json":
        from masar.infrastructure.repositories.json.action_proposal_repository import (
            JsonActionProposalRepository,
        )

        resolved_data_file = (
            data_file if data_file is not None else active_settings.data_file
        )
        proposal_repo = JsonActionProposalRepository(JsonStorage(resolved_data_file))
    elif resolved_storage == "in_memory":
        from masar.infrastructure.repositories.in_memory.action_proposal_repository import (
            InMemoryActionProposalRepository,
        )

        proposal_repo = InMemoryActionProposalRepository()
    else:
        raise ValueError(f"Unknown storage type: {resolved_storage}")

    return ActionService(
        proposal_repository=proposal_repo,
        tool_registry=resolved_registry,
        services_bundle=resolved_bundle,
    )


def build_conversation_service(
    storage_type: str | None = None,
    database_url: str | None = None,
    data_file: str | Path | None = None,
    settings: Settings | None = None,
    ai_service: AIService | None = None,
    conversation_repository: ConversationRepository | None = None,
    action_service: ActionService | None = None,
    services_bundle: ServicesBundle | None = None,
    document_repository: DocumentRepository | None = None,
    profile_repository: ProfileRepository | None = None,
) -> ConversationService:
    """Instantiate and wire up ConversationRepository, AIService, ActionService, ServicesBundle, DocumentRepository, and ConversationService."""
    active_settings = settings or get_settings()
    resolved_ai = ai_service or build_ai_service(settings=active_settings)
    resolved_action_service = action_service or build_action_service(
        storage_type=storage_type,
        database_url=database_url,
        data_file=data_file,
        settings=active_settings,
        services_bundle=services_bundle,
    )

    resolved_storage = (
        storage_type if storage_type is not None else active_settings.storage_type
    )

    conv_repo: ConversationRepository
    if conversation_repository is not None:
        conv_repo = conversation_repository
    elif resolved_storage in ("database", "postgres"):
        from masar.infrastructure.database.session import Base, get_engine, get_session_factory
        from masar.infrastructure.repositories.database.conversation_repository import (
            SqlConversationRepository,
        )

        resolved_db_url = (
            database_url if database_url is not None else active_settings.database_url
        )
        engine = get_engine(resolved_db_url)
        Base.metadata.create_all(bind=engine)
        session_factory = get_session_factory(resolved_db_url)
        db_session = session_factory()
        conv_repo = SqlConversationRepository(db_session)
    elif resolved_storage == "json":
        from masar.infrastructure.repositories.json.conversation_repository import (
            JsonConversationRepository,
        )

        resolved_data_file = (
            data_file if data_file is not None else active_settings.data_file
        )
        conv_repo = JsonConversationRepository(JsonStorage(resolved_data_file))
    elif resolved_storage == "in_memory":
        from masar.infrastructure.repositories.in_memory.conversation_repository import (
            InMemoryConversationRepository,
        )

        conv_repo = InMemoryConversationRepository()
    else:
        raise ValueError(f"Unknown storage type: {resolved_storage}")

    doc_repo: DocumentRepository | None = document_repository
    if doc_repo is None:
        if resolved_storage in ("database", "postgres"):
            from masar.infrastructure.database.session import Base, get_engine, get_session_factory
            from masar.infrastructure.repositories.database.document_repository import (
                SqlDocumentRepository,
            )

            resolved_db_url = (
                database_url if database_url is not None else active_settings.database_url
            )
            engine = get_engine(resolved_db_url)
            Base.metadata.create_all(bind=engine)
            session_factory = get_session_factory(resolved_db_url)
            db_session = session_factory()
            doc_repo = SqlDocumentRepository(db_session)
        elif resolved_storage == "json":
            from masar.infrastructure.repositories.json.document_repository import (
                JsonDocumentRepository,
            )

            resolved_data_file = (
                data_file if data_file is not None else active_settings.data_file
            )
            storage = JsonStorage(resolved_data_file)
            doc_repo = JsonDocumentRepository(storage)
        elif resolved_storage == "in_memory":
            from masar.infrastructure.repositories.in_memory.document_repository import (
                InMemoryDocumentRepository,
            )

            doc_repo = InMemoryDocumentRepository()

    prof_repo: ProfileRepository | None = profile_repository
    if prof_repo is None:
        if resolved_storage in ("database", "postgres"):
            from masar.infrastructure.database.session import Base, get_engine, get_session_factory
            from masar.infrastructure.repositories.database.profile_repository import (
                SqlProfileRepository,
            )

            resolved_db_url = (
                database_url if database_url is not None else active_settings.database_url
            )
            engine = get_engine(resolved_db_url)
            Base.metadata.create_all(bind=engine)
            session_factory = get_session_factory(resolved_db_url)
            db_session = session_factory()
            prof_repo = SqlProfileRepository(db_session)
        elif resolved_storage == "json":
            from masar.infrastructure.repositories.json.profile_repository import (
                JsonProfileRepository,
            )

            resolved_data_file = (
                data_file if data_file is not None else active_settings.data_file
            )
            storage = JsonStorage(resolved_data_file)
            prof_repo = JsonProfileRepository(storage)
        elif resolved_storage == "in_memory":
            from masar.infrastructure.repositories.in_memory.profile_repository import (
                InMemoryProfileRepository,
            )

            prof_repo = InMemoryProfileRepository()

    return ConversationService(
        conversation_repository=conv_repo,
        ai_service=resolved_ai,
        action_service=resolved_action_service,
        services_bundle=services_bundle,
        document_repository=doc_repo,
        profile_repository=prof_repo,
    )


def build_document_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    ai_service: AIService | None = None,
    document_repository: DocumentRepository | None = None,
    profile_repository: ProfileRepository | None = None,
) -> DocumentService:
    """Instantiate and wire up DocumentRepository, AIService, and DocumentService."""
    active_settings = settings or get_settings()
    resolved_ai = ai_service or build_ai_service(settings=active_settings)

    if document_repository is not None:
        return DocumentService(
            document_repository=document_repository,
            ai_service=resolved_ai,
            profile_repository=profile_repository,
        )

    resolved_storage = (
        storage_type if storage_type is not None else active_settings.storage_type
    )

    doc_repo: DocumentRepository
    prof_repo: ProfileRepository | None = profile_repository
    if resolved_storage in ("database", "postgres"):
        from masar.infrastructure.database.session import Base, get_engine, get_session_factory
        from masar.infrastructure.repositories.database.document_repository import (
            SqlDocumentRepository,
        )
        from masar.infrastructure.repositories.database.profile_repository import (
            SqlProfileRepository,
        )

        resolved_db_url = (
            database_url if database_url is not None else active_settings.database_url
        )
        engine = get_engine(resolved_db_url)
        Base.metadata.create_all(bind=engine)
        session_factory = get_session_factory(resolved_db_url)
        db_session = session_factory()
        doc_repo = SqlDocumentRepository(db_session)
        if prof_repo is None:
            prof_repo = SqlProfileRepository(db_session)
    elif resolved_storage == "json":
        from masar.infrastructure.repositories.json.document_repository import (
            JsonDocumentRepository,
        )
        from masar.infrastructure.repositories.json.profile_repository import (
            JsonProfileRepository,
        )

        resolved_data_file = (
            data_file if data_file is not None else active_settings.data_file
        )
        storage = JsonStorage(resolved_data_file)
        doc_repo = JsonDocumentRepository(storage)
        if prof_repo is None:
            prof_repo = JsonProfileRepository(storage)
    elif resolved_storage == "in_memory":
        from masar.infrastructure.repositories.in_memory.document_repository import (
            InMemoryDocumentRepository,
        )

        doc_repo = InMemoryDocumentRepository()
    else:
        raise ValueError(f"Unknown storage type: {resolved_storage}")

    return DocumentService(
        document_repository=doc_repo,
        ai_service=resolved_ai,
        profile_repository=prof_repo,
    )


def build_profile_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    ai_service: AIService | None = None,
    profile_repository: ProfileRepository | None = None,
    document_repository: DocumentRepository | None = None,
) -> ProfileService:
    """Instantiate and wire up ProfileRepository, AIService, DocumentRepository, and ProfileService."""
    active_settings = settings or get_settings()
    resolved_ai = ai_service or build_ai_service(settings=active_settings)

    resolved_storage = (
        storage_type if storage_type is not None else active_settings.storage_type
    )

    prof_repo: ProfileRepository
    if profile_repository is not None:
        prof_repo = profile_repository
    elif resolved_storage in ("database", "postgres"):
        from masar.infrastructure.database.session import Base, get_engine, get_session_factory
        from masar.infrastructure.repositories.database.profile_repository import (
            SqlProfileRepository,
        )

        resolved_db_url = (
            database_url if database_url is not None else active_settings.database_url
        )
        engine = get_engine(resolved_db_url)
        Base.metadata.create_all(bind=engine)
        session_factory = get_session_factory(resolved_db_url)
        db_session = session_factory()
        prof_repo = SqlProfileRepository(db_session)
    elif resolved_storage == "json":
        from masar.infrastructure.repositories.json.profile_repository import (
            JsonProfileRepository,
        )

        resolved_data_file = (
            data_file if data_file is not None else active_settings.data_file
        )
        storage = JsonStorage(resolved_data_file)
        prof_repo = JsonProfileRepository(storage)
    elif resolved_storage == "in_memory":
        from masar.infrastructure.repositories.in_memory.profile_repository import (
            InMemoryProfileRepository,
        )

        prof_repo = InMemoryProfileRepository()
    else:
        raise ValueError(f"Unknown storage type: {resolved_storage}")

    doc_repo: DocumentRepository | None = document_repository
    if doc_repo is None:
        doc_service = build_document_service(
            storage_type=storage_type,
            data_file=data_file,
            database_url=database_url,
            settings=active_settings,
            ai_service=resolved_ai,
        )
        doc_repo = doc_service._repo

    return ProfileService(
        profile_repository=prof_repo,
        ai_service=resolved_ai,
        document_repository=doc_repo,
    )


def build_recommendation_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    ai_service: AIService | None = None,
    services_bundle: ServicesBundle | None = None,
    profile_service: ProfileService | None = None,
) -> RecommendationService:
    """Instantiate and wire up RecommendationService."""
    active_settings = settings or get_settings()
    resolved_ai = ai_service or build_ai_service(settings=active_settings)

    bundle: ServicesBundle
    if services_bundle is not None:
        bundle = services_bundle
    else:
        services_tuple = build_container(
            storage_type=storage_type,
            data_file=data_file,
            database_url=database_url,
            settings=active_settings,
        )
        bundle = ServicesBundle(
            journey_service=services_tuple[0],
            section_service=services_tuple[1],
            topic_service=services_tuple[2],
            note_service=services_tuple[3],
            progress_service=services_tuple[4],
        )

    prof_service = profile_service or build_profile_service(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
        ai_service=resolved_ai,
    )

    from masar.application.services.recommendation_service import RecommendationService

    return RecommendationService(
        journey_service=bundle.journey_service,
        section_service=bundle.section_service,
        topic_service=bundle.topic_service,
        note_service=bundle.note_service,
        progress_service=bundle.progress_service,
        profile_service=prof_service,
        ai_service=resolved_ai,
    )


def build_assessment_repository(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
) -> AssessmentRepository:
    """Instantiate the configured AssessmentRepository adapter."""
    active_settings = settings or get_settings()
    resolved_storage = (
        storage_type if storage_type is not None else active_settings.storage_type
    )

    if resolved_storage in ("database", "postgres"):
        from masar.infrastructure.database.session import (
            Base,
            get_engine,
            get_session_factory,
        )
        from masar.infrastructure.repositories.database.assessment_repository import (
            SqlAssessmentRepository,
        )

        resolved_db_url = (
            database_url if database_url is not None else active_settings.database_url
        )
        engine = get_engine(resolved_db_url)
        Base.metadata.create_all(bind=engine)
        session_factory = get_session_factory(resolved_db_url)
        db_session = session_factory()
        return SqlAssessmentRepository(db_session)
    if resolved_storage == "json":
        from masar.infrastructure.repositories.json.assessment_repository import (
            JsonAssessmentRepository,
        )

        resolved_data_file = (
            data_file if data_file is not None else active_settings.data_file
        )
        return JsonAssessmentRepository(JsonStorage(resolved_data_file))
    if resolved_storage == "in_memory":
        from masar.infrastructure.repositories.in_memory.assessment_repository import (
            InMemoryAssessmentRepository,
        )

        return InMemoryAssessmentRepository()

    raise ValueError(f"Unknown storage type: {resolved_storage}")


def build_revision_repository(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
) -> RevisionRepository:
    """Instantiate the configured RevisionRepository adapter."""
    active_settings = settings or get_settings()
    resolved_storage = (
        storage_type if storage_type is not None else active_settings.storage_type
    )

    if resolved_storage in ("database", "postgres"):
        from masar.infrastructure.database.session import (
            Base,
            get_engine,
            get_session_factory,
        )
        from masar.infrastructure.repositories.database.revision_repository import (
            SqlRevisionRepository,
        )

        resolved_db_url = (
            database_url if database_url is not None else active_settings.database_url
        )
        engine = get_engine(resolved_db_url)
        Base.metadata.create_all(bind=engine)
        session_factory = get_session_factory(resolved_db_url)
        return SqlRevisionRepository(session_factory())
    if resolved_storage == "json":
        from masar.infrastructure.repositories.json.revision_repository import (
            JsonRevisionRepository,
        )

        resolved_data_file = (
            data_file if data_file is not None else active_settings.data_file
        )
        return JsonRevisionRepository(JsonStorage(resolved_data_file))
    if resolved_storage == "in_memory":
        from masar.infrastructure.repositories.in_memory.revision_repository import (
            InMemoryRevisionRepository,
        )

        return InMemoryRevisionRepository()

    raise ValueError(f"Unknown storage type: {resolved_storage}")


def build_revision_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    services_bundle: ServicesBundle | None = None,
    revision_repository: RevisionRepository | None = None,
    assessment_repository: AssessmentRepository | None = None,
) -> RevisionService:
    """Instantiate and wire up RevisionService."""
    if (
        services_bundle is not None
        and services_bundle.topic_service._revision_service is not None
        and revision_repository is None
    ):
        return services_bundle.topic_service._revision_service

    active_settings = settings or get_settings()
    rev_repo = revision_repository or build_revision_repository(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
    )
    if services_bundle is not None:
        topic_service = services_bundle.topic_service
        return RevisionService(
            revision_repository=rev_repo,
            topic_repository=topic_service._topic_repository,
            section_repository=services_bundle.section_service._section_repository,
            journey_repository=services_bundle.journey_service._repository,
            assessment_repository=assessment_repository,
        )

    services_tuple = build_container(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
        revision_repository=rev_repo,
        assessment_repository=assessment_repository,
    )
    assert services_tuple[2]._revision_service is not None
    return services_tuple[2]._revision_service


def _resolve_topic_detail_services(
    *,
    bundle: ServicesBundle,
    has_external_bundle: bool,
    storage_type: str | None,
    data_file: str | Path | None,
    database_url: str | None,
    settings: Settings,
) -> tuple[LearningObjectiveService, ProjectRequirementService]:
    """Resolve LearningObjectiveService and ProjectRequirementService from a bundle or build them."""
    services_tuple = (
        None
        if has_external_bundle
        else (
            bundle.journey_service,
            bundle.section_service,
            bundle.topic_service,
            bundle.note_service,
            bundle.progress_service,
        )
    )
    objective_service = (
        bundle.learning_objective_service
        or build_learning_objective_service(
            storage_type=storage_type,
            data_file=data_file,
            database_url=database_url,
            settings=settings,
            services_tuple=services_tuple,
        )
    )
    requirement_service = (
        bundle.project_requirement_service
        or build_project_requirement_service(
            storage_type=storage_type,
            data_file=data_file,
            database_url=database_url,
            settings=settings,
            services_tuple=services_tuple,
        )
    )
    return objective_service, requirement_service


def build_revision_generation_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    ai_service: AIService | None = None,
    services_bundle: ServicesBundle | None = None,
    revision_repository: RevisionRepository | None = None,
    assessment_repository: AssessmentRepository | None = None,
) -> RevisionGenerationService:
    """Instantiate and wire up RevisionGenerationService."""
    active_settings = settings or get_settings()
    resolved_ai = ai_service or build_ai_service(settings=active_settings)
    rev_repo = revision_repository
    if (
        rev_repo is None
        and services_bundle is not None
        and services_bundle.topic_service._revision_service is not None
    ):
        rev_repo = services_bundle.topic_service._revision_service._revision_repo
    if rev_repo is None:
        rev_repo = build_revision_repository(
            storage_type=storage_type,
            data_file=data_file,
            database_url=database_url,
            settings=active_settings,
        )

    assess_repo = assessment_repository or build_assessment_repository(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
    )

    bundle: ServicesBundle
    if services_bundle is not None:
        bundle = services_bundle
    else:
        services_tuple = build_container(
            storage_type=storage_type,
            data_file=data_file,
            database_url=database_url,
            settings=active_settings,
            revision_repository=rev_repo,
            assessment_repository=assess_repo,
        )
        bundle = ServicesBundle(
            journey_service=services_tuple[0],
            section_service=services_tuple[1],
            topic_service=services_tuple[2],
            note_service=services_tuple[3],
            progress_service=services_tuple[4],
        )

    objective_service, requirement_service = _resolve_topic_detail_services(
        bundle=bundle,
        has_external_bundle=services_bundle is not None,
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
    )

    return RevisionGenerationService(
        ai_service=resolved_ai,
        revision_repository=rev_repo,
        assessment_repository=assess_repo,
        journey_service=bundle.journey_service,
        section_service=bundle.section_service,
        topic_service=bundle.topic_service,
        note_service=bundle.note_service,
        learning_objective_service=objective_service,
        project_requirement_service=requirement_service,
    )


def build_notification_repository(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
) -> NotificationRepository:
    """Instantiate the configured NotificationRepository adapter."""
    active_settings = settings or get_settings()
    resolved_storage = (
        storage_type if storage_type is not None else active_settings.storage_type
    )

    if resolved_storage in ("database", "postgres"):
        from masar.infrastructure.database.session import (
            Base,
            get_engine,
            get_session_factory,
        )
        from masar.infrastructure.repositories.database.notification_repository import (
            SqlNotificationRepository,
        )

        resolved_db_url = (
            database_url if database_url is not None else active_settings.database_url
        )
        engine = get_engine(resolved_db_url)
        Base.metadata.create_all(bind=engine)
        session_factory = get_session_factory(resolved_db_url)
        return SqlNotificationRepository(session_factory())
    if resolved_storage == "json":
        from masar.infrastructure.repositories.json.notification_repository import (
            JsonNotificationRepository,
        )

        resolved_data_file = (
            data_file if data_file is not None else active_settings.data_file
        )
        return JsonNotificationRepository(JsonStorage(resolved_data_file))
    if resolved_storage == "in_memory":
        from masar.infrastructure.repositories.in_memory.notification_repository import (
            InMemoryNotificationRepository,
        )

        return InMemoryNotificationRepository()

    raise ValueError(f"Unknown storage type: {resolved_storage}")


def build_notification_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    services_bundle: ServicesBundle | None = None,
    notification_repository: NotificationRepository | None = None,
    revision_repository: RevisionRepository | None = None,
) -> NotificationService:
    """Instantiate and wire up NotificationService."""
    active_settings = settings or get_settings()
    notif_repo = notification_repository or build_notification_repository(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
    )
    rev_repo = revision_repository
    if (
        rev_repo is None
        and services_bundle is not None
        and services_bundle.topic_service._revision_service is not None
    ):
        rev_repo = services_bundle.topic_service._revision_service._revision_repo

    bundle: ServicesBundle
    if services_bundle is not None:
        bundle = services_bundle
    else:
        services_tuple = build_container(
            storage_type=storage_type,
            data_file=data_file,
            database_url=database_url,
            settings=active_settings,
            revision_repository=rev_repo,
        )
        bundle = ServicesBundle(
            journey_service=services_tuple[0],
            section_service=services_tuple[1],
            topic_service=services_tuple[2],
            note_service=services_tuple[3],
            progress_service=services_tuple[4],
        )
    if rev_repo is None:
        assert bundle.topic_service._revision_service is not None
        rev_repo = bundle.topic_service._revision_service._revision_repo

    return NotificationService(
        notification_repository=notif_repo,
        revision_repository=rev_repo,
        topic_repository=bundle.topic_service._topic_repository,
        section_repository=bundle.section_service._section_repository,
        journey_repository=bundle.journey_service._repository,
    )


def build_revision_session_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    ai_service: AIService | None = None,
    services_bundle: ServicesBundle | None = None,
    revision_repository: RevisionRepository | None = None,
    assessment_repository: AssessmentRepository | None = None,
    revision_service: RevisionService | None = None,
    revision_generation_service: RevisionGenerationService | None = None,
    assessment_service: AssessmentService | None = None,
    notification_service: NotificationService | None = None,
) -> RevisionSessionService:
    """Instantiate and wire up RevisionSessionService."""
    active_settings = settings or get_settings()
    rev_service = revision_service or build_revision_service(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
        services_bundle=services_bundle,
        revision_repository=revision_repository,
        assessment_repository=assessment_repository,
    )
    rev_repo = revision_repository or rev_service._revision_repo
    assess_repo = assessment_repository or build_assessment_repository(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
    )

    bundle: ServicesBundle
    if services_bundle is not None:
        bundle = services_bundle
    else:
        services_tuple = build_container(
            storage_type=storage_type,
            data_file=data_file,
            database_url=database_url,
            settings=active_settings,
            revision_repository=rev_repo,
            assessment_repository=assess_repo,
        )
        bundle = ServicesBundle(
            journey_service=services_tuple[0],
            section_service=services_tuple[1],
            topic_service=services_tuple[2],
            note_service=services_tuple[3],
            progress_service=services_tuple[4],
        )

    rev_gen = revision_generation_service or build_revision_generation_service(
        settings=active_settings,
        ai_service=ai_service,
        services_bundle=bundle,
        revision_repository=rev_repo,
        assessment_repository=assess_repo,
    )
    assess_svc = assessment_service or build_assessment_service(
        settings=active_settings,
        services_bundle=bundle,
        assessment_repository=assess_repo,
    )
    notif_svc = notification_service or build_notification_service(
        settings=active_settings,
        services_bundle=bundle,
        revision_repository=rev_repo,
    )
    return RevisionSessionService(
        revision_repository=rev_repo,
        revision_service=rev_service,
        revision_generation_service=rev_gen,
        assessment_service=assess_svc,
        topic_repository=bundle.topic_service._topic_repository,
        section_repository=bundle.section_service._section_repository,
        journey_repository=bundle.journey_service._repository,
        notification_service=notif_svc,
    )


def build_assessment_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    services_bundle: ServicesBundle | None = None,
    assessment_repository: AssessmentRepository | None = None,
) -> AssessmentService:
    """Instantiate and wire up AssessmentService."""
    active_settings = settings or get_settings()
    repo = assessment_repository or build_assessment_repository(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
    )
    if services_bundle is not None:
        topic_service = services_bundle.topic_service
        section_service = services_bundle.section_service
        journey_service = services_bundle.journey_service
    else:
        services_tuple = build_container(
            storage_type=storage_type,
            data_file=data_file,
            database_url=database_url,
            settings=active_settings,
        )
        journey_service = services_tuple[0]
        section_service = services_tuple[1]
        topic_service = services_tuple[2]

    return AssessmentService(
        assessment_repository=repo,
        topic_service=topic_service,
        section_service=section_service,
        journey_service=journey_service,
    )


def build_assessment_generation_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    ai_service: AIService | None = None,
    services_bundle: ServicesBundle | None = None,
    assessment_repository: AssessmentRepository | None = None,
) -> AssessmentGenerationService:
    """Instantiate and wire up AssessmentGenerationService."""
    active_settings = settings or get_settings()
    resolved_ai = ai_service or build_ai_service(settings=active_settings)
    repo = assessment_repository or build_assessment_repository(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
    )

    bundle: ServicesBundle
    if services_bundle is not None:
        bundle = services_bundle
    else:
        services_tuple = build_container(
            storage_type=storage_type,
            data_file=data_file,
            database_url=database_url,
            settings=active_settings,
        )
        bundle = ServicesBundle(
            journey_service=services_tuple[0],
            section_service=services_tuple[1],
            topic_service=services_tuple[2],
            note_service=services_tuple[3],
            progress_service=services_tuple[4],
        )

    objective_service, requirement_service = _resolve_topic_detail_services(
        bundle=bundle,
        has_external_bundle=services_bundle is not None,
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
    )

    return AssessmentGenerationService(
        ai_service=resolved_ai,
        journey_service=bundle.journey_service,
        section_service=bundle.section_service,
        topic_service=bundle.topic_service,
        note_service=bundle.note_service,
        assessment_repository=repo,
        learning_objective_service=objective_service,
        project_requirement_service=requirement_service,
    )


def build_learning_objective_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    services_tuple: tuple[
        JourneyService, SectionService, TopicService, NoteService, ProgressService
    ]
    | None = None,
) -> LearningObjectiveService:
    """Instantiate LearningObjectiveService sharing repositories from the active container."""
    active_tuple = services_tuple or build_container(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=settings,
    )
    topic_service = active_tuple[2]
    assert topic_service._objective_repository is not None
    return LearningObjectiveService(
        objective_repository=topic_service._objective_repository,
        topic_repository=topic_service._topic_repository,
        section_repository=topic_service._section_repository,
        journey_repository=topic_service._journey_repository,
        revision_service=topic_service._revision_service,
    )


def build_journey_generation_service(
    settings: Settings | None = None,
    ai_service: AIService | None = None,
) -> JourneyGenerationService:
    """Instantiate JourneyGenerationService wired with the configured AIService."""
    active_settings = settings or get_settings()
    resolved_ai = ai_service or build_ai_service(settings=active_settings)
    return JourneyGenerationService(ai_service=resolved_ai)


def build_journey_structure_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    services_tuple: tuple[
        JourneyService, SectionService, TopicService, NoteService, ProgressService
    ]
    | None = None,
    document_service: DocumentService | None = None,
    journey_generation_service: JourneyGenerationService | None = None,
    ai_service: AIService | None = None,
) -> JourneyStructureService:
    """Instantiate JourneyStructureService sharing container repositories and optional AI/Document services."""
    active_settings = settings or get_settings()
    active_tuple = services_tuple or build_container(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
    )
    objective_service = build_learning_objective_service(
        settings=active_settings, services_tuple=active_tuple
    )
    requirement_service = build_project_requirement_service(
        settings=active_settings, services_tuple=active_tuple
    )
    resolved_ai = ai_service or build_ai_service(settings=active_settings)
    resolved_doc = document_service or build_document_service(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
        ai_service=resolved_ai,
    )
    resolved_gen = journey_generation_service or build_journey_generation_service(
        settings=active_settings,
        ai_service=resolved_ai,
    )
    return JourneyStructureService(
        journey_service=active_tuple[0],
        section_service=active_tuple[1],
        topic_service=active_tuple[2],
        objective_service=objective_service,
        requirement_service=requirement_service,
        note_service=active_tuple[3],
        progress_service=active_tuple[4],
        document_service=resolved_doc,
        journey_generation_service=resolved_gen,
    )


def build_project_requirement_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    services_tuple: tuple[
        JourneyService, SectionService, TopicService, NoteService, ProgressService
    ]
    | None = None,
) -> ProjectRequirementService:
    """Instantiate ProjectRequirementService sharing repositories from the active container."""
    active_tuple = services_tuple or build_container(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=settings,
    )
    topic_service = active_tuple[2]
    assert topic_service._requirement_repository is not None
    return ProjectRequirementService(
        requirement_repository=topic_service._requirement_repository,
        topic_repository=topic_service._topic_repository,
        section_repository=topic_service._section_repository,
        journey_repository=topic_service._journey_repository,
        revision_service=topic_service._revision_service,
    )


def build_profile_export_service(
    storage_type: str | None = None,
    data_file: str | Path | None = None,
    database_url: str | None = None,
    settings: Settings | None = None,
    profile_service: ProfileService | None = None,
    document_repository: DocumentRepository | None = None,
) -> ProfileExportService:
    """Instantiate ProfileExportService wired with the configured FpdfProfilePdfRenderer."""
    from masar.infrastructure.pdf import FpdfProfilePdfRenderer

    active_settings = settings or get_settings()
    resolved_doc_repo = document_repository
    if resolved_doc_repo is None:
        doc_service = build_document_service(
            storage_type=storage_type,
            data_file=data_file,
            database_url=database_url,
            settings=active_settings,
        )
        resolved_doc_repo = doc_service._repo

    resolved_profile_service = profile_service or build_profile_service(
        storage_type=storage_type,
        data_file=data_file,
        database_url=database_url,
        settings=active_settings,
        document_repository=resolved_doc_repo,
    )

    return ProfileExportService(
        profile_service=resolved_profile_service,
        document_repository=resolved_doc_repo,
        pdf_renderer=FpdfProfilePdfRenderer(),
    )




