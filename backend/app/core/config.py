from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings, loaded from environment variables / backend/.env."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "OurFrames API"
    environment: str = Field(default="development")

    # postgresql+psycopg://USER:PASSWORD@HOST:PORT/DBNAME  (set in backend/.env, never commit it)
    database_url: str

    # Secret used to sign session tokens. Generate a long random value; never commit it.
    secret_key: str = Field(min_length=32)
    session_cookie_name: str = "ourframes_session"
    session_hours: int = 24 * 7
    # Set to true when served over HTTPS (production).
    cookie_secure: bool = False

    # Origins allowed to send state-changing requests (CSRF protection) and CORS.
    cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]

    rate_limit_enabled: bool = True

    # Photo uploads
    max_upload_mb: int = 15
    max_photos_per_trip: int = 500
    max_files_per_request: int = 20
    # Rejects decompression bombs: images with more pixels than this are refused.
    max_image_pixels: int = 100_000_000
    thumbnail_size: int = 400

    # Face recognition (Phase 4). Weights are never downloaded automatically (see docs/ai-model.md).
    recover_on_startup: bool = True  # mark photos stuck in "processing" as failed when the server starts
    face_engine: str = "opencv"  # "opencv" (YuNet+SFace, MIT/Apache) or "insightface" (non-commercial models)
    face_model_name: str = "buffalo_l"
    face_model_dir: str = "models"

    # The organizer must scan their own face before the album opens (privacy: no photos shown before a scan).
    require_scan_for_album: bool = False

    # Invitations and selfie registration (Phase 5)
    invite_days: int = 7
    max_selfies_per_member: int = 6  # a face scan registers up to 3 frames, so two scans fit before old ones are replaced
    min_selfie_face_px: int = 60 # the detected face must be at least this wide, in pixels

    # Matching (Phase 6). Cosine similarity of SFace embeddings. 0.363 is the same-person threshold documented by
    # OpenCV for SFace; the confirm threshold is a stricter, provisional value to be calibrated on real photos.
    match_uncertain_threshold: float = 0.363
    match_confirm_threshold: float = 0.50

    # Phone verification has no SMS provider yet: this fixed code verifies any number.
    static_otp: str = "123456"

    # Public link sharing through a Cloudflare quick tunnel (`cloudflared tunnel --url ... --metrics 127.0.0.1:20241`).
    tunnel_metrics_url: str = "http://127.0.0.1:20241/quicktunnel"
    # Browser origins with these host suffixes may make state-changing requests (the tunnel's address changes each run).
    allowed_origin_suffixes: list[str] = [".trycloudflare.com"]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
