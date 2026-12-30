from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from .config import settings
from .database import Base, SessionLocal, engine
from .routers import analytics, auth, evaluation, notifications, tenders, user, vendor
from .services.seed import seed_database


@asynccontextmanager
async def lifespan(app: FastAPI):
    Path(settings.storage_dir).mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        await seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="TenderLens API",
    description="AI-verified public procurement platform — Vendor & Government Officer Portals",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure storage dir exists before mounting static media
Path(settings.storage_dir).mkdir(parents=True, exist_ok=True)
app.mount("/media", StaticFiles(directory=settings.storage_dir), name="media")

# Routers (auth & user follow Sociall repository conventions)
app.include_router(auth.router)
app.include_router(user.router)
app.include_router(vendor.router)
app.include_router(tenders.router)
app.include_router(evaluation.router)
app.include_router(analytics.router)
app.include_router(notifications.router)


@app.get("/")
def root():
    return {
        "service": "TenderLens API",
        "status": "online",
        "docs": "/docs",
        "principle": "AI understands, deterministic rules decide, human officers approve.",
    }


@app.get("/health")
def health():
    return {"status": "healthy"}
