"""用户业务逻辑。"""

from sqlalchemy import func, select

from app.models.database import SessionLocal
from app.models.user import User


def ensure_demo_user() -> None:
    """开发环境兜底：users 表为空时自动创建 demo 用户（id=1）。

    用户体系（注册/登录）接入前的临时方案——前端目前固定以 user_id=1
    创建项目，缺少该用户会导致「新建项目」报「用户不存在」。
    """
    db = SessionLocal()
    try:
        count = db.scalar(select(func.count()).select_from(User)) or 0
        if count == 0:
            db.add(User(username="demo", password_hash="demo-placeholder"))
            db.commit()
            print("[dev] users 表为空，已自动创建 demo 用户（id=1）")
    finally:
        db.close()
