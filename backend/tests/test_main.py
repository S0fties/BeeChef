"""Initial smoke test suite for the BeeChef backend API.

This test file serves as a baseline sanity check to verify that the FastAPI
application initializes correctly and to support the CI pipeline workflow
before feature-specific test suites are introduced.
"""

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import app

client = TestClient(app)


def test_read_root():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {"message": "BeeChef Backend API System!"}


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_cors_origins_list_parses_comma_separated_origins():
    cfg = Settings(
        DATABASE_URL="postgresql+psycopg://u:p@localhost:5432/db",
        SECRET_KEY="test-secret",
        ACCESS_TOKEN_EXPIRE_MINUTES=30,
        CORS_ORIGINS="https://beechef.me, http://localhost:5173 , ",
    )
    assert cfg.cors_origins_list == ["https://beechef.me", "http://localhost:5173"]
