import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash

from app.database import get_connection, utc_now_iso

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24  # 24 hours
SECRET_FILE_PATH = Path(__file__).resolve().parent.parent / ".jwt_secret"

password_hasher = PasswordHash.recommended()
bearer_scheme = HTTPBearer(auto_error=False)


def get_jwt_secret() -> str:
    env_secret = os.getenv("DISASTERSHIELD_JWT_SECRET") or os.getenv("JWT_SECRET_KEY")
    if env_secret:
        return env_secret

    if SECRET_FILE_PATH.exists():
        stored = SECRET_FILE_PATH.read_text(encoding="utf-8").strip()
        if stored:
            return stored

    generated = secrets.token_urlsafe(64)
    SECRET_FILE_PATH.write_text(generated, encoding="utf-8")
    return generated


def hash_password(plain_password: str) -> str:
    return password_hasher.hash(plain_password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return password_hasher.verify(plain_password, hashed_password)
    except Exception:
        return False


def create_access_token(user_id: int, email: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "email": email,
        "jti": uuid.uuid4().hex,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(token, get_jwt_secret(), algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def revoke_token_jti(jti: str) -> None:
    conn = get_connection()
    try:
        conn.execute(
            "INSERT OR IGNORE INTO revoked_tokens (jti, revoked_at) VALUES (?, ?)",
            (jti, utc_now_iso()),
        )
        conn.commit()
    finally:
        conn.close()


def is_token_revoked(jti: str) -> bool:
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT 1 FROM revoked_tokens WHERE jti = ?", (jti,)
        ).fetchone()
        return row is not None
    finally:
        conn.close()


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(credentials.credentials)
    jti = payload.get("jti")
    sub = payload.get("sub")

    if not jti or not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication payload.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if is_token_revoked(jti):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has been logged out. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    conn = get_connection()
    try:
        user = conn.execute(
            """
            SELECT id, name, email, role, organization, region, is_active, created_at
            FROM users WHERE id = ?
            """,
            (int(sub),),
        ).fetchone()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User account not found.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        user_dict = dict(user)
        user_dict["is_active"] = bool(user_dict.get("is_active", 1))
        if not user_dict["is_active"]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account has been deactivated. Contact an administrator.",
            )
        user_dict["jti"] = jti
        return user_dict
    finally:
        conn.close()


def require_admin(current_user: dict = Depends(get_current_user)) -> dict:
    if str(current_user.get("role", "")).upper() != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required.",
        )
    return current_user


def require_rescue_authority(current_user: dict = Depends(get_current_user)) -> dict:
    if str(current_user.get("role", "")).upper() != "RESCUE_AUTHORITY":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Rescue Authority privileges required.",
        )
    return current_user


def require_services_manager(current_user: dict = Depends(get_current_user)) -> dict:
    """Allow ADMIN or RESCUE_AUTHORITY accounts to mutate Services Hub records."""
    if str(current_user.get("role", "")).upper() not in {"ADMIN", "RESCUE_AUTHORITY"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Read-only access: only Administrators or authorized Rescue Authorities can modify Emergency Services.",
        )
    return current_user
