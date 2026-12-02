"""概念模型。"""

from typing import TYPE_CHECKING, Optional

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

if TYPE_CHECKING:
    from app.models.document_section import DocumentSection
    from app.models.project import Project


class Concept(Base):
    """从论文中抽取的知识概念。"""

    __tablename__ = "concepts"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    definition: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_section_id: Mapped[int | None] = mapped_column(
        ForeignKey("document_sections.id", ondelete="SET NULL"), nullable=True
    )

    project: Mapped["Project"] = relationship(back_populates="concepts")
    source_section: Mapped[Optional["DocumentSection"]] = relationship(
        back_populates="source_concepts"
    )
