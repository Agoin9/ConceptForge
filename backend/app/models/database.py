"""数据库引擎、会话与建表工具（SQLite / SQLAlchemy 2）。"""

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import Session, sessionmaker

from app.config.settings import settings
from app.models.base import Base

# =====================================================================
# 轻量迁移：表结构演进时，为「已存在的旧表」补齐缺失列。
#
# 背景：create_all 只会创建不存在的表，不会修改已有表。开发过程中
# 给 quizzes / questions / concepts / documents 等表新增过列，旧数据库
# 上直接插入新列会报 no such column → 500 服务器内部错误。
# 这里用 SQLite 的 ALTER TABLE ADD COLUMN 做增量补齐（幂等、安全，
# 只加列不删不改；SQLite 对带 REFERENCES 的新列要求默认 NULL，已满足）。
# =====================================================================
_COLUMN_MIGRATIONS: dict[str, dict[str, str]] = {
    "documents": {
        "error_message": "TEXT",
    },
    "concepts": {
        "concept_type": "VARCHAR(20) NOT NULL DEFAULT 'concept'",
        "source_quote": "TEXT NOT NULL DEFAULT ''",
        "page_num": "INTEGER NOT NULL DEFAULT 1",
        "source_type": "VARCHAR(20) NOT NULL DEFAULT 'ai'",
        "updated_at": "DATETIME",
        "updated_by": "VARCHAR(50)",
    },
    "document_sections": {
        "updated_at": "DATETIME",
        "updated_by": "VARCHAR(50)",
    },
    "questions": {
        "sort_order": "INTEGER NOT NULL DEFAULT 0",
        "options": "JSON",
        "explanation": "TEXT",
        "source_quote": "TEXT",
        "page_num": "INTEGER",
        "experiment_id": "INTEGER REFERENCES experiments(id) ON DELETE SET NULL",
    },
    "experiment_specs": {
        "source": "VARCHAR(20) NOT NULL DEFAULT 'ai'",
        "note": "TEXT",
        "created_at": "DATETIME",
    },
    "quizzes": {
        "status": "VARCHAR(20) NOT NULL DEFAULT 'processing'",
        "method": "VARCHAR(20) NOT NULL DEFAULT 'deepseek'",
        "error_message": "TEXT",
    },
}


def migrate_missing_columns() -> None:
    """为已有表补齐缺失列（幂等，可随启动反复执行）。"""
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    for table, columns in _COLUMN_MIGRATIONS.items():
        if table not in existing_tables:
            continue
        existing_columns = {col["name"] for col in inspector.get_columns(table)}
        for name, ddl in columns.items():
            if name in existing_columns:
                continue
            with engine.begin() as conn:
                conn.execute(text(f'ALTER TABLE "{table}" ADD COLUMN {name} {ddl}'))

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
    """创建全部数据表，并为旧表补齐缺失列（开发环境使用；生产建议 Alembic）。"""
    import app.models  # noqa: F401  确保所有模型都已注册到 Base.metadata

    Base.metadata.create_all(bind=engine)
    migrate_missing_columns()
