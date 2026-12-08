from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.config import get_settings

# In-memory, per-process limits: fine for a single-server proof of concept.
limiter = Limiter(key_func=get_remote_address, enabled=get_settings().rate_limit_enabled)
