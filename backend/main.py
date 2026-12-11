from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

from ai_service import (
    AIConfigurationError,
    AIRateLimitError,
    AIServiceError,
    AITimeoutError,
    analyze_with_adaption,
)
from config import get_settings
from export_service import build_export_filename, generate_docx_bytes, generate_pdf_bytes
from schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    ErrorDetail,
    ErrorResponse,
    ExportBriefRequest,
    HealthResponse,
)

# Ensure environment variables from backend/.env are loaded at startup
get_settings()

ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "https://brief-ready-blond.vercel.app",
]

app = FastAPI(
    title="BriefReady API",
    description="Backend API for BriefReady — converts unstructured client requests into structured project briefs.",
    version="0.1.0",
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
    "/api/analyze",
    response_model=AnalyzeResponse,
    responses={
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
async def analyze_request(payload: AnalyzeRequest) -> AnalyzeResponse:
    """Validate client requirements and generate a structured brief via Adaption Labs."""
    try:
        return await analyze_with_adaption(payload.client_request)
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
        422: {"model": ErrorResponse, "description": "Export payload validation failed"},
    },
    tags=["Export"],
    summary="Download project brief as Word (.docx)",
)
def export_docx(payload: ExportBriefRequest) -> Response:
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
        422: {"model": ErrorResponse, "description": "Export payload validation failed"},
    },
    tags=["Export"],
    summary="Download project brief as PDF (.pdf)",
)
def export_pdf(payload: ExportBriefRequest) -> Response:
    """Generate a downloadable .pdf file from the current edited project brief."""
    content = generate_pdf_bytes(payload)
    filename = build_export_filename(payload.project_overview.project_title, "pdf")
    return Response(
        content=content,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
