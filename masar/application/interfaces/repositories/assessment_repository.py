"""Assessment repository abstraction."""

from abc import ABC, abstractmethod

from masar.domain.models.assessment import Assessment, AssessmentAttempt


class AssessmentRepository(ABC):
    """Abstract repository interface for Assessments and AssessmentAttempts."""

    @abstractmethod
    def add_assessment(self, assessment: Assessment) -> Assessment:
        """Persist a new topic assessment along with its MCQ questions."""

    @abstractmethod
    def get_assessment_by_id(self, assessment_id: int) -> Assessment | None:
        """Retrieve an assessment and its questions by unique identifier."""

    @abstractmethod
    def list_assessments_by_topic(self, topic_id: int, user_id: int) -> list[Assessment]:
        """List all assessments belonging to a user for a specific topic."""

    @abstractmethod
    def list_assessments_by_user(self, user_id: int) -> list[Assessment]:
        """List all assessments created for a specific user."""

    @abstractmethod
    def delete_assessment(self, assessment_id: int) -> bool:
        """Delete an assessment and cascade remove its questions and attempts."""

    @abstractmethod
    def delete_assessments_by_topic(self, topic_id: int) -> int:
        """Delete all assessments associated with a topic and cascade remove their questions and attempts."""

    @abstractmethod
    def add_attempt(self, attempt: AssessmentAttempt) -> AssessmentAttempt:
        """Persist a user assessment attempt along with its submitted answers."""

    @abstractmethod
    def get_attempt_by_id(self, attempt_id: int) -> AssessmentAttempt | None:
        """Retrieve an assessment attempt and its answers by unique identifier."""

    @abstractmethod
    def update_attempt(self, attempt: AssessmentAttempt) -> AssessmentAttempt:
        """Persist updates and submitted answers for an existing assessment attempt."""

    @abstractmethod
    def list_attempts_by_assessment(
        self, assessment_id: int, user_id: int
    ) -> list[AssessmentAttempt]:
        """List all attempts by a user for a specific assessment."""
