"""FastAPI application factory and configuration for Masar."""

import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from masar.config.settings import Settings, get_settings
from masar.domain.exceptions import (
    AccessDeniedError,
    AIAuthenticationError,
    AIConfigurationError,
    AIError,
    AIProviderError,
    AIRateLimitError,
    AITimeoutError,
    AssessmentError,
    AuthenticationError,
    DocumentAccessDeniedError,
    DocumentError,
    DocumentExtractionError,
    DocumentNotFoundError,
    DuplicateNotificationError,
    DuplicateProfileItemError,
    DuplicateRevisionScheduleError,
    EmptyDocumentError,
    EntityNotFoundError,
    FileTooLargeError,
    InsufficientTopicContextError,
    NotificationError,
    ProfileAccessDeniedError,
    ProfileError,
    ProfileItemNotFoundError,
    RecommendationError,
    RevisionError,
    StorageError,
    UnsupportedFileTypeError,
    UserAlreadyExistsError,
    ValidationError,
)
from masar.presentation.api.routes.assessments import router as assessments_router
from masar.presentation.api.routes.auth import router as auth_router
from masar.presentation.api.routes.conversations import router as conversations_router
from masar.presentation.api.routes.documents import router as documents_router
from masar.presentation.api.routes.journeys import router as journeys_router
from masar.presentation.api.routes.learning_objectives import (
    router as learning_objectives_router,
)
from masar.presentation.api.routes.notes import router as notes_router
from masar.presentation.api.routes.notifications import router as notifications_router
from masar.presentation.api.routes.profile import router as profile_router
from masar.presentation.api.routes.progress import router as progress_router
from masar.presentation.api.routes.project_requirements import (
    router as project_requirements_router,
)
from masar.presentation.api.routes.recommendations import router as recommendations_router
from masar.presentation.api.routes.revision import router as revision_router
from masar.presentation.api.routes.root import router as root_router
from masar.presentation.api.routes.sections import router as sections_router
from masar.presentation.api.routes.topics import router as topics_router

_logger = logging.getLogger(__name__)


