from datetime import datetime, timezone
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session, joinedload

from ai_service import (
    AIConfigurationError,
    AIRateLimitError,
    AIServiceError,
    AITimeoutError,
    analyze_with_adaption,
)
from auth_service import get_current_user, require_roles
from config import get_settings
from database import get_db
from models import (
    ClarificationQuestion,
    DeliveryFile,
    Project,
    ProjectBrief,
    ProjectDelivery,
    ProjectStatus,
    User,
    UserRole,
)
from schemas import (
    BriefReviewRequest,
    ClarificationQuestionOut,
    DeliveryReviewRequest,
    ErrorResponse,
    ProjectAnalyzeRequest,
    ProjectBriefOut,
    ProjectCreateRequest,
    ProjectDeliveryOut,
    ProjectDetailOut,
    ProjectSummaryOut,
    SendQuestionsRequest,
    SignedDownloadResponse,
    SubmitAnswersRequest,
    UpdateProjectBriefRequest,
    UpdateProjectStatusRequest,
)
from storage_service import (
    FileValidationError,
    StorageConfigurationError,
    StorageServiceError,
    build_storage_object_path,
    create_signed_download_url,
    delete_delivery_objects,
    new_delivery_batch_id,
    upload_delivery_object,
    validate_delivery_files,
)

router = APIRouter(prefix="/api/projects", tags=["Projects"])

DEVELOPER_ALLOWED_TRANSITIONS: dict[ProjectStatus, set[ProjectStatus]] = {
    ProjectStatus.ASSIGNED: {ProjectStatus.CLARIFICATION},
    ProjectStatus.BRIEF_APPROVED: {ProjectStatus.IN_PROGRESS},
}

CUSTOMER_VISIBLE_REVIEW_STATES = {"changes_requested", "approved"}


def _validate_optional_http_url(raw_url: str, field_label: str) -> str | None:
    cleaned = (raw_url or "").strip()
    if not cleaned:
        return None
    if len(cleaned) > 500:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{field_label} must not exceed 500 characters.",
        )
    parsed = urlparse(cleaned)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{field_label} must be a valid http:// or https:// URL.",
        )
    return cleaned


def _get_project_or_404(db: Session, project_id: int) -> Project:
    project = (
        db.query(Project)
        .options(
            joinedload(Project.customer),
            joinedload(Project.developer),
            joinedload(Project.brief),
            joinedload(Project.clarification_questions),
            joinedload(Project.deliveries).joinedload(ProjectDelivery.files),
        )
        .filter(Project.id == project_id)
        .first()
    )
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project {project_id} was not found.",
        )
    return project


def _require_project_customer(project: Project, user: User) -> None:
    if user.role != UserRole.CUSTOMER or project.customer_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the customer who owns this project can perform this action.",
        )


def _require_assigned_developer(project: Project, user: User) -> None:
    if user.role != UserRole.DEVELOPER or project.developer_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the developer assigned to this project can manage it.",
        )


def _is_brief_visible_to_viewer(project: Project, viewer: User) -> bool:
    if project.brief is None:
        return False
    if viewer.role == UserRole.DEVELOPER:
        return project.developer_id == viewer.id
    return bool(
        project.brief.is_finalized
        or project.brief.customer_review_status in CUSTOMER_VISIBLE_REVIEW_STATES
    )


