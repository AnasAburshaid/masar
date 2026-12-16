"""Domain models package."""

from masar.domain.models.action import ActionProposal, ActionResult, ProposedAction
from masar.domain.models.ai import AIResponse, AIUsage, ChatMessage
from masar.domain.models.assessment import (
    Assessment,
    AssessmentAttempt,
    AssessmentQuestion,
    AttemptAnswer,
)
from masar.domain.models.conversation import Conversation, ConversationMessage
from masar.domain.models.document import Document
from masar.domain.models.journey import Journey
from masar.domain.models.learning_objective import LearningObjective
from masar.domain.models.note import Note
from masar.domain.models.notification import Notification
from masar.domain.models.profile import LearningProfile, ProfileActivity, ProfileItem
from masar.domain.models.revision import Flashcard, ReviewRecord, RevisionSchedule
from masar.domain.models.revision_session import RevisionSession
from masar.domain.models.progress import ItemProgress, Progress
from masar.domain.models.project_details import ProjectDetails
from masar.domain.models.project_requirement import ProjectRequirement
from masar.domain.models.recommendation import (
    AdaptiveLearningSummary,
    KnowledgeGap,
    Recommendation,
)
from masar.domain.models.section import Section
from masar.domain.models.topic import Topic
from masar.domain.models.user import User

__all__ = [
    "AIResponse",
    "AIUsage",
    "ActionProposal",
    "ActionResult",
    "AdaptiveLearningSummary",
    "Assessment",
    "AssessmentAttempt",
    "AssessmentQuestion",
    "AttemptAnswer",
    "ChatMessage",
    "Conversation",
    "ConversationMessage",
    "Document",
    "ItemProgress",
    "Journey",
    "KnowledgeGap",
    "Flashcard",
    "LearningObjective",
    "LearningProfile",
    "Notification",
    "ReviewRecord",
    "RevisionSchedule",
    "RevisionSession",
    "Note",
    "ProfileActivity",
    "ProfileItem",
    "Progress",
    "ProjectDetails",
    "ProjectRequirement",
    "ProposedAction",
    "Recommendation",
    "Section",
    "Topic",
    "User",
]
