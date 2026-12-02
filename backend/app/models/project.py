"""项目模型。"""

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

if TYPE_CHECKING:
    from app.models.concept import Concept
    from app.models.document import Document
    from app.models.experiment import Experiment
    from app.models.quiz import Quiz
    from app.models.user import User


class Project(Base):
    """科研项目：论文解析、概念抽取与实验的顶层容器。"""

    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    type: Mapped[str] = mapped_column(String(50), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )

    user: Mapped["User"] = relationship(back_populates="projects")
    documents: Mapped[list["Document"]] = relationship(back_populates="project")
    concepts: Mapped[list["Concept"]] = relationship(back_populates="project")
    experiments: Mapped[list["Experiment"]] = relationship(back_populates="project")
    quizzes: Mapped[list["Quiz"]] = relationship(back_populates="project")
