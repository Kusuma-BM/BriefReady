from datetime import datetime
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from language_utils import count_unicode_words, normalize_output_language
from models import ProjectStatus, UserRole

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

MIN_REQUEST_LENGTH = 30
MAX_REQUEST_LENGTH = 10000
MIN_WORD_COUNT = 5

SupportedLanguage = Literal["English", "Kannada", "Hindi", "Telugu", "Tamil"]


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str = "BriefReady API"
    version: str = "0.1.0"


class AnalyzeRequest(BaseModel):
    client_request: str = Field(
        ...,
        description="Raw client requirements, project email, or discovery notes in any supported language.",
        examples=[
            "We need to build a modern client portal so customers can log in, view project milestones, "
            "download invoices, and message our consultants. It must work great on mobile, connect with "
            "our billing system somehow, and maybe include simple analytics later. Hoping to launch before Q3."
        ],
    )
    output_language: str = Field(
        default="auto",
        description="Desired output language ('auto' for same as input, or English/Kannada/Hindi/Telugu/Tamil).",
    )

    @field_validator("client_request")
    @classmethod
    def validate_client_request(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Client request cannot be empty or whitespace only.")
        if len(cleaned) < MIN_REQUEST_LENGTH:
            raise ValueError(
                f"Client request must be at least {MIN_REQUEST_LENGTH} characters long (got {len(cleaned)})."
            )
        if len(cleaned) > MAX_REQUEST_LENGTH:
            raise ValueError(
                f"Client request must not exceed {MAX_REQUEST_LENGTH} characters (got {len(cleaned)})."
            )
        if count_unicode_words(cleaned) < MIN_WORD_COUNT:
            raise ValueError(
                f"Client request must contain at least {MIN_WORD_COUNT} meaningful words."
            )
        return cleaned

    @field_validator("output_language")
    @classmethod
    def validate_output_language(cls, value: str) -> str:
        return normalize_output_language(value)


class ProjectOverview(BaseModel):
    project_title: str
    client_context: str
    target_timeline: str
    summary: str


class ConfirmedRequirement(BaseModel):
    id: str
    title: str
    description: str
    evidence: str = Field(..., min_length=1, description="Original source phrase from the client request.")
    evidence_translation: str = ""


class UnclearRequirement(BaseModel):
    id: str
    title: str
    description: str
    impact: str
    evidence: str = Field(..., min_length=1, description="Original source phrase from the client request.")
    evidence_translation: str = ""


class MissingRequirement(BaseModel):
    id: str
    title: str
    description: str
    impact: str
    status: Literal["not_specified"] = "not_specified"
    evidence: None = None


class DeliverableItem(BaseModel):
    id: str
    title: str
    owner: str
    completed: bool = False


class ClientQuestion(BaseModel):
    id: str
    question: str
    reason: str
    priority: Literal["high", "medium", "low"] = "medium"


class ClarityScore(BaseModel):
    score: int = Field(..., ge=0, le=100)
    label: str
    note: str


ScopeRiskCategory = Literal[
    "unclear_functionality",
    "timeline_risk",
    "scope_expansion",
    "quality_expectations",
]


ScopeRiskLevel = Literal["high", "medium", "low"]


class VagueTerm(BaseModel):
    term: str
    source_phrase: str
    category: ScopeRiskCategory = "unclear_functionality"
    risk_level: ScopeRiskLevel = "medium"
    reason: str
    impact: str = ""
    clarification_question: str = ""


class Contradiction(BaseModel):
    summary: str
    details: str
    source_phrases: list[str] = Field(..., min_length=2)
    clarification_question: str = ""


class LanguageInfo(BaseModel):
    detected_language: SupportedLanguage = "English"
    output_language: SupportedLanguage = "English"
    is_mixed: bool = False
    languages_detected: list[SupportedLanguage] = ["English"]


class AnalyzeResponse(BaseModel):
    language_info: LanguageInfo = Field(default_factory=LanguageInfo)
    project_overview: ProjectOverview
    confirmed_requirements: list[ConfirmedRequirement]
    unclear_requirements: list[UnclearRequirement]
    missing_requirements: list[MissingRequirement]
    deliverables_checklist: list[DeliverableItem]
    client_questions: list[ClientQuestion]
    clarity_score: ClarityScore
    vague_terms: list[VagueTerm]
    contradictions: list[Contradiction]


class ErrorDetail(BaseModel):
    field: str | None = None
    message: str


class ErrorResponse(BaseModel):
    error: str
    details: list[ErrorDetail] = []


class ExportConfirmedRequirement(BaseModel):
    id: str = ""
    title: str
    description: str = ""
    evidence: str | None = ""
    evidence_translation: str = ""


class ExportUnclearRequirement(BaseModel):
    id: str = ""
    title: str
    description: str = ""
    impact: str = ""
    evidence: str | None = ""
    evidence_translation: str = ""


class ExportMissingRequirement(BaseModel):
    id: str = ""
    title: str
    description: str = ""
    impact: str = ""
    status: str = "not_specified"
    evidence: str | None = None


class ExportBriefRequest(BaseModel):
    language_info: LanguageInfo | None = None
    project_overview: ProjectOverview
    confirmed_requirements: list[ExportConfirmedRequirement] = []
    unclear_requirements: list[ExportUnclearRequirement] = []
    missing_requirements: list[ExportMissingRequirement] = []
    deliverables_checklist: list[DeliverableItem] = []
    client_questions: list[ClientQuestion] = []
    clarity_score: ClarityScore
    vague_terms: list[VagueTerm] = []
    contradictions: list[Contradiction] = []


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    role: UserRole

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Name must be at least 2 characters long.")
        return cleaned

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not EMAIL_PATTERN.match(cleaned):
            raise ValueError("Please provide a valid email address.")
        return cleaned

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if not value or not value.strip():
            raise ValueError("Password cannot be empty or whitespace only.")
        if len(value) < 8:
            raise ValueError("Password must be at least 8 characters long.")
        return value


class LoginRequest(BaseModel):
    email: str = Field(..., max_length=255)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not EMAIL_PATTERN.match(cleaned):
            raise ValueError("Please provide a valid email address.")
        return cleaned

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if not value:
            raise ValueError("Password is required.")
        return value


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: UserRole
    created_at: datetime | None = None


class AuthResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    user: UserPublic


class RoleWorkspaceResponse(BaseModel):
    role: UserRole
    message: str
    user: UserPublic


class ProjectCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=MIN_REQUEST_LENGTH, max_length=MAX_REQUEST_LENGTH)
    preferred_language: str = Field(default="auto")

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Project title must be at least 3 characters long.")
        return cleaned

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Project description cannot be empty or whitespace only.")
        if len(cleaned) < MIN_REQUEST_LENGTH:
            raise ValueError(
                f"Project description must be at least {MIN_REQUEST_LENGTH} characters long (got {len(cleaned)})."
            )
        if len(cleaned) > MAX_REQUEST_LENGTH:
            raise ValueError(
                f"Project description must not exceed {MAX_REQUEST_LENGTH} characters (got {len(cleaned)})."
            )
        if count_unicode_words(cleaned) < MIN_WORD_COUNT:
            raise ValueError(
                f"Project description must contain at least {MIN_WORD_COUNT} meaningful words."
            )
        return cleaned

    @field_validator("preferred_language")
    @classmethod
    def validate_preferred_language(cls, value: str) -> str:
        return normalize_output_language(value)


