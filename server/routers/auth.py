from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import auth
import models
from dependencies import get_db, require_bandleader

router = APIRouter(
    prefix="/api/auth",
    tags=["auth"],
)


class UserCreateRequest(BaseModel):
    username: str = Field(min_length=1, max_length=150)
    email: Optional[EmailStr] = None
    password: str = Field(min_length=4, max_length=128)
    role: Literal["bandleader", "user"] = "user"

    @field_validator("username")
    @classmethod
    def trim_username(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("El nombre de usuario no puede estar vacío")
        return cleaned


class UserUpdateRequest(BaseModel):
    role: Optional[Literal["bandleader", "user"]] = None
    is_active: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=4, max_length=128)
    email: Optional[EmailStr] = None


class UserAdminResponse(BaseModel):
    id: int
    username: str
    email: str
    role: Literal["bandleader", "user"]
    is_active: bool
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


@router.post("/token", response_model=dict)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = auth.authenticate_user(db, form_data.username, form_data.password)
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    role = getattr(user, "role", "bandleader") or "bandleader"
    access_token = auth.create_access_token(data={"sub": user.username, "role": role})
    return {"access_token": access_token, "token_type": "bearer", "role": role}


@router.get("/users", response_model=List[UserAdminResponse])
def list_users(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_bandleader),
):
    users = db.query(models.User).order_by(func.lower(models.User.username), models.User.id).all()
    return [user.to_dict() for user in users]


@router.post("/users", response_model=UserAdminResponse)
def create_user(
    payload: UserCreateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_bandleader),
):
    existing = (
        db.query(models.User.id)
        .filter(func.lower(models.User.username) == payload.username.lower())
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Ya existe un usuario con ese nombre")

    slug = "".join(ch for ch in payload.username.lower() if ch.isalnum()) or "user"
    email = str(payload.email) if payload.email else f"{slug}@local.band"
    email_taken = (
        db.query(models.User.id)
        .filter(func.lower(models.User.email) == email.lower())
        .first()
    )
    if email_taken:
        raise HTTPException(status_code=409, detail="Ya existe un usuario con ese correo")

    user = models.User(
        username=payload.username,
        email=email,
        hashed_password=auth.get_password_hash(payload.password),
        role=payload.role,
        is_active=True,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="No se pudo crear el usuario")
    db.refresh(user)
    return user.to_dict()


@router.put("/users/{user_id}", response_model=UserAdminResponse)
def update_user(
    user_id: int,
    payload: UserUpdateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_bandleader),
):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")

    if user.id == current_user.id:
        if payload.role is not None and payload.role != "bandleader":
            raise HTTPException(status_code=400, detail="No puedes quitarte el rol de bandleader a ti mismo")
        if payload.is_active is False:
            raise HTTPException(status_code=400, detail="No puedes desactivar tu propia cuenta")

    if payload.role is not None:
        user.role = payload.role
    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.password is not None:
        user.hashed_password = auth.get_password_hash(payload.password)
    if payload.email is not None:
        email = str(payload.email)
        taken = (
            db.query(models.User.id)
            .filter(func.lower(models.User.email) == email.lower(), models.User.id != user_id)
            .first()
        )
        if taken:
            raise HTTPException(status_code=409, detail="Ya existe un usuario con ese correo")
        user.email = email

    db.commit()
    db.refresh(user)
    return user.to_dict()


@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_bandleader),
):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="No puedes eliminar tu propia cuenta")

    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")

    db.delete(user)
    db.commit()
    return {"message": "Usuario eliminado correctamente"}
