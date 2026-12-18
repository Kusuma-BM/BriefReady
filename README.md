# BriefReady
### Understand the requirements before building the solution.

<p align="center">
  An AI-powered project scoping and collaboration platform that transforms vague customer requests into structured, actionable project briefs.
</p>

<p align="center">
  <a href="https://brief-ready-blond.vercel.app/">Live Demo</a> ·
  <a href="https://briefready-backend-c4e8.onrender.com/docs">API Documentation</a> ·
  <a href="docs/PROJECT_DOCUMENTATION.md">Technical Documentation</a> ·
  <a href="docs/ROADMAP.md">Product Roadmap</a>
</p>

---

## 1. About the Project

BriefReady is designed to solve a common problem in freelance and small-team software development: unclear project requirements.

Customers often describe their ideas using incomplete, vague, or contradictory instructions. Developers may interpret these requirements differently, leading to misunderstandings, scope confusion, and delivery disputes.

BriefReady uses AI to analyze these descriptions, identify missing information, generate clarification questions, and create structured project briefs that customers can review and approve before development begins.

**Our goal:** Make project expectations clear before development starts.

## 2. The Problem We Solve

Consider a customer requesting:

> "Build a modern website for my business with a simple design and an admin panel."

This sounds straightforward, but important details remain unanswered:

- Which pages are required?
- What does "modern design" mean?
- What features should the admin panel include?
- Is user authentication required?
- What are the expected deliverables?

BriefReady helps identify these gaps before they become development problems.

## 3. Key Features

### AI-Powered Requirement Analysis
- Classifies requirements as Confirmed, Unclear, or Missing.
- Highlights evidence from the original customer request.
- Identifies potentially contradictory instructions.
- Detects vague terms and possible scope risks.
- Generates a project clarity score.
- Suggests questions to clarify requirements.

### Multilingual Support

Supports five languages:
- English
- Kannada
- Hindi
- Telugu
- Tamil

### Structured Project Management
- Separate Customer and Developer workspaces.
- Project submission and developer acceptance.
- Editable project briefs.
- Customer clarification and approval workflow.
- Controlled project status transitions.

### Delivery and Revision Management
- Secure deliverable file uploads.
- Private cloud file storage.
- Authorized file downloads.
- Customer review and revision requests.
- Delivery history preservation.

### Document Export
- Export project briefs as Word documents.
- Export project briefs as PDF files.

## 4. How BriefReady Works

```mermaid
flowchart TD
    A[Customer Submits Project Request]
    B[Developer Accepts Project]
    C[AI Analyzes Requirements]
    D[Identify Missing and Unclear Information]
    E[Developer Sends Clarification Questions]
    F[Customer Provides Answers]
    G[Developer Finalizes Project Brief]
    H[Customer Approves Brief]
    I[Developer Completes Work]
    J[Developer Submits Deliverables]
    K[Customer Reviews Delivery]
    L[Project Completed]

    A --> B --> C --> D --> E --> F
    F --> G --> H --> I --> J --> K --> L
```

The workflow ensures that the project brief is reviewed and approved by the customer before development begins. Final delivery acceptance also remains with the customer.

## 5. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript, CSS |
| Backend | Python, FastAPI |
| Database | PostgreSQL, SQLAlchemy |
| AI Integration | Adaption Labs Responses API |
| Authentication | JWT, Argon2id |
| Cloud Storage | Supabase Storage |
| Word Export | python-docx |
| PDF Export | ReportLab |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |

## 6. System Architecture

```mermaid
flowchart TD
    U[Customer / Developer]
    FE[React Frontend]
    BE[FastAPI Backend]
    DB[(PostgreSQL)]
    AI[Adaption Labs AI]
    ST[Supabase Storage]

    U --> FE
    FE --> BE
    BE <--> DB
    BE <--> AI
    BE <--> ST
```

The React frontend communicates with the FastAPI backend, which manages authentication, project workflows, database operations, AI integration, and file storage.

## 7. Live Application

**Frontend:**  
https://brief-ready-blond.vercel.app/

**Backend API:**  
https://briefready-backend-c4e8.onrender.com/

