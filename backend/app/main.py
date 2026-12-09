import logging
import threading
from contextlib import asynccontextmanager
from urllib.parse import urlparse

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.api.routes import auth, downloads, folders, health, membership, my_photos, photos, trips
from app.core.config import get_settings
from app.core.limiter import limiter
from app.ai.factory import get_face_engine
from app.database.session import SessionLocal
from app.services import face_processing

settings = get_settings()

@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.recover_on_startup:
        try:
            n = face_processing.recover_interrupted(SessionLocal)
            if n:
                logging.getLogger(__name__).warning("Re-queued %d interrupted photo(s)", n)
            # Photos still waiting (upload task lost, restart) are processed in the background; the API starts immediately.
            threading.Thread(
                target=face_processing.resume_pending, args=(SessionLocal, get_face_engine()), name="resume-pending", daemon=True
            ).start()
        except Exception:  # noqa: BLE001 - e.g. database not reachable yet: the API itself still reports health
            logging.getLogger(__name__).exception("Startup recovery skipped")
    yield


app = FastAPI(title=settings.app_name, version="1.0.0", lifespan=lifespan)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


@app.middleware("http")
async def reject_cross_site_writes(request: Request, call_next):
    """CSRF defence in depth (the session cookie is also SameSite=Lax).

    Browsers always send an Origin header on cross-site writes; reject any that is not ours.
    Requests without Origin (curl, tests, server-to-server) are not browser cross-site requests.
    """
    if request.method not in _SAFE_METHODS:
        origin = request.headers.get("origin")
        if origin:
            parsed = urlparse(origin)
            normalized = f"{parsed.scheme}://{parsed.netloc}"
            host = parsed.hostname or ""
            if normalized not in settings.cors_origins and not any(host.endswith(s) for s in settings.allowed_origin_suffixes):
                return JSONResponse({"detail": "Cross-site request rejected"}, status_code=403)
    return await call_next(request)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    """Defaults for every API response (routes that set their own, such as images, keep theirs)."""
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("Cache-Control", "no-store")  # API data (and sessions) must not be cached
    return response


app.include_router(health.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(folders.router, prefix="/api")
app.include_router(trips.router, prefix="/api")
app.include_router(photos.router, prefix="/api")
app.include_router(membership.router, prefix="/api")
app.include_router(my_photos.router, prefix="/api")
app.include_router(downloads.router, prefix="/api")
