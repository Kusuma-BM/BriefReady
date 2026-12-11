import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

MIN_REQUEST_LENGTH = 30
MAX_REQUEST_LENGTH = 10000
MIN_WORD_COUNT = 5


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str = "BriefReady API"
    version: str = "0.1.0"


class AnalyzeRequest(BaseModel):
    client_request: str = Field(
        ...,
        description="Raw client requirements, project email, or discovery notes.",
        examples=[
            "We need to build a modern client portal so customers can log in, view project milestones, "
            "download invoices, and message our consultants. It must work great on mobile, connect with "
            "our billing system somehow, and maybe include simple analytics later. Hoping to launch before Q3."
        ],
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
        words = re.findall(r"[A-Za-z]{2,}", cleaned)
        if len(words) < MIN_WORD_COUNT:
            raise ValueError(
                f"Client request must contain at least {MIN_WORD_COUNT} meaningful words."
            )
        return cleaned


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


class UnclearRequirement(BaseModel):
    id: str
    title: str
    description: str
    impact: str
    evidence: str = Field(..., min_length=1, description="Original source phrase from the client request.")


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


class VagueTerm(BaseModel):
    term: str
    source_phrase: str
    reason: str


class Contradiction(BaseModel):
    summary: str
    details: str
    source_phrases: list[str] = Field(..., min_length=2)


class AnalyzeResponse(BaseModel):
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


class ExportUnclearRequirement(BaseModel):
    id: str = ""
    title: str
    description: str = ""
    impact: str = ""
    evidence: str | None = ""


class ExportMissingRequirement(BaseModel):
    id: str = ""
    title: str
    description: str = ""
    impact: str = ""
    status: str = "not_specified"
    evidence: str | None = None


class ExportBriefRequest(BaseModel):
    project_overview: ProjectOverview
    confirmed_requirements: list[ExportConfirmedRequirement] = []
    unclear_requirements: list[ExportUnclearRequirement] = []
    missing_requirements: list[ExportMissingRequirement] = []
    deliverables_checklist: list[DeliverableItem] = []
    client_questions: list[ClientQuestion] = []
    clarity_score: ClarityScore