def _serialize_summary(project: Project, viewer: User) -> ProjectSummaryOut:
    questions = list(project.clarification_questions or [])
    unanswered_count = sum(1 for q in questions if not (q.answer_text or "").strip())
    brief_visible = _is_brief_visible_to_viewer(project, viewer)
    can_view_deliveries = (
        (viewer.role == UserRole.CUSTOMER and project.customer_id == viewer.id)
        or (viewer.role == UserRole.DEVELOPER and project.developer_id == viewer.id)
    )
    deliveries = list(project.deliveries or []) if can_view_deliveries else []
    latest_delivery_status = deliveries[0].review_status if deliveries else None
    return ProjectSummaryOut(
        id=project.id,
        title=project.title,
        description=project.description,
        preferred_language=project.preferred_language,
        status=project.status,
        customer_id=project.customer_id,
        customer_name=project.customer.name if project.customer else "Customer",
        developer_id=project.developer_id,
        developer_name=project.developer.name if project.developer else None,
        has_brief=brief_visible,
        is_brief_finalized=bool(project.brief and project.brief.is_finalized),
        customer_review_status=project.brief.customer_review_status if project.brief else None,
        question_count=len(questions),
        unanswered_question_count=unanswered_count,
        delivery_count=len(deliveries),
        latest_delivery_status=latest_delivery_status,
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


def _serialize_detail(project: Project, viewer: User) -> ProjectDetailOut:
    summary = _serialize_summary(project, viewer)
    can_view_private = (
        (viewer.role == UserRole.CUSTOMER and project.customer_id == viewer.id)
        or (viewer.role == UserRole.DEVELOPER and project.developer_id == viewer.id)
    )
    questions = (
        [ClarificationQuestionOut.model_validate(q) for q in project.clarification_questions]
        if can_view_private
        else []
    )
    deliveries = (
        [ProjectDeliveryOut.model_validate(d) for d in project.deliveries]
        if can_view_private
        else []
    )
    brief = (
        ProjectBriefOut.model_validate(project.brief)
        if _is_brief_visible_to_viewer(project, viewer)
        else None
    )
    return ProjectDetailOut(
        **summary.model_dump(),
        brief=brief,
        clarification_questions=questions,
        deliveries=deliveries,
    )


@router.post(
    "",
    response_model=ProjectDetailOut,
    status_code=status.HTTP_201_CREATED,
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
    summary="Submit a new customer project request",
)
def create_project(
    payload: ProjectCreateRequest,
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
    db: Session = Depends(get_db),
) -> ProjectDetailOut:
    """Create a new Open project owned by the authenticated customer."""
    project = Project(
        customer_id=current_user.id,
        title=payload.title,
        description=payload.description,
        preferred_language=payload.preferred_language,
        status=ProjectStatus.OPEN,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    loaded = _get_project_or_404(db, project.id)
    return _serialize_detail(loaded, current_user)


@router.get(
    "",
    response_model=list[ProjectSummaryOut],
    responses={401: {"model": ErrorResponse}},
    summary="List projects owned by customer or assigned to developer",
)
def list_my_projects(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ProjectSummaryOut]:
    """Return projects submitted by the customer or assigned to the developer."""
    query = db.query(Project).options(
        joinedload(Project.customer),
        joinedload(Project.developer),
        joinedload(Project.brief),
        joinedload(Project.clarification_questions),
        joinedload(Project.deliveries).joinedload(ProjectDelivery.files),
    )
    if current_user.role == UserRole.CUSTOMER:
        query = query.filter(Project.customer_id == current_user.id)
    else:
        query = query.filter(Project.developer_id == current_user.id)

    projects = query.order_by(Project.created_at.desc(), Project.id.desc()).all()
    return [_serialize_summary(project, current_user) for project in projects]


@router.get(
    "/available",
    response_model=list[ProjectSummaryOut],
    responses={401: {"model": ErrorResponse}, 403: {"model": ErrorResponse}},
    summary="List unassigned Open projects for developers",
)
def list_available_projects(
    current_user: User = Depends(require_roles(UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
) -> list[ProjectSummaryOut]:
    """Return all Open unassigned project requests."""
    projects = (
        db.query(Project)
        .options(
            joinedload(Project.customer),
            joinedload(Project.developer),
            joinedload(Project.brief),
            joinedload(Project.clarification_questions),
        )
        .filter(
            Project.status == ProjectStatus.OPEN,
            Project.developer_id.is_(None),
        )
        .order_by(Project.created_at.desc(), Project.id.desc())
        .all()
    )
    return [_serialize_summary(project, current_user) for project in projects]


@router.post(
    "/{project_id}/accept",
    response_model=ProjectDetailOut,
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
    },
    summary="Atomically accept an unassigned Open project",
)
def accept_project(
    project_id: int,
    current_user: User = Depends(require_roles(UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
) -> ProjectDetailOut:
    """Assign the project to the authenticated developer if it is still Open and unassigned."""
    updated_rows = (
        db.query(Project)
        .filter(
            Project.id == project_id,
            Project.developer_id.is_(None),
            Project.status == ProjectStatus.OPEN,
        )
        .update(
            {
                Project.developer_id: current_user.id,
                Project.status: ProjectStatus.ASSIGNED,
                Project.updated_at: datetime.now(timezone.utc),
            },
            synchronize_session=False,
        )
    )
    db.commit()

    if updated_rows == 0:
        existing = db.query(Project).filter(Project.id == project_id).first()
        if existing is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Project {project_id} was not found.",
            )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This project has already been accepted by another developer.",
        )

    project = _get_project_or_404(db, project_id)
    return _serialize_detail(project, current_user)


@router.get(
    "/{project_id}",
    response_model=ProjectDetailOut,
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
    },
    summary="Get full project details for authorized customer or developer",
)
def get_project_detail(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectDetailOut:
    """Fetch project details, questions, and brief subject to ownership and assignment."""
    project = _get_project_or_404(db, project_id)

    if current_user.role == UserRole.CUSTOMER:
        _require_project_customer(project, current_user)
    elif current_user.role == UserRole.DEVELOPER:
        is_unassigned_open = project.developer_id is None and project.status == ProjectStatus.OPEN
        if project.developer_id != current_user.id and not is_unassigned_open:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This project is assigned to another developer.",
            )

    return _serialize_detail(project, current_user)


@router.post(
    "/{project_id}/analyze",
    response_model=ProjectDetailOut,
    responses={
        400: {"model": ErrorResponse},
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
        502: {"model": ErrorResponse},
        503: {"model": ErrorResponse},
        504: {"model": ErrorResponse},
    },
    summary="Run BriefReady AI analysis on the customer's project description",
)
async def analyze_project(
    project_id: int,
    payload: ProjectAnalyzeRequest | None = None,
    current_user: User = Depends(require_roles(UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
) -> ProjectDetailOut:
    """Run existing Adaption Labs analysis and persist result in ProjectBrief."""
    project = _get_project_or_404(db, project_id)
    _require_assigned_developer(project, current_user)

    if project.status not in {ProjectStatus.ASSIGNED, ProjectStatus.CLARIFICATION}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"AI analysis can only run in Assigned or Clarification status (current: {project.status.value}).",
        )

    target_language = (
        payload.output_language
        if payload is not None and payload.output_language is not None
        else project.preferred_language
    ) or "auto"

    try:
        analysis = await analyze_with_adaption(
            project.description,
            output_language=target_language,
        )
    except AIConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except AIRateLimitError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc
    except AITimeoutError as exc:
        raise HTTPException(status_code=status.HTTP_504_GATEWAY_TIMEOUT, detail=str(exc)) from exc
    except AIServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    brief_payload = analysis.model_dump(mode="json")
    if project.brief is None:
        project_brief = ProjectBrief(
            project_id=project.id,
            brief_data=brief_payload,
            is_finalized=False,
            customer_review_status="pending",
            customer_feedback=None,
        )
        db.add(project_brief)
    else:
        project.brief.brief_data = brief_payload
        project.brief.is_finalized = False
        project.brief.customer_review_status = "pending"
        project.brief.customer_feedback = None
        project.brief.finalized_at = None
        project.brief.reviewed_at = None

    db.commit()
    refreshed = _get_project_or_404(db, project_id)
    return _serialize_detail(refreshed, current_user)


@router.post(
    "/{project_id}/questions",
    response_model=ProjectDetailOut,
    responses={
        400: {"model": ErrorResponse},
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
    summary="Send selected or edited clarification questions to the customer",
)
def send_clarification_questions(
    project_id: int,
    payload: SendQuestionsRequest,
    current_user: User = Depends(require_roles(UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
) -> ProjectDetailOut:
    """Persist clarification questions in PostgreSQL and transition Assigned -> Clarification."""
    project = _get_project_or_404(db, project_id)
    _require_assigned_developer(project, current_user)

    if project.status not in {ProjectStatus.ASSIGNED, ProjectStatus.CLARIFICATION}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Clarification questions can only be sent in Assigned or Clarification status (current: {project.status.value}).",
        )

    for item in payload.questions:
        db.add(
            ClarificationQuestion(
                project_id=project.id,
                question_text=item.question_text,
                reason=item.reason,
                priority=item.priority,
            )
        )

    if project.status == ProjectStatus.ASSIGNED:
        project.status = ProjectStatus.CLARIFICATION

    db.commit()
    refreshed = _get_project_or_404(db, project_id)
    return _serialize_detail(refreshed, current_user)


@router.post(
    "/{project_id}/questions/answers",
    response_model=ProjectDetailOut,
    responses={
        400: {"model": ErrorResponse},
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
    summary="Submit customer answers to clarification questions",
)
def submit_question_answers(
    project_id: int,
    payload: SubmitAnswersRequest,
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
    db: Session = Depends(get_db),
) -> ProjectDetailOut:
    """Allow the owning customer to answer sent clarification questions."""
    project = _get_project_or_404(db, project_id)
    _require_project_customer(project, current_user)

    if project.status != ProjectStatus.CLARIFICATION:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Answers can only be submitted during Clarification status (current: {project.status.value}).",
        )

    questions_by_id = {q.id: q for q in project.clarification_questions}
    for answer in payload.answers:
        if answer.question_id not in questions_by_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Clarification question {answer.question_id} was not found for this project.",
            )

    now = datetime.now(timezone.utc)
    for answer in payload.answers:
        question = questions_by_id[answer.question_id]
        question.answer_text = answer.answer_text
        question.answered_at = now

    db.commit()
    refreshed = _get_project_or_404(db, project_id)
    return _serialize_detail(refreshed, current_user)


@router.put(
    "/{project_id}/brief",
    response_model=ProjectDetailOut,
    responses={
        400: {"model": ErrorResponse},
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
    summary="Save or finalize the edited project brief",
)
def update_project_brief(
    project_id: int,
    payload: UpdateProjectBriefRequest,
    current_user: User = Depends(require_roles(UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
) -> ProjectDetailOut:
    """Allow the assigned developer to edit and optionally finalize the brief for customer approval."""
    project = _get_project_or_404(db, project_id)
    _require_assigned_developer(project, current_user)

    if project.status not in {ProjectStatus.ASSIGNED, ProjectStatus.CLARIFICATION}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Brief can only be edited before approval (current status: {project.status.value}).",
        )

    brief_payload = payload.brief_data.model_dump(mode="json")
    now = datetime.now(timezone.utc)

    if project.brief is None:
        brief = ProjectBrief(
            project_id=project.id,
            brief_data=brief_payload,
            is_finalized=payload.finalize,
            customer_review_status="pending",
            finalized_at=now if payload.finalize else None,
        )
        db.add(brief)
    else:
        project.brief.brief_data = brief_payload
        if payload.finalize:
            project.brief.is_finalized = True
            project.brief.finalized_at = now
            project.brief.customer_review_status = "pending"
            project.brief.customer_feedback = None
            project.brief.reviewed_at = None

    if payload.finalize and project.status == ProjectStatus.ASSIGNED:
        project.status = ProjectStatus.CLARIFICATION

    db.commit()
    refreshed = _get_project_or_404(db, project_id)
    return _serialize_detail(refreshed, current_user)


@router.post(
    "/{project_id}/brief/review",
    response_model=ProjectDetailOut,
    responses={
        400: {"model": ErrorResponse},
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
    summary="Approve the finalized brief or request changes with a comment",
)
def review_project_brief(
    project_id: int,
    payload: BriefReviewRequest,
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
    db: Session = Depends(get_db),
) -> ProjectDetailOut:
    """Allow the owning customer to approve the finalized brief or request changes."""
    project = _get_project_or_404(db, project_id)
    _require_project_customer(project, current_user)

    if project.status != ProjectStatus.CLARIFICATION:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Brief review is only allowed during Clarification status (current: {project.status.value}).",
        )

    if project.brief is None or not project.brief.is_finalized:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No finalized project brief is available for review yet.",
        )

    now = datetime.now(timezone.utc)
    if payload.decision == "approve":
        project.brief.customer_review_status = "approved"
        project.brief.customer_feedback = payload.comment or None
        project.brief.reviewed_at = now
        project.status = ProjectStatus.BRIEF_APPROVED
    else:
        if not payload.comment:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Please enter a comment explaining what changes are requested.",
            )
        project.brief.customer_review_status = "changes_requested"
        project.brief.customer_feedback = payload.comment
        project.brief.reviewed_at = now
        project.status = ProjectStatus.CLARIFICATION

    db.commit()
    refreshed = _get_project_or_404(db, project_id)
    return _serialize_detail(refreshed, current_user)


@router.patch(
    "/{project_id}/status",
    response_model=ProjectDetailOut,
    responses={
        400: {"model": ErrorResponse},
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
    summary="Advance project workflow status",
)
def update_project_status(
    project_id: int,
    payload: UpdateProjectStatusRequest,
    current_user: User = Depends(require_roles(UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
) -> ProjectDetailOut:
    """Validate and apply allowed developer status transitions."""
    project = _get_project_or_404(db, project_id)
    _require_assigned_developer(project, current_user)

    target_status = payload.status
    allowed_targets = DEVELOPER_ALLOWED_TRANSITIONS.get(project.status, set())
    if target_status not in allowed_targets:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status transition from '{project.status.value}' to '{target_status.value}'.",
        )

    project.status = target_status
    db.commit()
    refreshed = _get_project_or_404(db, project_id)
    return _serialize_detail(refreshed, current_user)


@router.post(
    "/{project_id}/deliveries",
    response_model=ProjectDetailOut,
    status_code=status.HTTP_201_CREATED,
    responses={
        400: {"model": ErrorResponse},
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        409: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        502: {"model": ErrorResponse},
        503: {"model": ErrorResponse},
    },
    summary="Submit completed project deliverables with multiple files",
)
async def submit_delivery(
    project_id: int,
    title: str = Form(...),
    message: str = Form(...),
    github_url: str = Form(default=""),
    live_url: str = Form(default=""),
    files: list[UploadFile] = File(...),
    current_user: User = Depends(require_roles(UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
) -> ProjectDetailOut:
    """Validate and upload deliverable files to private Supabase Storage, then transition In Progress -> Delivered."""
    project = _get_project_or_404(db, project_id)
    _require_assigned_developer(project, current_user)

    if project.status == ProjectStatus.DELIVERED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A delivery has already been submitted and is awaiting customer review.",
        )
    if project.status != ProjectStatus.IN_PROGRESS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Deliverables can only be submitted while the project is In Progress (current: {project.status.value}).",
        )

    clean_title = (title or "").strip()
    clean_message = (message or "").strip()
    if len(clean_title) < 3 or len(clean_title) > 200:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Delivery title must be between 3 and 200 characters.",
        )
    if len(clean_message) < 10 or len(clean_message) > 5000:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Delivery message must be between 10 and 5000 characters.",
        )

    clean_github = _validate_optional_http_url(github_url, "GitHub URL")
    clean_live = _validate_optional_http_url(live_url, "Live deployment URL")

    try:
        validated_files = await validate_delivery_files(files)
    except FileValidationError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc

    cfg = get_settings()
    batch_id = new_delivery_batch_id()
    uploaded_records: list[tuple[object, str]] = []

    try:
        for idx, item in enumerate(validated_files):
            object_path = build_storage_object_path(project.id, batch_id, idx, item.safe_filename)
            await upload_delivery_object(object_path, item.content, item.mime_type, cfg)
            uploaded_records.append((item, object_path))
    except StorageConfigurationError as exc:
        await delete_delivery_objects([path for _, path in uploaded_records], cfg.supabase_storage_bucket, cfg)
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except StorageServiceError as exc:
        await delete_delivery_objects([path for _, path in uploaded_records], cfg.supabase_storage_bucket, cfg)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    now = datetime.now(timezone.utc)
    next_version = max((d.version_number for d in project.deliveries), default=0) + 1

    try:
        updated_rows = (
            db.query(Project)
            .filter(
                Project.id == project.id,
                Project.developer_id == current_user.id,
                Project.status == ProjectStatus.IN_PROGRESS,
            )
            .update(
                {Project.status: ProjectStatus.DELIVERED, Project.updated_at: now},
                synchronize_session=False,
            )
        )
        if updated_rows == 0:
            db.rollback()
            await delete_delivery_objects(
                [path for _, path in uploaded_records], cfg.supabase_storage_bucket, cfg
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This project already has a pending delivery or changed status.",
            )

        delivery = ProjectDelivery(
            project_id=project.id,
            developer_id=current_user.id,
            version_number=next_version,
            title=clean_title,
            message=clean_message,
            github_url=clean_github,
            live_url=clean_live,
            review_status="pending",
            revision_comment=None,
        )
        db.add(delivery)
        db.flush()

        for item, object_path in uploaded_records:
            db.add(
                DeliveryFile(
                    delivery_id=delivery.id,
                    project_id=project.id,
                    original_filename=item.original_filename,
                    mime_type=item.mime_type,
                    file_size=item.size_bytes,
                    storage_bucket=cfg.supabase_storage_bucket,
                    storage_path=object_path,
                )
            )

        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        await delete_delivery_objects(
            [path for _, path in uploaded_records], cfg.supabase_storage_bucket, cfg
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not save delivery metadata to PostgreSQL.",
        ) from exc

    refreshed = _get_project_or_404(db, project_id)
    return _serialize_detail(refreshed, current_user)


@router.post(
    "/{project_id}/deliveries/{delivery_id}/review",
    response_model=ProjectDetailOut,
    responses={
        400: {"model": ErrorResponse},
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
    },
    summary="Accept a submitted delivery or request revisions",
)
def review_delivery(
    project_id: int,
    delivery_id: int,
    payload: DeliveryReviewRequest,
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
    db: Session = Depends(get_db),
) -> ProjectDetailOut:
    """Allow the owning customer to accept a delivery (marking Completed) or request revisions (returning In Progress)."""
    project = _get_project_or_404(db, project_id)
    _require_project_customer(project, current_user)

    if project.status != ProjectStatus.DELIVERED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Deliveries can only be reviewed when project status is Delivered (current: {project.status.value}).",
        )

    delivery = next((d for d in project.deliveries if d.id == delivery_id), None)
    if delivery is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Delivery {delivery_id} was not found for project {project_id}.",
        )
    if delivery.review_status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only the pending delivery can be reviewed.",
        )

    now = datetime.now(timezone.utc)
    if payload.decision == "accept":
        delivery.review_status = "accepted"
        delivery.revision_comment = payload.comment or None
        delivery.reviewed_at = now
        project.status = ProjectStatus.COMPLETED
    else:
        if not payload.comment:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Please enter a comment explaining what revisions are needed.",
            )
        delivery.review_status = "revisions_requested"
        delivery.revision_comment = payload.comment
        delivery.reviewed_at = now
        project.status = ProjectStatus.IN_PROGRESS

    db.commit()
    refreshed = _get_project_or_404(db, project_id)
    return _serialize_detail(refreshed, current_user)


