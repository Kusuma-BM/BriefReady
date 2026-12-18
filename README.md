# BriefReady

**BriefReady** is an AI-powered project scoping, brief generation, and customer-to-developer delivery platform. It converts messy client requests into structured, evidence-backed project briefs across **English, Kannada, Hindi, Telugu, and Tamil**, guides both sides through clarification and approval, and manages multi-file work delivery with private cloud storage.

---

## Main Features

- **Role-Based Authentication**: Customer and Developer registration/login with Argon2id password hashing and signed JWT session tokens.
- **Customer & Developer Workspaces**: Strict route guards and ownership/assignment authorization across every endpoint.
- **Atomic Project Acceptance**: Conditional SQL updates prevent two developers from accepting the same Open project simultaneously.
- **BriefReady AI Analysis (Adaption Labs)**:
  - Confirmed, Unclear, and Missing requirements classification
  - Verbatim source-phrase evidence (no fabricated evidence on missing items)
  - Contradiction detection and vague-term / scope-risk analysis
  - Prioritized client clarification questions and project clarity score
  - Native multilingual analysis & cross-language output (**English, Kannada, Hindi, Telugu, Tamil**)
- **Interactive Brief Collaboration**:
  - Developer selects, edits, and sends clarification questions to the customer
  - Customer answers questions and reviews the finalized read-only brief
  - Customer can approve the brief or request changes with feedback
  - Editable deliverables checklist and Word (`.docx`) / PDF (`.pdf`) exports with full Unicode script support
- **Work Delivery & Revision Workflow**:
  - Assigned developer submits completed work with multiple validated files, delivery summary, and optional GitHub / live deployment links
  - Private **Supabase Storage** bucket with short-lived signed download URLs authorized per project
  - Customer reviews deliveries, downloads files securely, requests revisions (returning project to `In Progress`), or accepts delivery to complete the project
  - Full delivery history preserved across revision rounds

---

## Workflows

### Customer Workflow
1. Register or sign in as a **Customer** (`/register` or `/login`).
2. Submit a new project request (title, detailed description, preferred language) -> status starts at **Open**.
3. Once a developer accepts (**Assigned**) and sends questions (**Clarification**), submit answers in the project workspace.
4. Review the finalized project brief (read-only view + DOCX/PDF export), then **Approve Brief** (**Brief Approved**) or **Request Changes**.
5. Once the developer submits completed work (**Delivered**), inspect deliverables, download files securely, and either **Request Revisions** (returns to **In Progress**) or **Accept Delivery** (**Completed**).

### Developer Workflow
1. Register or sign in as a **Developer**.
2. Browse **Available Projects** and atomically **Accept Project** (**Assigned**).
3. Run **BriefReady AI Analysis** on the customer's original request (persisted in `project_briefs`).
4. Select, edit, or add clarification questions and send them to the customer (**Clarification**).
5. Review customer answers, refine the brief inline, and click **Finalize & Send to Customer**.
6. After customer brief approval (**Brief Approved**), click **Start Work (In Progress)**.
7. Upload deliverable files, delivery summary, and optional GitHub/live links under **Submit Work** (**Delivered**). If revisions are requested, review feedback and submit a revised delivery while preserving earlier versions.

### Project Status Lifecycle
`Open` -> `Assigned` -> `Clarification` -> `Brief Approved` -> `In Progress` -> `Delivered` -> `Completed`

*(Revision loop: `Delivered` -> `In Progress` via customer revision request. Only customer delivery acceptance transitions a project to `Completed`.)*

---

## Technology Stack

- **Frontend:** React + Vite (JavaScript, standard CSS)
- **Backend:** Python + FastAPI + Pydantic
- **Database:** PostgreSQL (Supabase) + SQLAlchemy + `psycopg[binary]`
- **Storage:** Supabase Storage (private bucket + short-lived signed URLs)
- **Auth & Security:** Argon2id (`argon2-cffi`), JWT (`pyjwt`), FastAPI `UploadFile` validation (`python-multipart`)
- **AI Provider:** Adaption Labs Responses API (`httpx`)
- **Exports:** `python-docx` (Word `.docx`) & `reportlab` (Unicode PDF `.pdf`)

---

## Architecture

