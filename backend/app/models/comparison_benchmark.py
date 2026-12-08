"""跨论文方法对比实验工作台任务模型。"""

from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class ComparisonBenchmark(Base):
    """一次跨论文对比实验生成任务。

    - document_ids：参与对比的 2-3 篇论文（同项目）
    - alignment：指标对齐报告（统一指标 / 统一条件 / 固有差异 / 各论文依据）
    - ues：统一基准对比实验的 UES（通过 Schema 校验 + 运行时冒烟测试）
    - experiment_id：生成后创建的实验（复用现有引擎执行与渲染）
    """

    __tablename__ = "comparison_benchmarks"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="processing")
    method: Mapped[str] = mapped_column(String(20), nullable=False, default="deepseek")
    document_ids: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    experiment_id: Mapped[int | None] = mapped_column(
        ForeignKey("experiments.id", ondelete="SET NULL"), nullable=True
    )
    alignment: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    ues: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )
