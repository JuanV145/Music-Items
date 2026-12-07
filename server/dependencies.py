from database import SessionLocal
from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session
from typing import Optional
import auth


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    if authorization is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        scheme, token = authorization.split()
        if scheme.lower() != "bearer":
            raise HTTPException(status_code=401, detail="Invalid authentication scheme")
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid authorization header")
    return auth.get_current_user_token(token, db)


def require_bandleader(current_user=Depends(get_current_user)):
    if getattr(current_user, "role", "bandleader") != "bandleader":
        raise HTTPException(
            status_code=403,
            detail="Solo el bandleader tiene permiso para realizar esta acción",
        )
    return current_user