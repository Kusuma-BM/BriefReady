from contextlib import asynccontextmanager
import os

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ai_service import (
    AIConfigurationError,
    AIRateLimitError,
    AIServiceError,
    AITimeoutError,
    analyze_with_adaption,
)
from auth_service import (
    AuthConfigurationError,
    create_access_token,
    get_current_user,
    hash_password,
    require_roles,
    verify_password,
)
from config import get_settings
from database import Base, engine, get_db
from export_service import build_export_filename, generate_docx_bytes, generate_pdf_bytes
from models import User, UserRole
from project_routes import router as project_router
from schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    AuthResponse,
    ErrorDetail,
    ErrorResponse,
    ExportBriefRequest,
    HealthResponse,
    LoginRequest,
    RegisterRequest,
    RoleWorkspaceResponse,
    UserPublic,
)

# Ensure environment variables from backend/.env are loaded at startup
get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Create missing tables safely without touching or deleting existing data
    Base.metadata.create_all(bind=engine)
    yield


ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "https://brief-ready-blond.vercel.app",
]
_extra_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]
for _origin in _extra_origins:
    if _origin not in ALLOWED_ORIGINS:
        ALLOWED_ORIGINS.append(_origin)

app = FastAPI(
    title="BriefReady API",
    description="Backend API for BriefReady — converts unstructured client requests into structured project briefs.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"^https://brief-ready-blond\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

app.include_router(project_router)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    details = [
        ErrorDetail(
            field=".".join(str(part) for part in err.get("loc", []) if part != "body") or None,
            message=err.get("msg", "Invalid input"),
        )
        for err in exc.errors()
    ]
    payload = ErrorResponse(error="Validation failed", details=details)
    return JSONResponse(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, content=payload.model_dump())


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    payload = ErrorResponse(error=str(exc.detail))
    return JSONResponse(status_code=exc.status_code, content=payload.model_dump())


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
    payload = ErrorResponse(error="An unexpected internal server error occurred.")
    return JSONResponse(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, content=payload.model_dump())


@app.get(
    "/api/health",
    response_model=HealthResponse,
    tags=["System"],
    summary="Health check",
)
def health_check() -> HealthResponse:
    """Verify the BriefReady API service is running."""
    return HealthResponse()


@app.post(
    "/api/auth/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    responses={
        409: {"model": ErrorResponse, "description": "Email already registered"},
        422: {"model": ErrorResponse, "description": "Input validation failed"},
        503: {"model": ErrorResponse, "description": "Auth service misconfigured"},
    },
    tags=["Authentication"],
    summary="Register a customer or developer account",
)
def register_user(payload: RegisterRequest, db: Session = Depends(get_db)) -> AuthResponse:
    """Register a new user with an Argon2-hashed password and return a JWT token."""
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    user = User(
        name=payload.name,
        email=payload.email,
        password_hash=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        ) from exc
    db.refresh(user)

    try:
        token, expires_in = create_access_token(user)
    except AuthConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return AuthResponse(
        access_token=token,
        expires_in=expires_in,
        user=UserPublic.model_validate(user),
    )


