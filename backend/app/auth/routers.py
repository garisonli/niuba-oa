from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.auth.models import User
from app.auth.schemas import LoginRequest, Token, UserResponse, UserCreate, ChangePasswordRequest
from datetime import timedelta
from app.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    get_current_user,
    require_admin,
)
from app.config import settings

router = APIRouter(prefix="/api/auth", tags=["认证"])

# 记住登录 → 30 天; 不记住 → 用默认配置
_REMEMBER_ME_DAYS = 30


@router.post("/login", response_model=Token)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == req.username).first()
    if not user or not verify_password(req.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="用户名或密码错误")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="账号已禁用")

    expires_delta = None
    if req.remember_me:
        expires_delta = timedelta(days=_REMEMBER_ME_DAYS)

    access_token = create_access_token(data={"sub": user.username}, expires_delta=expires_delta)
    return Token(
        access_token=access_token,
        user=UserResponse.model_validate(user),
    )


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)


@router.post("/users", response_model=UserResponse)
def create_user(user: UserCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    existing = db.query(User).filter(User.username == user.username).first()
    if existing:
        raise HTTPException(status_code=400, detail="用户名已存在")
    new_user = User(
        username=user.username,
        hashed_password=get_password_hash(user.password),
        display_name=user.display_name or user.username,
        role=user.role,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return UserResponse.model_validate(new_user)


@router.get("/users", response_model=list[UserResponse])
def list_users(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    users = db.query(User).all()
    return [UserResponse.model_validate(u) for u in users]


@router.put("/password")
def change_password(
    req: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not verify_password(req.old_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="当前密码错误")
    if len(req.new_password) < 4:
        raise HTTPException(status_code=400, detail="新密码至少4位")
    current_user.hashed_password = get_password_hash(req.new_password)
    db.commit()
    return {"ok": True, "message": "密码修改成功"}


@router.delete("/users/{user_id}")
def delete_user(user_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    if user.id == 1:
        raise HTTPException(status_code=400, detail="不能删除初始管理员")
    db.delete(user)
    db.commit()
    return {"ok": True}


@router.put("/users/{user_id}/password")
def admin_reset_password(
    user_id: int,
    req: ChangePasswordRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    if len(req.new_password) < 4:
        raise HTTPException(status_code=400, detail="密码至少4位")
    user.hashed_password = get_password_hash(req.new_password)
    db.commit()
    return {"ok": True, "message": "密码已重置"}
