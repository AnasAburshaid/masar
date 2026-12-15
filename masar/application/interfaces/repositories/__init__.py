"""Repository abstractions package."""

from masar.application.interfaces.repositories.action_proposal_repository import (
    ActionProposalRepository,
)
from masar.application.interfaces.repositories.assessment_repository import (
    AssessmentRepository,
)
from masar.application.interfaces.repositories.conversation_repository import (
    ConversationRepository,
)
from masar.application.interfaces.repositories.document_repository import (
    DocumentRepository,
)
from masar.application.interfaces.repositories.journey_repository import (
    JourneyRepository,
)
from masar.application.interfaces.repositories.learning_objective_repository import (
    LearningObjectiveRepository,
)
from masar.application.interfaces.repositories.note_repository import NoteRepository
from masar.application.interfaces.repositories.notification_repository import (
    NotificationRepository,
)
from masar.application.interfaces.repositories.project_requirement_repository import (
    ProjectRequirementRepository,
)
from masar.application.interfaces.repositories.revision_repository import (
    RevisionRepository,
)
from masar.application.interfaces.repositories.profile_repository import (
    ProfileRepository,
)
from masar.application.interfaces.repositories.section_repository import (
    SectionRepository,
)
from masar.application.interfaces.repositories.topic_repository import TopicRepository
from masar.application.interfaces.repositories.user_repository import UserRepository

__all__ = [
    "ActionProposalRepository",
    "AssessmentRepository",
    "ConversationRepository",
    "DocumentRepository",
    "JourneyRepository",
    "LearningObjectiveRepository",
    "NoteRepository",
    "NotificationRepository",
    "ProfileRepository",
    "ProjectRequirementRepository",
    "RevisionRepository",
    "SectionRepository",
    "TopicRepository",
    "UserRepository",
]