def _execute_due_revision_scan(fastapi_app: FastAPI, active_settings: Settings) -> None:
    """Run one due-revision detection cycle using an isolated request session scope."""
    if active_settings.storage_type in ("database", "postgres"):
        from masar.container import db_request_scope

        with db_request_scope():
            fastapi_app.state.notification_service.scan_due_revisions_and_notify()
        return

    fastapi_app.state.notification_service.scan_due_revisions_and_notify()


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create, configure, and wire the FastAPI application instance."""
    active_settings = settings or get_settings()
    worker_enabled = (
        active_settings.enable_background_revision_worker
        if active_settings.enable_background_revision_worker is not None
        else active_settings.environment != "testing"
    )

    @asynccontextmanager
    async def lifespan(fastapi_app: FastAPI) -> AsyncIterator[None]:
        if not worker_enabled:
            yield
            return

        async def _worker_loop() -> None:
            while True:
                try:
                    await asyncio.sleep(active_settings.revision_check_interval_seconds)
                    await asyncio.to_thread(
                        _execute_due_revision_scan, fastapi_app, active_settings
                    )
                except asyncio.CancelledError:
                    raise
                except Exception:
                    _logger.exception("Background due-revision scan failed.")

        # Initial startup scan off the event loop before periodic loop begins.
        try:
            await asyncio.to_thread(
                _execute_due_revision_scan, fastapi_app, active_settings
            )
        except Exception:
            _logger.exception("Initial startup due-revision scan failed.")

        worker_task = asyncio.create_task(_worker_loop())
        try:
            yield
        finally:
            worker_task.cancel()
            await asyncio.gather(worker_task, return_exceptions=True)

    app = FastAPI(
        title=active_settings.app_name,
        description="Developer Learning Tracker - REST API and Interactive Documentation",
        version="0.1.0",
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=active_settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition"],
    )

    if active_settings.storage_type in ("database", "postgres"):
        from masar.container import async_db_request_scope

        @app.middleware("http")
        async def _db_request_session_middleware(
            request: Request,
            call_next: Callable[[Request], Awaitable[Response]],
        ) -> Response:
            async with async_db_request_scope():
                return await call_next(request)

    # Register domain exception handlers
    @app.exception_handler(EntityNotFoundError)
    async def entity_not_found_handler(request: Request, exc: EntityNotFoundError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_404_NOT_FOUND,
            content={"detail": str(exc)},
        )

    @app.exception_handler(InsufficientTopicContextError)
    async def insufficient_topic_context_handler(
        request: Request, exc: InsufficientTopicContextError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={
                "detail": str(exc),
                "code": "insufficient_topic_context",
            },
        )

    @app.exception_handler(ValidationError)
    async def validation_error_handler(request: Request, exc: ValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={"detail": str(exc)},
        )

    @app.exception_handler(StorageError)
    async def storage_error_handler(request: Request, exc: StorageError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": f"Storage Error: {exc}"},
        )

    @app.exception_handler(UserAlreadyExistsError)
    async def user_already_exists_handler(request: Request, exc: UserAlreadyExistsError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={"detail": str(exc)},
        )

    @app.exception_handler(AuthenticationError)
    async def authentication_error_handler(request: Request, exc: AuthenticationError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": str(exc)},
            headers={"WWW-Authenticate": "Bearer"},
        )

    @app.exception_handler(AccessDeniedError)
    async def access_denied_handler(request: Request, exc: AccessDeniedError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_403_FORBIDDEN,
            content={"detail": str(exc)},
        )

    @app.exception_handler(AIAuthenticationError)
    async def ai_auth_error_handler(request: Request, exc: AIAuthenticationError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": str(exc)},
        )

    @app.exception_handler(AIRateLimitError)
    async def ai_rate_limit_handler(request: Request, exc: AIRateLimitError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={"detail": str(exc)},
        )

    @app.exception_handler(AITimeoutError)
    async def ai_timeout_handler(request: Request, exc: AITimeoutError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            content={"detail": str(exc)},
        )

    @app.exception_handler(AIConfigurationError)
    async def ai_configuration_handler(request: Request, exc: AIConfigurationError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": str(exc)},
        )

    @app.exception_handler(AIProviderError)
    async def ai_provider_error_handler(request: Request, exc: AIProviderError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_502_BAD_GATEWAY,
            content={"detail": str(exc)},
        )

    @app.exception_handler(AIError)
    async def ai_error_handler(request: Request, exc: AIError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": str(exc)},
        )

    @app.exception_handler(DocumentNotFoundError)
    async def document_not_found_handler(request: Request, exc: DocumentNotFoundError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_404_NOT_FOUND,
            content={"detail": str(exc)},
        )

    @app.exception_handler(DocumentAccessDeniedError)
    async def document_access_denied_handler(request: Request, exc: DocumentAccessDeniedError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_403_FORBIDDEN,
            content={"detail": str(exc)},
        )

    @app.exception_handler(FileTooLargeError)
    async def file_too_large_handler(request: Request, exc: FileTooLargeError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            content={"detail": str(exc)},
        )

    @app.exception_handler(UnsupportedFileTypeError)
    async def unsupported_file_type_handler(request: Request, exc: UnsupportedFileTypeError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            content={"detail": str(exc)},
        )

    @app.exception_handler(DocumentExtractionError)
    async def document_extraction_handler(request: Request, exc: DocumentExtractionError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={"detail": str(exc)},
        )

    @app.exception_handler(EmptyDocumentError)
    async def empty_document_handler(request: Request, exc: EmptyDocumentError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={"detail": str(exc)},
        )

    @app.exception_handler(DocumentError)
    async def document_error_handler(request: Request, exc: DocumentError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={"detail": str(exc)},
        )

    @app.exception_handler(ProfileItemNotFoundError)
    async def profile_item_not_found_handler(request: Request, exc: ProfileItemNotFoundError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_404_NOT_FOUND,
            content={"detail": str(exc)},
        )

    @app.exception_handler(ProfileAccessDeniedError)
    async def profile_access_denied_handler(request: Request, exc: ProfileAccessDeniedError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_403_FORBIDDEN,
            content={"detail": str(exc)},
        )

    @app.exception_handler(DuplicateProfileItemError)
    async def duplicate_profile_item_handler(request: Request, exc: DuplicateProfileItemError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={"detail": str(exc)},
        )

    @app.exception_handler(ProfileError)
    async def profile_error_handler(request: Request, exc: ProfileError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={"detail": str(exc)},
        )

    @app.exception_handler(RecommendationError)
    async def recommendation_error_handler(request: Request, exc: RecommendationError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={"detail": str(exc)},
        )

    @app.exception_handler(AssessmentError)
    async def assessment_error_handler(request: Request, exc: AssessmentError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={"detail": str(exc)},
        )

    @app.exception_handler(DuplicateRevisionScheduleError)
    async def duplicate_revision_schedule_handler(
        request: Request, exc: DuplicateRevisionScheduleError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={"detail": str(exc)},
        )

    @app.exception_handler(RevisionError)
    async def revision_error_handler(request: Request, exc: RevisionError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={"detail": str(exc)},
        )

    @app.exception_handler(DuplicateNotificationError)
    async def duplicate_notification_handler(
        request: Request, exc: DuplicateNotificationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={"detail": str(exc)},
        )

    @app.exception_handler(NotificationError)
    async def notification_error_handler(
        request: Request, exc: NotificationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={"detail": str(exc)},
        )

    # Attach settings and application services to app state
    from masar.application.services.tool_registry import ServicesBundle
    from masar.container import (
        build_action_service,
        build_ai_service,
        build_assessment_generation_service,
        build_assessment_repository,
        build_assessment_service,
        build_container,
        build_conversation_service,
        build_document_service,
        build_journey_structure_service,
        build_learning_objective_service,
        build_notification_repository,
        build_notification_service,
        build_profile_service,
        build_project_requirement_service,
        build_recommendation_service,
        build_revision_generation_service,
        build_revision_repository,
        build_revision_service,
        build_revision_session_service,
        build_user_service,
    )

    app.state.settings = active_settings
    assessment_repo = build_assessment_repository(settings=active_settings)
    revision_repo = build_revision_repository(settings=active_settings)
    services_tuple = build_container(
        settings=active_settings,
        revision_repository=revision_repo,
        assessment_repository=assessment_repo,
    )
    app.state.services = services_tuple
    app.state.user_service = build_user_service(settings=active_settings)
    ai_service = build_ai_service(settings=active_settings)
    app.state.ai_service = ai_service

    document_service = build_document_service(
        settings=active_settings, ai_service=ai_service
    )
    app.state.document_service = document_service

    profile_service = build_profile_service(
        settings=active_settings,
        ai_service=ai_service,
        document_repository=document_service._repo,
    )
    document_service._profile_repo = profile_service._repo
    app.state.profile_service = profile_service

    learning_objective_service = build_learning_objective_service(
        settings=active_settings, services_tuple=services_tuple
    )
    project_requirement_service = build_project_requirement_service(
        settings=active_settings, services_tuple=services_tuple
    )
    journey_structure_service = build_journey_structure_service(
        settings=active_settings,
        services_tuple=services_tuple,
        document_service=document_service,
        ai_service=ai_service,
    )
    app.state.journey_structure_service = journey_structure_service

    bundle = ServicesBundle(
        journey_service=services_tuple[0],
        section_service=services_tuple[1],
        topic_service=services_tuple[2],
        note_service=services_tuple[3],
        progress_service=services_tuple[4],
        profile_service=profile_service,
        learning_objective_service=learning_objective_service,
        project_requirement_service=project_requirement_service,
        journey_structure_service=journey_structure_service,
    )
    action_service = build_action_service(
        settings=active_settings, services_bundle=bundle
    )
    app.state.action_service = action_service

    app.state.conversation_service = build_conversation_service(
        settings=active_settings,
        ai_service=ai_service,
        action_service=action_service,
        services_bundle=bundle,
        document_repository=document_service._repo,
        profile_repository=profile_service._repo,
    )

    app.state.recommendation_service = build_recommendation_service(
        settings=active_settings,
        ai_service=ai_service,
        services_bundle=bundle,
        profile_service=profile_service,
    )

    app.state.assessment_service = build_assessment_service(
        settings=active_settings,
        services_bundle=bundle,
        assessment_repository=assessment_repo,
    )
    app.state.assessment_generation_service = build_assessment_generation_service(
        settings=active_settings,
        ai_service=ai_service,
        services_bundle=bundle,
        assessment_repository=assessment_repo,
    )
    app.state.revision_service = build_revision_service(
        settings=active_settings,
        services_bundle=bundle,
        assessment_repository=assessment_repo,
    )
    revision_generation_service = build_revision_generation_service(
        settings=active_settings,
        ai_service=ai_service,
        services_bundle=bundle,
        revision_repository=revision_repo,
        assessment_repository=assessment_repo,
    )
    app.state.revision_generation_service = revision_generation_service

    notification_repo = build_notification_repository(settings=active_settings)
    notification_service = build_notification_service(
        settings=active_settings,
        services_bundle=bundle,
        notification_repository=notification_repo,
        revision_repository=revision_repo,
    )
    app.state.notification_service = notification_service

    app.state.revision_session_service = build_revision_session_service(
        settings=active_settings,
        ai_service=ai_service,
        services_bundle=bundle,
        revision_repository=revision_repo,
        assessment_repository=assessment_repo,
        revision_service=app.state.revision_service,
        revision_generation_service=revision_generation_service,
        assessment_service=app.state.assessment_service,
        notification_service=notification_service,
    )

    # Include routers
    app.include_router(root_router)
    app.include_router(auth_router)
    app.include_router(assessments_router)
    app.include_router(revision_router)
    app.include_router(notifications_router)
    app.include_router(conversations_router)
    app.include_router(documents_router)
    app.include_router(profile_router)
    app.include_router(recommendations_router)
    app.include_router(journeys_router)
    app.include_router(sections_router)
    app.include_router(topics_router)
    app.include_router(learning_objectives_router)
    app.include_router(project_requirements_router)
    app.include_router(notes_router)
    app.include_router(progress_router)

    return app


# Module-level default application instance for ASGI servers
app = create_app()
