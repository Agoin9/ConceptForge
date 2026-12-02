"""数据库引擎、会话与建表工具（SQLite / SQLAlchemy 2）。"""

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.config.settings import settings
from app.models.base import Base

engine = create_engine(
    settings.DATABASE_URL,
    # SQLite 需要关闭同线程检查，FastAPI 的多线程请求才能正常访问
    connect_args=(
        {"check_same_thread": False}
        if settings.DATABASE_URL.startswith("sqlite")
        else {}
    ),
)

if settings.DATABASE_URL.startswith("sqlite"):
    # SQLite 默认不强制外键约束，需要为每个连接开启
    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)


def get_db():
    """FastAPI 依赖：为每个请求提供数据库会话。"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_db_and_tables() -> None:
    """创建全部数据表（开发环境使用；生产环境建议引入 Alembic 迁移）。"""
    import app.models  # noqa: F401  确保所有模型都已注册到 Base.metadata

    Base.metadata.create_all(bind=engine)
