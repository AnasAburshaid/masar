"""FastAPI route handlers for user learning knowledge profile management and AI extraction."""

from typing import Annotated
from fastapi import APIRouter, Depends, Path, Response, status

from masar.application.schemas.profile import (
    CompletenessSectionSchema,
    LearningProfileResponseSchema,
    ProfileActivitySchema,
    ProfileBioUpdateSchema,
    ProfileCompletenessReportSchema,
    ProfileExtractionConflictSchema,
    ProfileExtractionResponseSchema,
    ProfileIntelligenceResponseSchema,
    ProfileItemCreateSchema,
    ProfileItemSchema,
    ProfileItemUpdateSchema,
    ProfileMaintenanceSuggestionSchema,
    ProfileTimelineSummarySchema,
)
from masar.application.services.profile_export_service import ProfileExportService
from masar.application.services.profile_service import ProfileService
from masar.domain.models import User
from masar.presentation.api.dependencies import (
    get_current_user,
    get_profile_export_service,
    get_profile_service,
)

router = APIRouter(prefix="/profile", tags=["Learning Profile"])


@router.get(
    "",
    response_model=LearningProfileResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Retrieve current user's complete learning profile",
)
def get_user_profile(
    profile_service: Annotated[ProfileService, Depends(get_profile_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> LearningProfileResponseSchema:
    """Get the authenticated user's confirmed and AI-inferred learning profile."""
    profile = profile_service.get_profile(user_id=current_user.id or 1)
    return LearningProfileResponseSchema.model_validate(profile)


@router.put(
    "/bio",
    response_model=LearningProfileResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Update user's professional bio",
)
def update_profile_bio(
    payload: ProfileBioUpdateSchema,
    profile_service: Annotated[ProfileService, Depends(get_profile_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> LearningProfileResponseSchema:
    """Update high-level background / bio in the user's profile."""
    profile_service.update_bio(user_id=current_user.id or 1, bio=payload.bio)
    profile = profile_service.get_profile(user_id=current_user.id or 1)
    return LearningProfileResponseSchema.model_validate(profile)


@router.post(
    "/items",
    response_model=ProfileItemSchema,
    status_code=status.HTTP_201_CREATED,
    summary="Add a new profile item (skill, tech, language, experience, project, education, or goal)",
)
def add_profile_item(
    payload: ProfileItemCreateSchema,
    profile_service: Annotated[ProfileService, Depends(get_profile_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ProfileItemSchema:
    """Add a structured profile entry to the user's Knowledge Profile."""
    item = profile_service.add_item(
        user_id=current_user.id or 1,
        name=payload.name,
        category=payload.category,
        level=payload.level,
        description=payload.description,
        duration=payload.duration,
        tools_used=payload.tools_used,
        organization=payload.organization,
        role=payload.role,
        start_date=payload.start_date,
        end_date=payload.end_date,
        is_current=payload.is_current,
        highlights=payload.highlights,
        status=payload.status,
        is_confirmed=payload.is_confirmed,
        source_type="manual",
    )
    return ProfileItemSchema.model_validate(item)


@router.put(
    "/items/{item_id}",
    response_model=ProfileItemSchema,
    status_code=status.HTTP_200_OK,
    summary="Update an existing profile item",
)
def update_profile_item(
    payload: ProfileItemUpdateSchema,
    profile_service: Annotated[ProfileService, Depends(get_profile_service)],
    current_user: Annotated[User, Depends(get_current_user)],
    item_id: int = Path(..., ge=1, description="ID of the profile item"),
) -> ProfileItemSchema:
    """Modify structured fields, category, level, or confirmation status of a profile item."""
    item = profile_service.update_item(
        user_id=current_user.id or 1,
        item_id=item_id,
        name=payload.name,
        category=payload.category,
        level=payload.level,
        description=payload.description,
        duration=payload.duration,
        tools_used=payload.tools_used,
        organization=payload.organization,
        role=payload.role,
        start_date=payload.start_date,
        end_date=payload.end_date,
        is_current=payload.is_current,
        highlights=payload.highlights,
        status=payload.status,
        is_confirmed=payload.is_confirmed,
    )
    return ProfileItemSchema.model_validate(item)


@router.post(
    "/items/{item_id}/confirm",
    response_model=ProfileItemSchema,
    status_code=status.HTTP_200_OK,
    summary="Confirm an AI-inferred profile item",
)
def confirm_profile_item(
    profile_service: Annotated[ProfileService, Depends(get_profile_service)],
    current_user: Annotated[User, Depends(get_current_user)],
    item_id: int = Path(..., ge=1, description="ID of the profile item"),
) -> ProfileItemSchema:
    """Approve and confirm an AI-inferred skill or knowledge item."""
    item = profile_service.confirm_item(user_id=current_user.id or 1, item_id=item_id)
    return ProfileItemSchema.model_validate(item)


@router.delete(
    "/items/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a profile item",
)
def delete_profile_item(
    profile_service: Annotated[ProfileService, Depends(get_profile_service)],
    current_user: Annotated[User, Depends(get_current_user)],
    item_id: int = Path(..., ge=1, description="ID of the profile item"),
) -> Response:
    """Remove a profile item from user profile."""
    profile_service.delete_item(user_id=current_user.id or 1, item_id=item_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/extract/document/{document_id}",
    response_model=ProfileExtractionResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Extract profile skills and knowledge from an uploaded document",
)
def extract_profile_from_document(
    profile_service: Annotated[ProfileService, Depends(get_profile_service)],
    current_user: Annotated[User, Depends(get_current_user)],
    document_id: int = Path(..., ge=1, description="ID of the uploaded document"),
) -> ProfileExtractionResponseSchema:
    """Analyze a document and extract skills, experience, and goals awaiting user review."""
    report = profile_service.extract_from_document_with_report(
        user_id=current_user.id or 1,
        document_id=document_id,
    )
    return ProfileExtractionResponseSchema(
        extracted_items=[ProfileItemSchema.model_validate(i) for i in report.extracted_items],
        skipped_duplicates=report.skipped_duplicates,
        ignored_unknown=report.ignored_unknown,
        potential_conflicts=[
            ProfileExtractionConflictSchema(
                name=c.name,
                category=c.category,
                existing_summary=c.existing_summary,
                extracted_summary=c.extracted_summary,
                reason=c.reason,
            )
            for c in report.potential_conflicts
        ],
        source_type="document",
        source_id=document_id,
    )


@router.get(
    "/intelligence",
    response_model=ProfileIntelligenceResponseSchema,
    status_code=status.HTTP_200_OK,
    summary="Retrieve profile completeness, quality suggestions, timeline stats, and activity history",
)
def get_profile_intelligence(
    profile_service: Annotated[ProfileService, Depends(get_profile_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> ProfileIntelligenceResponseSchema:
    """Analyze the user's Knowledge Profile completeness, potential duplicates/conflicts, and recent history."""
    report = profile_service.get_intelligence(user_id=current_user.id or 1)
    return ProfileIntelligenceResponseSchema(
        completeness=ProfileCompletenessReportSchema(
            score=report.completeness.score,
            strong_sections=report.completeness.strong_sections,
            partial_sections=report.completeness.partial_sections,
            missing_sections=report.completeness.missing_sections,
            total_sections=report.completeness.total_sections,
            sections=[
                CompletenessSectionSchema(
                    id=s.id,
                    label=s.label,
                    status=s.status,
                    summary=s.summary,
                    detail=s.detail,
                    action_label=s.action_label,
                    action_section=s.action_section,
                )
                for s in report.completeness.sections
            ],
        ),
        suggestions=[
            ProfileMaintenanceSuggestionSchema(
                id=m.id,
                kind=m.kind,
                severity=m.severity,
                title=m.title,
                description=m.description,
                item_ids=m.item_ids,
                recommended_action=m.recommended_action,
            )
            for m in report.suggestions
        ],
        timeline=ProfileTimelineSummarySchema(
            current_count=report.timeline.current_count,
            historical_count=report.timeline.historical_count,
            confirmed_count=report.timeline.confirmed_count,
            pending_count=report.timeline.pending_count,
        ),
        activities=[ProfileActivitySchema.model_validate(a) for a in report.activities],
    )


@router.get(
    "/export/pdf",
    status_code=status.HTTP_200_OK,
    summary="Export the current user's Knowledge Profile as a formatted PDF",
    responses={
        200: {
            "content": {"application/pdf": {}},
            "description": "Downloadable multi-page Knowledge Profile PDF document.",
        }
    },
)
def export_profile_pdf(
    export_service: Annotated[ProfileExportService, Depends(get_profile_export_service)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Response:
    """Generate and return the authenticated user's verified Knowledge Profile as a PDF."""
    pdf_bytes, filename = export_service.export_pdf(user=current_user)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )
