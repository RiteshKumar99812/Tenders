import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import settings
from .database import SessionLocal
from .routers import analytics, auth, evaluation, files, notifications, tenders, user, vendor
from .services.notification_service import scan_document_expiries
from .services.seed import seed_database


async def _daily_expiry_scheduler():
    """Background daily expiry scan loop (60/30/7/0-day in-app + email alerts)."""
    while True:
        await asyncio.sleep(86400)
        db = SessionLocal()
        try:
            scan_document_expiries(db)
        except Exception:
            pass
        finally:
            db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Path(settings.storage_dir).mkdir(parents=True, exist_ok=True)
    # NOTE: Schema is managed strictly by Alembic migrations (no create_all!).
    if settings.seed_demo:
        db = SessionLocal()
        try:
            await seed_database(db)
        finally:
            db.close()

    task = asyncio.create_task(_daily_expiry_scheduler())
    try:
        yield
    finally:
        task.cancel()


app = FastAPI(
    title="TenderLens API",
    description="Hardened AI-verified public procurement platform (Vendor & Government Portals)",
    version="2.0.0",
    lifespan=lifespan,
)

# Strict CORS limited strictly to configured FRONTEND_URL
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# Authenticated protected file downloads replace unauthenticated /media static mount!
app.include_router(auth.router)
app.include_router(user.router)
app.include_router(files.router)
app.include_router(vendor.router)
app.include_router(tenders.router)
app.include_router(evaluation.router)
app.include_router(analytics.router)
app.include_router(notifications.router)


@app.get("/")
def root():
    return {
        "service": "TenderLens API",
        "version": "2.0.0",
        "status": "online",
        "verification_mode": settings.verification_mode,
        "docs": "/docs",
    }


@app.get("/health")
def health():
    return {"status": "healthy"}