**Interactive API Documentation:**  
https://briefready-backend-c4e8.onrender.com/docs


## 8. Getting Started – Local Setup

### Prerequisites

- Python 3.12
- Node.js and npm
- PostgreSQL database
- Adaption Labs API credentials
- Supabase project and Storage configuration

### Step 1 – Clone the Repository

```bash
git clone https://github.com/Kusuma-BM/BriefReady.git
cd BriefReady
```

### Step 2 – Configure the Backend

```bash
cd backend
python -m venv venv
```

Activate the virtual environment.

**Windows PowerShell:**

```powershell
.\venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Create a `.env` file in the backend directory and configure the required environment variables.

```env
DATABASE_URL=your_postgresql_connection_string

JWT_SECRET_KEY=your_secret_key
JWT_ALGORITHM=HS256
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=1440

ADAPTION_API_KEY=your_api_key
ADAPTION_MODEL=your_configured_model
ADAPTION_BASE_URL=https://api.prod.adaptionlabs.ai
ADAPTION_TIMEOUT_SECONDS=120

SUPABASE_URL=your_supabase_project_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
SUPABASE_STORAGE_BUCKET=briefready-deliveries
SUPABASE_SIGNED_URL_TTL_SECONDS=300
```

Use your own credentials. Never commit `.env` files or expose secret keys in public repositories.

Start the backend:

```bash
uvicorn main:app --reload
```

Backend API documentation:

http://127.0.0.1:8000/docs

### Step 3 – Configure the Frontend

Open another terminal:

```bash
cd frontend
npm install
```

Create a frontend `.env` file:

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
```

Start the frontend:

```bash
npm run dev
```

Open:

http://localhost:5173

## 9. Security

BriefReady incorporates security measures including:

- Argon2id password hashing.
- JWT-based authentication.
- Backend role-based authorization.
- Project ownership and access checks.
- File extension, MIME type, signature, and size validation.
- Private Supabase Storage.
- Short-lived signed download links.
- Environment-based secret management.

## 10. Testing

Current verification includes:

| Verification | Result |
|---|---|
| PostgreSQL database connectivity | Passed |
| Frontend lint | Passed |
| Frontend production build | Passed |
| Automated backend test suite | Not yet implemented |
| Automated end-to-end test suite | Not yet implemented |

Functional testing of the complete application workflows remains an area for further improvement.

## 11. Current Limitations

The current MVP focuses on requirement clarification, project management, and delivery.

The following capabilities are not yet implemented:

- Integrated payment gateway and project payment processing.
- Escrow and automatic payment settlement.
- Real-time notifications and messaging.
- Advanced milestone and task tracking.
- Server-side JWT token revocation.

These capabilities are included in the future development roadmap.

## 12. Future Development

Our planned development direction includes:

1. Improved AI accuracy and contradiction detection.
2. Payment gateway and milestone-based payment integration.
3. Real-time customer-developer collaboration.
4. Advanced AI-assisted project estimation.
5. Improved scalability, monitoring, and production readiness.

For the detailed phased roadmap, see [ROADMAP.md](docs/ROADMAP.md).

## 13. Project Documentation

Explore the detailed project documents:

- [Software Project Documentation](docs/PROJECT_DOCUMENTATION.md)
- [Product Roadmap](docs/ROADMAP.md)

## Application Screenshots

### Login and Registration
![BriefReady Login](docs/screenshots/Login.png)

### Customer Dashboard
![Customer Dashboard](docs/screenshots/Customer_dashboard.png)

### Developer Dashboard
![Developer Dashboard](docs/screenshots/developer_dashboard.png)

### AI Analysis
![AI Analysis](docs/screenshots/ai-analysis.png)

### Clarification and Project Brief
![Clarification and Brief](docs/screenshots/clarification_brief.png)

## 14. Conclusion

BriefReady aims to reduce misunderstandings between customers and developers by making project requirements clearer, more structured, and easier to approve.

By combining AI-assisted requirement analysis with a controlled project workflow, the platform helps establish a shared understanding before development begins.

**BriefReady – Clear requirements. Better collaboration. Better outcomes.**