"""Pydantic validation schemas for raw storage persistence records."""

from typing import Any
from pydantic import BaseModel, ConfigDict, Field


class StorageRecordBase(BaseModel):
    """Base schema for stored JSON persistence records."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="allow")


class StorageJourneyRecord(StorageRecordBase):
    """Schema validating a persisted Journey record."""

    id: int = Field(..., gt=0, description="Unique positive journey ID")
    user_id: int | None = Field(default=None, description="Optional owner user ID")
    title: str = Field(..., min_length=1, max_length=200)
    description: str = Field(default="", max_length=1000)
    goals: list[str] = Field(default_factory=list)
    expected_outcomes: list[str] = Field(default_factory=list)
    estimated_duration: str = Field(default="", max_length=150)
    weekly_study_schedule: str = Field(default="", max_length=500)
    target_skills: list[str] = Field(default_factory=list)
    created_at: str | None = Field(default=None)


class StorageSectionRecord(StorageRecordBase):
    """Schema validating a persisted Section record."""

    id: int = Field(..., gt=0, description="Unique positive section ID")
    journey_id: int = Field(..., gt=0, description="Parent journey ID")
    title: str = Field(..., min_length=1, max_length=200)
    order: int = Field(default=0, ge=0)
    duration: str = Field(default="", max_length=150)
    why_it_matters: str = Field(default="", max_length=2000)
    learning_objectives: list[str] = Field(default_factory=list)
    recommended_priorities: list[str] = Field(default_factory=list)
    created_at: str | None = Field(default=None)


class StorageTopicRecord(StorageRecordBase):
    """Schema validating a persisted Topic / Learning Item record."""

    id: int = Field(..., gt=0, description="Unique positive topic ID")
    section_id: int = Field(..., gt=0, description="Parent section ID")
    title: str = Field(..., min_length=1, max_length=200)
    order: int = Field(default=0, ge=0)
    completed: bool = Field(default=False)
    is_completed: bool | None = Field(default=None)
    item_type: str = Field(default="topic")
    description: str = Field(default="", max_length=2000)
    project_details: dict[str, Any] | None = Field(default=None)
    created_at: str | None = Field(default=None)


class StorageNoteRecord(StorageRecordBase):
    """Schema validating a persisted Note record."""

    id: int = Field(..., gt=0, description="Unique positive note ID")
    topic_id: int = Field(..., gt=0, description="Parent topic ID")
    content: str = Field(..., min_length=1, max_length=5000)
    created_at: str | None = Field(default=None)
    updated_at: str | None = Field(default=None)


class StorageUserRecord(StorageRecordBase):
    """Schema validating a persisted User record."""

    id: int = Field(..., gt=0, description="Unique positive user ID")
    email: str = Field(..., min_length=3, max_length=255)
    hashed_password: str = Field(..., min_length=1)
    is_active: bool = Field(default=True)
    created_at: str | None = Field(default=None)


class StorageDocumentRecord(StorageRecordBase):
    """Schema validating a persisted Document record."""

    id: int = Field(..., gt=0, description="Unique positive document ID")
    user_id: int = Field(..., gt=0, description="Owner user ID")
    filename: str = Field(..., min_length=1, max_length=255)
    file_type: str = Field(..., min_length=1, max_length=20)
    file_size_bytes: int = Field(..., gt=0)
    extracted_text: str = Field(...)
    summary: str | None = Field(default=None)
    extraction_status: str = Field(default="uploaded")
    extraction_error: str | None = Field(default=None)
    last_extracted_at: str | None = Field(default=None)
    extracted_item_count: int = Field(default=0, ge=0)
    created_at: str | None = Field(default=None)


class StorageProfileItemRecord(StorageRecordBase):
    """Schema validating a persisted ProfileItem record."""

    id: int = Field(..., gt=0, description="Unique positive profile item ID")
    user_id: int = Field(..., gt=0, description="Owner user ID")
    category: str = Field(..., min_length=1, max_length=50)
    name: str = Field(..., min_length=1, max_length=200)
    level: str | None = Field(default=None)
    description: str | None = Field(default=None)
    duration: str | None = Field(default=None)
    tools_used: list[str] = Field(default_factory=list)
    is_confirmed: bool = Field(default=False)
    source_type: str = Field(default="manual")
    source_id: int | None = Field(default=None)
    created_at: str | None = Field(default=None)
    updated_at: str | None = Field(default=None)


class StorageConversationRecord(StorageRecordBase):
    """Schema validating a persisted Conversation record."""

    id: int = Field(..., gt=0, description="Unique positive conversation ID")
    user_id: int = Field(..., gt=0, description="Owner user ID")
    title: str = Field(..., min_length=1, max_length=150)
    created_at: str | None = Field(default=None)
    updated_at: str | None = Field(default=None)


class StorageConversationMessageRecord(StorageRecordBase):
    """Schema validating a persisted ConversationMessage record."""

    id: int = Field(..., gt=0, description="Unique positive message ID")
    conversation_id: int = Field(..., gt=0, description="Parent conversation ID")
    role: str = Field(..., min_length=1, max_length=50)
    content: str = Field(..., min_length=1)
    created_at: str | None = Field(default=None)


class StorageActionProposalRecord(StorageRecordBase):
    """Schema validating a persisted ActionProposal record."""

    id: int = Field(..., gt=0, description="Unique positive proposal ID")
    conversation_id: int = Field(..., gt=0, description="Parent conversation ID")
    user_id: int = Field(..., gt=0, description="Owner user ID")
    title: str = Field(..., min_length=1, max_length=200)
    status: str = Field(default="pending")
    actions: list[dict[str, Any]] = Field(default_factory=list)
    results: list[dict[str, Any]] = Field(default_factory=list)
    created_at: str | None = Field(default=None)
    resolved_at: str | None = Field(default=None)


class StorageAssessmentQuestionRecord(StorageRecordBase):
    """Schema validating a persisted AssessmentQuestion record."""

    id: int = Field(..., gt=0)
    assessment_id: int = Field(..., gt=0)
    order_index: int = Field(default=0, ge=0)
    prompt: str = Field(..., min_length=1, max_length=1000)
    options: list[str] = Field(..., min_length=4, max_length=4)
    correct_option_index: int = Field(..., ge=0, le=3)
    explanation: str = Field(..., min_length=1, max_length=2000)
    tested_concept: str = Field(..., min_length=1, max_length=200)
    difficulty: str = Field(default="medium", min_length=1, max_length=20)


class StorageAssessmentRecord(StorageRecordBase):
    """Schema validating a persisted Assessment record."""

    id: int = Field(..., gt=0)
    topic_id: int = Field(..., gt=0)
    user_id: int = Field(..., gt=0)
    title: str = Field(..., min_length=1, max_length=200)
    created_at: str | None = Field(default=None)
    updated_at: str | None = Field(default=None)


class StorageAttemptAnswerRecord(StorageRecordBase):
    """Schema validating a persisted AttemptAnswer record."""

    id: int = Field(..., gt=0)
    attempt_id: int = Field(..., gt=0)
    question_id: int = Field(..., gt=0)
    selected_option_index: int = Field(..., ge=0, le=3)
    is_correct: bool = Field(...)


class StorageAssessmentAttemptRecord(StorageRecordBase):
    """Schema validating a persisted AssessmentAttempt record."""

    id: int = Field(..., gt=0)
    assessment_id: int = Field(..., gt=0)
    user_id: int = Field(..., gt=0)
    score: int = Field(default=0, ge=0)
    total_questions: int = Field(default=0, ge=0)
    percentage: float = Field(default=0.0, ge=0.0, le=100.0)
    passed: bool = Field(default=False)
    status: str = Field(default="completed")
    created_at: str | None = Field(default=None)
    submitted_at: str | None = Field(default=None)


class StorageLearningObjectiveRecord(StorageRecordBase):
    """Schema validating a persisted LearningObjective record."""

    id: int = Field(..., gt=0)
    topic_id: int = Field(..., gt=0)
    description: str = Field(..., min_length=1, max_length=1000)
    is_completed: bool = Field(default=False)
    order: int = Field(default=0, ge=0)
    created_at: str | None = Field(default=None)


class StorageProjectRequirementRecord(StorageRecordBase):
    """Schema validating a persisted ProjectRequirement record."""

    id: int = Field(..., gt=0)
    topic_id: int = Field(..., gt=0)
    description: str = Field(..., min_length=1, max_length=1000)
    requirement_type: str = Field(default="requirement")
    is_completed: bool = Field(default=False)
    order: int = Field(default=0, ge=0)
    created_at: str | None = Field(default=None)


class StorageProfileActivityRecord(StorageRecordBase):
    """Schema validating a persisted ProfileActivity record."""

    id: int = Field(..., gt=0)
    user_id: int = Field(..., gt=0)
    event_type: str = Field(..., min_length=1, max_length=50)
    description: str = Field(..., min_length=1, max_length=500)
    category: str | None = Field(default=None)
    item_id: int | None = Field(default=None)
    document_id: int | None = Field(default=None)
    created_at: str | None = Field(default=None)


class StorageDataSchema(BaseModel):
    """Schema validating the full top-level JSON storage structure."""

    model_config = ConfigDict(extra="allow")

    users: list[StorageUserRecord] = Field(default_factory=list)
    journeys: list[StorageJourneyRecord] = Field(default_factory=list)
    sections: list[StorageSectionRecord] = Field(default_factory=list)
    topics: list[StorageTopicRecord] = Field(default_factory=list)
    notes: list[StorageNoteRecord] = Field(default_factory=list)
    documents: list[StorageDocumentRecord] = Field(default_factory=list)
    profile_items: list[StorageProfileItemRecord] = Field(default_factory=list)
    profile_activities: list[StorageProfileActivityRecord] = Field(default_factory=list)
    conversations: list[StorageConversationRecord] = Field(default_factory=list)
    conversation_messages: list[StorageConversationMessageRecord] = Field(default_factory=list)
    action_proposals: list[StorageActionProposalRecord] = Field(default_factory=list)
    assessments: list[StorageAssessmentRecord] = Field(default_factory=list)
    assessment_questions: list[StorageAssessmentQuestionRecord] = Field(default_factory=list)
    assessment_attempts: list[StorageAssessmentAttemptRecord] = Field(default_factory=list)
    attempt_answers: list[StorageAttemptAnswerRecord] = Field(default_factory=list)
    learning_objectives: list[StorageLearningObjectiveRecord] = Field(default_factory=list)
    project_requirements: list[StorageProjectRequirementRecord] = Field(default_factory=list)




def validate_storage_data(data: dict[str, Any]) -> StorageDataSchema:
    """Validate raw loaded JSON dictionary against the StorageDataSchema."""
    return StorageDataSchema.model_validate(data)
