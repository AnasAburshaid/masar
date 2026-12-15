"""In-memory repositories package."""

from masar.infrastructure.repositories.in_memory.action_proposal_repository import (
    InMemoryActionProposalRepository,
)
from masar.infrastructure.repositories.in_memory.assessment_repository import (
    InMemoryAssessmentRepository,
)
from masar.infrastructure.repositories.in_memory.conversation_repository import (
    InMemoryConversationRepository,
)
from masar.infrastructure.repositories.in_memory.document_repository import (
    InMemoryDocumentRepository,
)
from masar.infrastructure.repositories.in_memory.journey_repository import (
    InMemoryJourneyRepository,
)
from masar.infrastructure.repositories.in_memory.learning_objective_repository import (
    InMemoryLearningObjectiveRepository,
)
from masar.infrastructure.repositories.in_memory.note_repository import (
    InMemoryNoteRepository,
)
from masar.infrastructure.repositories.in_memory.notification_repository import (
    InMemoryNotificationRepository,
)
from masar.infrastructure.repositories.in_memory.profile_repository import (
    InMemoryProfileRepository,
)
from masar.infrastructure.repositories.in_memory.project_requirement_repository import (
    InMemoryProjectRequirementRepository,
)
from masar.infrastructure.repositories.in_memory.revision_repository import (
    InMemoryRevisionRepository,
)
from masar.infrastructure.repositories.in_memory.section_repository import (
    InMemorySectionRepository,
)
from masar.infrastructure.repositories.in_memory.topic_repository import (
    InMemoryTopicRepository,
)
from masar.infrastructure.repositories.in_memory.user_repository import (
    InMemoryUserRepository,
)

__all__ = [
    "InMemoryActionProposalRepository",
    "InMemoryAssessmentRepository",
    "InMemoryConversationRepository",
    "InMemoryDocumentRepository",
    "InMemoryJourneyRepository",
    "InMemoryLearningObjectiveRepository",
    "InMemoryNoteRepository",
    "InMemoryNotificationRepository",
    "InMemoryProfileRepository",
    "InMemoryProjectRequirementRepository",
    "InMemoryRevisionRepository",
    "InMemorySectionRepository",
    "InMemoryTopicRepository",
    "InMemoryUserRepository",
]

