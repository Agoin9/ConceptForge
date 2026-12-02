"""实验分析任务模型。"""

from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class ExperimentAnalysis(Base):
    """一次实验类型识别与可生成性分析任务。

    method: deepseek / fallback（降级规则分析）。
    report: 可行性分析报告（JSON，结构与 schemas.experiment_analysis 一致）。
    """

    __tablename__ = "experiment_analyses"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    document_id: Mapped[int] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    method: Mapped[str] = mapped_column(String(20), nullable=False, default="deepseek")
    report: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )
