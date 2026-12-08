"""概念模型。"""

from datetime import datetime
from typing import TYPE_CHECKING, Optional

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

if TYPE_CHECKING:
    from app.models.document_section import DocumentSection
    from app.models.project import Project


class Concept(Base):
    """知识概念（AI 提取 + 人工新增/修订）。

    source_type: ai（AI 提取） / manual（人工新增或修订）
    updated_at / updated_by: 人工修订记录（AI 提取的原始概念为 NULL）。
    """

    __tablename__ = "concepts"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    definition: Mapped[str | None] = mapped_column(Text, nullable=True)
    concept_type: Mapped[str] = mapped_column(
        String(20), nullable=False, default="concept"
    )  # problem / concept / formula / algorithm / parameter / io
    source_quote: Mapped[str] = mapped_column(Text, nullable=False, default="")
    page_num: Mapped[int] = mapped_column(nullable=False, default=1)
    source_section_id: Mapped[int | None] = mapped_column(
        ForeignKey("document_sections.id", ondelete="SET NULL"), nullable=True
    )
    source_type: Mapped[str] = mapped_column(String(20), nullable=False, default="ai")
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    updated_by: Mapped[str | None] = mapped_column(String(50), nullable=True)

    project: Mapped["Project"] = relationship(back_populates="concepts")
    source_section: Mapped[Optional["DocumentSection"]] = relationship(
        back_populates="source_concepts"
    )
