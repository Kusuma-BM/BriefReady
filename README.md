# BriefReady

AI-powered project brief generator.

## Tech Stack

- **Frontend:** React + Vite (JavaScript, standard CSS)
- **Backend:** Python + FastAPI + Pydantic
- **AI Provider:** Adaption Labs API *(planned)*
- **Database:** Not required for MVP

## Project Structure

```text
BriefReady/
├── backend/
│   ├── .venv/
│   ├── main.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   ├── index.html
│   └── package.json
├── .gitignore
└── README.md
```

## Getting Started

### Backend

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn main:app --reload
```

### Frontend

```powershell
cd frontend
npm run dev
```
