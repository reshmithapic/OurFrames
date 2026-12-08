from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.database.session import get_db
from app.main import app


class _FakeResult:
    def scalar_one(self):
        return "PostgreSQL 18.6 on x86_64-windows"


class _GoodDb:
    def execute(self, *_args, **_kwargs):
        return _FakeResult()


class _BadDb:
    def execute(self, *_args, **_kwargs):
        raise OperationalError("SELECT version()", {}, Exception("connection refused"))


def test_health_ok_when_database_reachable():
    app.dependency_overrides[get_db] = lambda: _GoodDb()
    try:
        body = TestClient(app).get("/api/health").json()
    finally:
        app.dependency_overrides.clear()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["postgres_version"] == "PostgreSQL 18.6"


def test_health_degraded_and_no_secrets_when_database_down():
    app.dependency_overrides[get_db] = lambda: _BadDb()
    try:
        response = TestClient(app).get("/api/health")
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "degraded"
    assert body["database"] == "unavailable"
    assert "refused" not in response.text  # internal error text must not leak
