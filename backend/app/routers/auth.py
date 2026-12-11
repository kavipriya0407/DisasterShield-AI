import sqlite3
from fastapi import APIRouter, Depends, HTTPException, status

from app.database import get_connection, utc_now_iso
from app.schemas import AuthResponse, UserLogin, UserPublic, UserRegister
from app.security import (
    create_access_token,
    get_current_user,
    hash_password,
    revoke_token_jti,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_user(payload: UserRegister):
    normalized_email = payload.email.strip().lower()
    cleaned_name = payload.name.strip()
    if len(cleaned_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Name must be at least 2 characters.",
        )

    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT id FROM users WHERE LOWER(email) = ?", (normalized_email,)
        ).fetchone()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email is already registered.",
            )

        password_hash = hash_password(payload.password)
        created_at = utc_now_iso()

        cursor = conn.execute(
            """
            INSERT INTO users (name, email, password_hash, role, created_at)
            VALUES (?, ?, ?, 'responder', ?)
            """,
            (cleaned_name, normalized_email, password_hash, created_at),
        )
        conn.commit()
        user_id = cursor.lastrowid

        user_row = conn.execute(
            """
            SELECT id, name, email, role, organization, region, is_active, created_at
            FROM users WHERE id = ?
            """,
            (user_id,),
        ).fetchone()
        user_dict = dict(user_row)
        user_dict["is_active"] = bool(user_dict.get("is_active", 1))
        token = create_access_token(user_dict["id"], user_dict["email"])
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": user_dict,
        }
    except sqlite3.IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email is already registered.",
        ) from exc
    finally:
        conn.close()


@router.post("/login", response_model=AuthResponse)
def login_user(payload: UserLogin):
    normalized_email = payload.email.strip().lower()
    conn = get_connection()
    try:
        user_row = conn.execute(
            """
            SELECT id, name, email, password_hash, role, organization, region, is_active, created_at
            FROM users WHERE LOWER(email) = ?
            """,
            (normalized_email,),
        ).fetchone()

        if not user_row or not verify_password(
            payload.password, user_row["password_hash"]
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if not bool(user_row["is_active"]):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account has been deactivated. Contact an administrator.",
            )

        token = create_access_token(user_row["id"], user_row["email"])
        user_public = {
            "id": user_row["id"],
            "name": user_row["name"],
            "email": user_row["email"],
            "role": user_row["role"],
            "organization": user_row["organization"] or "",
            "region": user_row["region"] or "Metro Basin",
            "is_active": bool(user_row["is_active"]),
            "created_at": user_row["created_at"],
        }
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": user_public,
        }
    finally:
        conn.close()


@router.get("/me", response_model=UserPublic)
def read_current_user(current_user: dict = Depends(get_current_user)):
    return {
        "id": current_user["id"],
        "name": current_user["name"],
        "email": current_user["email"],
        "role": current_user["role"],
        "organization": current_user.get("organization", ""),
        "region": current_user.get("region", "Metro Basin"),
        "is_active": bool(current_user.get("is_active", True)),
        "created_at": current_user["created_at"],
    }


@router.post("/logout")
def logout_user(current_user: dict = Depends(get_current_user)):
    revoke_token_jti(current_user["jti"])
    return {"logged_out": True, "message": "Signed out successfully."}