@router.get(
    "/{project_id}/deliveries/{delivery_id}/files/{file_id}/download",
    response_model=SignedDownloadResponse,
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        404: {"model": ErrorResponse},
        502: {"model": ErrorResponse},
        503: {"model": ErrorResponse},
    },
    summary="Generate a short-lived signed download URL for a deliverable file",
)
async def get_delivery_file_download_url(
    project_id: int,
    delivery_id: int,
    file_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SignedDownloadResponse:
    """Issue a short-lived Supabase signed URL strictly for the owning customer or assigned developer."""
    project = _get_project_or_404(db, project_id)
    is_owner_customer = current_user.role == UserRole.CUSTOMER and project.customer_id == current_user.id
    is_assigned_dev = current_user.role == UserRole.DEVELOPER and project.developer_id == current_user.id

    if not (is_owner_customer or is_assigned_dev):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to download files for this project.",
        )

    file_record = (
        db.query(DeliveryFile)
        .filter(
            DeliveryFile.id == file_id,
            DeliveryFile.delivery_id == delivery_id,
            DeliveryFile.project_id == project_id,
        )
        .first()
    )
    if file_record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Deliverable file {file_id} was not found for this project.",
        )

    try:
        signed_url, expires_in = await create_signed_download_url(
            storage_path=file_record.storage_path,
            original_filename=file_record.original_filename,
            bucket=file_record.storage_bucket,
        )
    except StorageConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except StorageServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return SignedDownloadResponse(
        download_url=signed_url,
        expires_in=expires_in,
        original_filename=file_record.original_filename,
    )
