import sys
from pathlib import Path
from contextlib import asynccontextmanager

# Add the parent directory to sys.path to allow 'app.' imports when running directly
BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers.recommendations import router
from app.services.engine import engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load the recommendation engine once at startup."""
    print("Starting LUFFY Recommendation Service...")
    engine.load()
    yield
    print("Shutting down Recommendation Service.")


app = FastAPI(
    title="LUFFY AI Recommendation Service",
    description="Item-based CF + Content-based similarity powered by Retailrocket dataset",
    version="2.0.0",
    lifespan=lifespan,
)

# ── CORS — allow Spring Boot (8080) and React (5173) ─────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8080", "http://localhost:8081", "http://localhost:5173", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(router)


@app.get("/")
def root():
    return {
        "service": "LUFFY AI Recommendation Service",
        "status": "running",
        "docs": "/docs",
        "endpoints": [
            "GET /api/v1/recommend",
            "GET /api/v1/similar",
            "GET /api/v1/trending",
            "GET /api/v1/search",
            "GET /api/v1/categories",
            "GET /api/v1/product/{item_id}",
            "GET /api/v1/health",
        ]
    }


if __name__ == "__main__":
    import uvicorn
    print("[INFO] Starting LUFFY Recommendation Engine on http://127.0.0.1:8000")
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
