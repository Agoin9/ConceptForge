"""实验分析业务逻辑：后台分析任务与查询。"""

from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.database import SessionLocal
from app.models.document import Document
from app.models.experiment_analysis import ExperimentAnalysis
from app.services.concept_extractor import select_sections
from app.services.document import list_document_sections
from app.services.document_parser import extract_pages
from app.services.experiment_analyzer import AnalysisError, extract_analysis


def run_analysis_in_background(analysis_id: int) -> None:
    """后台分析任务：processing → success / failed（使用独立会话）。"""
    db = SessionLocal()
    try:
        analysis = db.get(ExperimentAnalysis, analysis_id)
        if analysis is None:
            return
        analysis.status = "processing"
        db.commit()

        # 仅保留该文档最新一次分析记录
        db.execute(
            delete(ExperimentAnalysis).where(
                ExperimentAnalysis.document_id == analysis.document_id,
                ExperimentAnalysis.id != analysis_id,
            )
        )
        db.commit()

        document = db.get(Document, analysis.document_id)
        if document is None:
            raise AnalysisError("文档不存在")
        if document.status != "success":
            raise AnalysisError("文档尚未解析成功，请等待解析完成")

        sections = list_document_sections(db, document.id)
        if not sections:
            raise AnalysisError("文档没有解析出章节，请重新上传解析")

        pages = extract_pages(Path(document.file_path))
        page_map = {page: text for page, text in pages}

        method, note, report = extract_analysis(select_sections(sections), page_map)

        analysis = db.get(ExperimentAnalysis, analysis_id)
        analysis.status = "success"
        analysis.method = method
        analysis.report = report
        analysis.error_message = note
        db.commit()
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        analysis = db.get(ExperimentAnalysis, analysis_id)
        if analysis is not None:
            analysis.status = "failed"
            analysis.error_message = str(exc)[:2000]
            db.commit()
    finally:
        db.close()


def get_latest_analysis(db: Session, document_id: int) -> ExperimentAnalysis | None:
    return db.scalars(
        select(ExperimentAnalysis)
        .where(ExperimentAnalysis.document_id == document_id)
        .order_by(ExperimentAnalysis.created_at.desc(), ExperimentAnalysis.id.desc())
    ).first()


def get_processing_analysis(db: Session, document_id: int) -> ExperimentAnalysis | None:
    return db.scalars(
        select(ExperimentAnalysis)
        .where(
            ExperimentAnalysis.document_id == document_id,
            ExperimentAnalysis.status.in_(("pending", "processing")),
        )
    ).first()
