"""概念关系模型。"""

from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

if TYPE_CHECKING:
    from app.models.concept import Concept


class ConceptRelation(Base):
    """概念之间的关系（如：包含、因果、同义等）。"""

    __tablename__ = "concept_relations"
    __table_args__ = (
        UniqueConstraint(
            "source_concept_id", "target_concept_id", "relation_type",
            name="uq_concept_relation",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    source_concept_id: Mapped[int] = mapped_column(
        ForeignKey("concepts.id", ondelete="CASCADE"), index=True, nullable=False
    )
    target_concept_id: Mapped[int] = mapped_column(
        ForeignKey("concepts.id", ondelete="CASCADE"), index=True, nullable=False
    )
    relation_type: Mapped[str] = mapped_column(String(50), nullable=False)

    source_concept: Mapped["Concept"] = relationship(foreign_keys=[source_concept_id])
    target_concept: Mapped["Concept"] = relationship(foreign_keys=[target_concept_id])
