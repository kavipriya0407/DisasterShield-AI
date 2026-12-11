import sqlite3
import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import get_connection, init_db
from app.main import app


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = tmp_path / "test_auth.db"
    monkeypatch.setenv("DISASTERSHIELD_DB_PATH", str(db_file))
    monkeypatch.setenv("DISASTERSHIELD_JWT_SECRET", "pytest-ephemeral-secret-key-at-least-32-chars")
    init_db()
    with TestClient(app) as test_client:
        yield test_client


def test_register_hashes_password_and_returns_jwt(client):
    res = client.post(
        "/api/auth/register",
        json={
            "name": "Asha Kumar",
            "email": "Asha@Example.com",
            "password": "StrongPassword123!",
            "confirm_password": "StrongPassword123!",
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["user"]["email"] == "asha@example.com"
    assert body["user"]["name"] == "Asha Kumar"

    # Verify password is NOT stored in plain text in SQLite
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT password_hash FROM users WHERE email = ?",
            ("asha@example.com",),
        ).fetchone()
        assert row is not None
        assert row["password_hash"] != "StrongPassword123!"
        assert row["password_hash"].startswith("$argon2")
    finally:
        conn.close()


def test_register_duplicate_email_and_password_mismatch(client):
    payload = {
        "name": "Ravi Nair",
        "email": "ravi@example.com",
        "password": "Password123!",
        "confirm_password": "Password123!",
    }
    assert client.post("/api/auth/register", json=payload).status_code == 201

    # Duplicate email (case-insensitive)
    dup_payload = {
        "name": "Ravi Duplicate",
        "email": "RAVI@example.com",
        "password": "AnotherPassword123!",
        "confirm_password": "AnotherPassword123!",
    }
    dup_res = client.post("/api/auth/register", json=dup_payload)
    assert dup_res.status_code == 409

    # Mismatched confirm_password
    mismatch_res = client.post(
        "/api/auth/register",
        json={
            "name": "Mismatch User",
            "email": "mismatch@example.com",
            "password": "Password123!",
            "confirm_password": "DifferentPassword123!",
        },
    )
    assert mismatch_res.status_code == 422


def test_login_valid_and_invalid_credentials(client):
    client.post(
        "/api/auth/register",
        json={
            "name": "Meera Sen",
            "email": "meera@example.com",
            "password": "SafePassword99!",
            "confirm_password": "SafePassword99!",
        },
    )

    # Valid login
    ok_res = client.post(
        "/api/auth/login",
        json={"email": "meera@example.com", "password": "SafePassword99!"},
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["access_token"]
    assert ok_res.json()["user"]["email"] == "meera@example.com"

    # Wrong password
    bad_pw = client.post(
        "/api/auth/login",
        json={"email": "meera@example.com", "password": "WrongPassword!"},
    )
    assert bad_pw.status_code == 401

    # Unknown email
    bad_email = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "SafePassword99!"},
    )
    assert bad_email.status_code == 401


def test_protected_routes_and_logout_revocation(client):
    # Unauthenticated requests rejected
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/services/summary").status_code == 401

    # Register and get token
    reg_res = client.post(
        "/api/auth/register",
        json={
            "name": "Dev Responder",
            "email": "responder@example.com",
            "password": "ResponderPass123!",
            "confirm_password": "ResponderPass123!",
        },
    )
    token = reg_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Protected routes succeed with valid JWT
    me_res = client.get("/api/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "responder@example.com"

    svc_res = client.get("/api/services/summary", headers=headers)
    assert svc_res.status_code == 200

    # Logout revokes token server-side
    logout_res = client.post("/api/auth/logout", headers=headers)
    assert logout_res.status_code == 200
    assert logout_res.json()["logged_out"] is True

    # Reusing revoked token fails
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert client.get("/api/services/summary", headers=headers).status_code == 401