```text
BriefReady/
├── backend/
│   ├── main.py             # FastAPI app, CORS, lifespan table creation, auth/analyze/export routes
│   ├── project_routes.py   # /api/projects workflow, delivery upload, review, and signed downloads
│   ├── auth_service.py     # Argon2id password hashing, JWT tokens, role authorization dependencies
│   ├── ai_service.py       # Adaption Labs AI integration, strict JSON schema & evidence checks
│   ├── storage_service.py  # File validation (extensions/MIME/magic bytes/size) & Supabase Storage REST
│   ├── export_service.py   # Multilingual DOCX & PDF export generation
│   ├── models.py           # User, Project, ProjectBrief, ClarificationQuestion, ProjectDelivery, DeliveryFile
│   ├── schemas.py          # Pydantic request/response contracts
│   ├── database.py         # SQLAlchemy engine & session management
│   ├── config.py           # Environment configuration loader
│   ├── language_utils.py   # Multilingual Unicode detection & normalization
│   ├── .env.example        # Environment template (copy to backend/.env)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/briefApi.js
│   │   ├── components/
│   │   │   ├── AuthPages.jsx
│   │   │   ├── CustomerWorkspace.jsx
│   │   │   ├── DeveloperWorkspace.jsx
│   │   │   ├── ProjectDeliveriesPanel.jsx
│   │   │   ├── ProjectStatusBadge.jsx
│   │   │   ├── ResultsDashboard.jsx
│   │   │   └── ...
│   │   ├── utils/
│   │   └── App.jsx
│   └── package.json
├── .gitignore
└── README.md
```

---

## Environment Variables

Create `backend/.env` locally (never commit `.env` or secret values). See [backend/.env.example](backend/.env.example).

### Backend (`backend/.env` / Render Environment)
- `ADAPTION_API_KEY`: Adaption Labs API key *(required)*
- `ADAPTION_MODEL`: Adaption Labs model name (default: `deepseek-v4.1-flash-1017`)
- `ADAPTION_BASE_URL`: Adaption Labs API base URL (default: `https://api.prod.adaptionlabs.ai`)
- `ADAPTION_TIMEOUT_SECONDS`: AI request timeout in seconds (default: `120`)
- `DATABASE_URL`: PostgreSQL connection string (e.g. Supabase PostgreSQL URI with `postgresql+psycopg://...`) *(required)*
- `JWT_SECRET_KEY`: Long random secret key used to sign JWTs *(required)*
- `JWT_ALGORITHM`: Signing algorithm (default: `HS256`)
- `JWT_ACCESS_TOKEN_EXPIRE_MINUTES`: Token lifetime in minutes (default: `1440`)
- `SUPABASE_URL`: Supabase project URL (`https://<project-ref>.supabase.co`) *(required for file deliveries)*
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase service-role secret key *(server-side only; never expose to frontend)*
- `SUPABASE_STORAGE_BUCKET`: Private bucket name for deliverables (default: `briefready-deliveries`)
- `SUPABASE_SIGNED_URL_TTL_SECONDS`: Signed download link expiry in seconds (default: `300`)
- `CORS_ORIGINS`: Optional comma-separated list of additional allowed frontend origins

### Frontend (`frontend/.env` / Vercel Environment)
- `VITE_API_BASE_URL`: Deployed FastAPI backend URL (defaults to `http://127.0.0.1:8000` in local dev)

---

## Supabase Database & Private Storage Setup

1. Create a Supabase project and copy the PostgreSQL connection string (`postgresql+psycopg://...`) into `DATABASE_URL`.
2. In the **Supabase Dashboard -> Storage**, create a new bucket named `briefready-deliveries` (matching `SUPABASE_STORAGE_BUCKET`).
3. Ensure **Public bucket** is turned **OFF** (bucket must remain private).
4. Because the backend accesses Storage strictly with `SUPABASE_SERVICE_ROLE_KEY`, no public or anonymous bucket policies are needed. All downloads are gated by FastAPI ownership checks and issued as short-lived signed URLs.

---

## Local Installation & Startup

### 1. Backend Setup
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
# Edit backend/.env with your actual credentials
```

Start the FastAPI backend from the project root or `backend/`:
```powershell
backend\.venv\Scripts\uvicorn.exe main:app --app-dir backend --host 127.0.0.1 --port 8000
```

### 2. Frontend Setup
```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Swagger API docs are available at `http://127.0.0.1:8000/docs`.

---

## Testing

### Frontend Lint & Production Build
```powershell
npm --prefix frontend run lint
npm --prefix frontend run build
```

### Backend & Integration Tests
Run the verification scripts (configure valid `DATABASE_URL` and `JWT_SECRET_KEY` in `backend/.env`):
```powershell
# Database connectivity check
backend\.venv\Scripts\python.exe backend\test_db.py
```

---

## Known Limitations & Roadmap

- **Stateless JWT Logout**: Logging out removes the JWT from browser `localStorage`; there is no server-side token blocklist until token expiry.
- **No Real-Time Push Notifications**: Dashboards refresh via API requests and page navigation rather than WebSockets.
- **Draft Unsaved-Changes Guard**: Developers editing a brief inline must click **Save Draft** or **Finalize & Send to Customer** before navigating away.
- **Future Roadmap**: In-app milestone tracking, real-time notifications, Alembic versioned migrations for schema evolution, and automated end-to-end CI test suites.