@app.post(
    "/api/auth/login",
    response_model=AuthResponse,
    responses={
        401: {"model": ErrorResponse, "description": "Invalid email or password"},
        422: {"model": ErrorResponse, "description": "Input validation failed"},
        503: {"model": ErrorResponse, "description": "Auth service misconfigured"},
    },
    tags=["Authentication"],
    summary="Log in with email and password",
)
def login_user(payload: LoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    """Verify credentials and return a signed JWT access token."""
    user = db.query(User).filter(User.email == payload.email).first()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        token, expires_in = create_access_token(user)
    except AuthConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return AuthResponse(
        access_token=token,
        expires_in=expires_in,
        user=UserPublic.model_validate(user),
    )


@app.get(
    "/api/auth/me",
    response_model=UserPublic,
    responses={401: {"model": ErrorResponse, "description": "Not authenticated"}},
    tags=["Authentication"],
    summary="Get authenticated user profile",
)
def get_authenticated_profile(current_user: User = Depends(get_current_user)) -> UserPublic:
    """Return the currently authenticated user's profile and role."""
    return UserPublic.model_validate(current_user)


@app.get(
    "/api/customer/workspace",
    response_model=RoleWorkspaceResponse,
    responses={
        401: {"model": ErrorResponse, "description": "Not authenticated"},
        403: {"model": ErrorResponse, "description": "Forbidden for non-customer role"},
    },
    tags=["Role Workspaces"],
    summary="Customer-only workspace check",
)
def customer_workspace(
    current_user: User = Depends(require_roles(UserRole.CUSTOMER)),
) -> RoleWorkspaceResponse:
    """Protected endpoint accessible only to authenticated customers."""
    return RoleWorkspaceResponse(
        role=current_user.role,
        message="Welcome to your Customer Brief Studio workspace.",
        user=UserPublic.model_validate(current_user),
    )


@app.get(
    "/api/developer/workspace",
    response_model=RoleWorkspaceResponse,
    responses={
        401: {"model": ErrorResponse, "description": "Not authenticated"},
        403: {"model": ErrorResponse, "description": "Forbidden for non-developer role"},
    },
    tags=["Role Workspaces"],
    summary="Developer-only workspace check",
)
def developer_workspace(
    current_user: User = Depends(require_roles(UserRole.DEVELOPER)),
) -> RoleWorkspaceResponse:
    """Protected endpoint accessible only to authenticated developers."""
    return RoleWorkspaceResponse(
        role=current_user.role,
        message="Welcome to your Developer Scoping & Review workspace.",
        user=UserPublic.model_validate(current_user),
    )


@app.post(
    "/api/analyze",
    response_model=AnalyzeResponse,
    responses={
        401: {"model": ErrorResponse, "description": "Not authenticated"},
        422: {"model": ErrorResponse, "description": "Input validation failed"},
        429: {"model": ErrorResponse, "description": "AI provider rate limit exceeded"},
        502: {"model": ErrorResponse, "description": "AI provider error or invalid response"},
        503: {"model": ErrorResponse, "description": "AI service misconfigured"},
        504: {"model": ErrorResponse, "description": "AI provider request timed out"},
        500: {"model": ErrorResponse, "description": "Internal server error"},
    },
    tags=["Brief Analysis"],
    summary="Analyze client requirements",
)
async def analyze_request(
    payload: AnalyzeRequest,
    _current_user: User = Depends(require_roles(UserRole.CUSTOMER, UserRole.DEVELOPER)),
) -> AnalyzeResponse:
    """Validate client requirements and generate a structured brief via Adaption Labs."""
    try:
        return await analyze_with_adaption(
            payload.client_request,
            output_language=payload.output_language,
        )
    except AIConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except AIRateLimitError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc
    except AITimeoutError as exc:
        raise HTTPException(status_code=status.HTTP_504_GATEWAY_TIMEOUT, detail=str(exc)) from exc
    except AIServiceError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@app.post(
    "/api/export/docx",
    responses={
        200: {"content": {"application/vnd.openxmlformats-officedocument.wordprocessingml.document": {}}},
        401: {"model": ErrorResponse, "description": "Not authenticated"},
        422: {"model": ErrorResponse, "description": "Export payload validation failed"},
    },
    tags=["Export"],
    summary="Download project brief as Word (.docx)",
)
def export_docx(
    payload: ExportBriefRequest,
    _current_user: User = Depends(require_roles(UserRole.CUSTOMER, UserRole.DEVELOPER)),
) -> Response:
    """Generate a downloadable .docx file from the current edited project brief."""
    content = generate_docx_bytes(payload)
    filename = build_export_filename(payload.project_overview.project_title, "docx")
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.post(
    "/api/export/pdf",
    responses={
        200: {"content": {"application/pdf": {}}},
        401: {"model": ErrorResponse, "description": "Not authenticated"},
        422: {"model": ErrorResponse, "description": "Export payload validation failed"},
    },
    tags=["Export"],
    summary="Download project brief as PDF (.pdf)",
)
def export_pdf(
    payload: ExportBriefRequest,
    _current_user: User = Depends(require_roles(UserRole.CUSTOMER, UserRole.DEVELOPER)),
) -> Response:
    """Generate a downloadable .pdf file from the current edited project brief."""
    content = generate_pdf_bytes(payload)
    filename = build_export_filename(payload.project_overview.project_title, "pdf")
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
