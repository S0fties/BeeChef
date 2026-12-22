from contextlib import asynccontextmanager
import asyncio
import logging

from fastapi import FastAPI, Depends, HTTPException, status, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy import text

from fastapi.staticfiles import StaticFiles

from app.api.routes import (
    auth,
    friends,
    households,
    inventory,
    invitations,
    items,
    media,
    posts,
    preferences,
    receipts,
    recipes,
    shopping,
    diet,
    user_pp,
    users,
)
from app.core.config import settings
from app.core.request_limit import RequestLimitMiddleware
from app.db.seed import seed_items_catalog
from app.db.session import SessionLocal, get_db
from app.services.post_notification_service import FriendNotificationObserver
from app.services.post_publisher import post_publisher
from app.services.receipt_storage import receipt_storage

logger = logging.getLogger(__name__)

RECEIPT_PURGE_INTERVAL_SECONDS = 15 * 60

# Everything that reacts to a new meal post is attached here (Observer pattern).
post_publisher.attach(FriendNotificationObserver())


async def _purge_receipts_periodically():
    """Delete receipt images whose scan flow was abandoned (UC-13)."""
    while True:
        try:
            receipt_storage.purge_expired()
        except Exception as exc:
            logger.warning("Receipt cleanup failed: %s", exc)
        await asyncio.sleep(RECEIPT_PURGE_INTERVAL_SECONDS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    db = SessionLocal()
    try:
        seed_items_catalog(db)
    except Exception as exc:
        logger.warning("Skipping automatic catalog seeding on startup: %s", exc)
    finally:
        db.close()
    purge_task = asyncio.create_task(_purge_receipts_periodically())
    yield
    purge_task.cancel()


_is_production = settings.ENVIRONMENT.lower() == "production"

app = FastAPI(
    title="BeeChef API",
    lifespan=lifespan,
    docs_url=None if _is_production else "/docs",
    redoc_url=None if _is_production else "/redoc",
    openapi_url=None if _is_production else "/openapi.json",
)

app.add_middleware(RequestLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static uploads directory (receipts live outside this directory in RECEIPT_DIR)
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
settings.RECEIPT_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

app.include_router(auth.router)
app.include_router(items.router)
app.include_router(inventory.router)
app.include_router(households.router)
app.include_router(invitations.router)
app.include_router(friends.router)
app.include_router(media.router)
app.include_router(receipts.router)
app.include_router(preferences.router)
app.include_router(recipes.router)
app.include_router(shopping.router)
app.include_router(posts.router)
app.include_router(diet.router)
app.include_router(user_pp.router)
app.include_router(users.router)


# FastAPI returns 422 by default; the acceptance criteria want 400 for invalid input.
@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=400, content={"detail": jsonable_encoder(exc.errors())}
    )

@app.get("/")
def read_root():
    return {"message": "BeeChef Backend API System!"}

@app.get("/health")
async def health():
    return {"status": "ok"}

@app.get("/health/db")
def health_check_db(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception as e:
        logger.error("Database health check failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Database connection error",
        )
