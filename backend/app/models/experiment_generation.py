"""实验自动生成任务模型。"""

from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class ExperimentGeneration(Base):
    """一次「论文 → UES 实验」自动生成任务。

    design：中间设计方案（步骤 1 输出）；ues：最终 UES 文档（通过
    Schema 校验后才入库）。method: deepseek / fallback。
    """

    __tablename__ = "experiment_generations"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    document_id: Mapped[int] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    method: Mapped[str] = mapped_column(String(20), nullable=False, default="deepseek")
    design: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    ues: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )
