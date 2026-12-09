"""PaySplit FastAPI application entry point.

Run: uvicorn app.main:app --reload --port 8000 (from the backend/ directory)
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings

settings = get_settings()

app = FastAPI(title="PaySplit API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key"],
)


@app.get("/", tags=["health"])
def root() -> dict[str, str]:
    """Service landing response (the user interface lives on the frontend app)."""
    return {
        "service": "PaySplit API",
        "status": "ok",
        "docs": "/docs",
        "health": "/health",
        "api_base": "/api/v1",
        "frontend": "http://localhost:5173",
    }


@app.get("/health", tags=["health"])
def health() -> dict[str, str]:
    """Unversioned root health check for platform probes (docs/API-Documentation.md §7)."""
    return {"status": "ok", "environment": settings.environment}
