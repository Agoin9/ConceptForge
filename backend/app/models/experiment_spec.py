"""实验配置版本模型。"""

from typing import TYPE_CHECKING

from sqlalchemy import JSON, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

if TYPE_CHECKING:
    from app.models.experiment import Experiment


class ExperimentSpec(Base):
    """实验的配置快照，按 version 递增管理多个版本。"""

    __tablename__ = "experiment_specs"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    experiment_id: Mapped[int] = mapped_column(
        ForeignKey("experiments.id", ondelete="CASCADE"), index=True, nullable=False
    )
    spec_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    version: Mapped[int] = mapped_column(nullable=False, default=1)

    experiment: Mapped["Experiment"] = relationship(back_populates="specs")
