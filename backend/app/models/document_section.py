"""文档分节模型。"""

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

if TYPE_CHECKING:
    from app.models.concept import Concept
    from app.models.document import Document


class DocumentSection(Base):
    """文档解析后的分节内容（摘要、引言、方法等）。

    updated_at / updated_by：人工修订记录（拆分/合并/编辑时写入）。
    """

    __tablename__ = "document_sections"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    document_id: Mapped[int] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    page_num: Mapped[int] = mapped_column(nullable=False, default=1)
    section_type: Mapped[str] = mapped_column(String(50), nullable=False, default="text")
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    updated_by: Mapped[str | None] = mapped_column(String(50), nullable=True)

    document: Mapped["Document"] = relationship(back_populates="sections")
    source_concepts: Mapped[list["Concept"]] = relationship(back_populates="source_section")
