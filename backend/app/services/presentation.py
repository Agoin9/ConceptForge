"""组会讲解业务逻辑：后台生成、查询、Markdown 导出。"""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.concept import Concept
from app.models.database import SessionLocal
from app.models.document import Document
from app.models.document_section import DocumentSection
from app.models.experiment import Experiment
from app.models.presentation import Presentation
from app.models.project import Project
from app.services.presentation_generator import generate_script


def run_generation_in_background(presentation_id: int) -> None:
    """后台生成讲解脚本。"""
    db = SessionLocal()
    try:
        presentation = db.get(Presentation, presentation_id)
        if presentation is None:
            return
        project = db.get(Project, presentation.project_id)
        sections = list(
            db.scalars(
                select(DocumentSection)
                .join(Document, Document.id == DocumentSection.document_id)
                .where(Document.project_id == presentation.project_id)
                .order_by(DocumentSection.page_num, DocumentSection.id)
            ).all()
        )
        concepts = list(
            db.scalars(
                select(Concept).where(Concept.project_id == presentation.project_id).order_by(Concept.id)
            ).all()
        )
        experiments = list(
            db.scalars(
                select(Experiment).where(Experiment.project_id == presentation.project_id).order_by(Experiment.id)
            ).all()
        )
        method, script = generate_script(
            sections, concepts, experiments, project.name if project else ""
        )

        # 仅保留最新一份
        db.execute(
            delete(Presentation).where(
                Presentation.project_id == presentation.project_id,
                Presentation.id != presentation_id,
            )
        )
        presentation = db.get(Presentation, presentation_id)
        presentation.status = "success"
        presentation.method = method
        presentation.script = script
        presentation.error_message = None
        db.commit()
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        presentation = db.get(Presentation, presentation_id)
        if presentation is not None:
            presentation.status = "failed"
            presentation.error_message = str(exc)[:2000]
            db.commit()
    finally:
        db.close()


def get_latest(db: Session, project_id: int) -> Presentation | None:
    return db.scalars(
        select(Presentation)
        .where(Presentation.project_id == project_id)
        .order_by(Presentation.created_at.desc(), Presentation.id.desc())
    ).first()


def get_processing(db: Session, project_id: int) -> Presentation | None:
    return db.scalars(
        select(Presentation)
        .where(Presentation.project_id == project_id, Presentation.status == "processing")
    ).first()