class ProjectAnalyzeRequest(BaseModel):
    output_language: str | None = None

    @field_validator("output_language")
    @classmethod
    def validate_output_language(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return normalize_output_language(value)


class ClarificationQuestionInput(BaseModel):
    question_text: str = Field(..., min_length=3, max_length=2000)
    reason: str = Field(default="", max_length=1000)
    priority: Literal["high", "medium", "low"] = "medium"

    @field_validator("question_text")
    @classmethod
    def validate_question_text(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Question text must be at least 3 characters long.")
        return cleaned

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str) -> str:
        return value.strip()


class SendQuestionsRequest(BaseModel):
    questions: list[ClarificationQuestionInput] = Field(..., min_length=1, max_length=30)


class QuestionAnswerItem(BaseModel):
    question_id: int = Field(..., ge=1)
    answer_text: str = Field(..., min_length=1, max_length=5000)

    @field_validator("answer_text")
    @classmethod
    def validate_answer_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Answer text cannot be empty.")
        return cleaned


class SubmitAnswersRequest(BaseModel):
    answers: list[QuestionAnswerItem] = Field(..., min_length=1, max_length=50)


class UpdateProjectBriefRequest(BaseModel):
    brief_data: ExportBriefRequest
    finalize: bool = False


class BriefReviewRequest(BaseModel):
    decision: Literal["approve", "request_changes"]
    comment: str = Field(default="", max_length=3000)

    @field_validator("comment")
    @classmethod
    def validate_comment(cls, value: str) -> str:
        return value.strip()


class UpdateProjectStatusRequest(BaseModel):
    status: ProjectStatus


class DeliveryReviewRequest(BaseModel):
    decision: Literal["accept", "request_revisions"]
    comment: str = Field(default="", max_length=3000)

    @field_validator("comment")
    @classmethod
    def validate_comment(cls, value: str) -> str:
        return value.strip()


class DeliveryFileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    delivery_id: int
    project_id: int
    original_filename: str
    mime_type: str
    file_size: int
    created_at: datetime | None = None


class ProjectDeliveryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    developer_id: int
    version_number: int
    title: str
    message: str
    github_url: str | None = None
    live_url: str | None = None
    review_status: str
    revision_comment: str | None = None
    submitted_at: datetime | None = None
    reviewed_at: datetime | None = None
    files: list[DeliveryFileOut] = []


class SignedDownloadResponse(BaseModel):
    download_url: str
    expires_in: int
    original_filename: str


class ClarificationQuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    question_text: str
    reason: str
    priority: str
    answer_text: str | None = None
    created_at: datetime | None = None
    answered_at: datetime | None = None


class ProjectBriefOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    brief_data: dict
    is_finalized: bool
    customer_review_status: str
    customer_feedback: str | None = None
    finalized_at: datetime | None = None
    reviewed_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ProjectSummaryOut(BaseModel):
    id: int
    title: str
    description: str
    preferred_language: str
    status: ProjectStatus
    customer_id: int
    customer_name: str
    developer_id: int | None = None
    developer_name: str | None = None
    has_brief: bool = False
    is_brief_finalized: bool = False
    customer_review_status: str | None = None
    question_count: int = 0
    unanswered_question_count: int = 0
    delivery_count: int = 0
    latest_delivery_status: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ProjectDetailOut(ProjectSummaryOut):
    brief: ProjectBriefOut | None = None
    clarification_questions: list[ClarificationQuestionOut] = []
    deliveries: list[ProjectDeliveryOut] = []
