"""文档业务逻辑：上传记录、后台解析、章节查询。"""

from pathlib import Path

from fastapi import HTTPException
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.models.database import SessionLocal
from app.models.document import Document
from app.models.document_section import DocumentSection
from app.services.document_parser import ParseError, extract_pages, split_into_sections


def parse_document_in_background(document_id: int) -> None:
    """后台解析任务：processing → success / failed（使用独立会话）。"""
    db = SessionLocal()
    try:
        document = db.get(Document, document_id)
        if document is None:
            return

        document.status = "processing"
        document.error_message = None
        db.commit()

        sections = split_into_sections(extract_pages(Path(document.file_path)))

        # 重新解析时清空旧章节
        db.execute(
            delete(DocumentSection).where(DocumentSection.document_id == document_id)
        )
        for section in sections:
            db.add(DocumentSection(document_id=document_id, **section))

        document.status = "success"
        db.commit()
    except ParseError as exc:
        db.rollback()
        _mark_failed(db, document_id, str(exc))
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        _mark_failed(db, document_id, f"解析失败：{exc}")
    finally:
        db.close()


def _mark_failed(db: Session, document_id: int, message: str) -> None:
    document = db.get(Document, document_id)
    if document is not None:
        document.status = "failed"
        document.error_message = message[:2000]
        db.commit()


def recover_interrupted_documents() -> None:
    """应用启动时：将中断在 processing 状态的文档标记为 failed。"""
    db = SessionLocal()
    try:
        db.execute(
            update(Document)
            .where(Document.status == "processing")
            .values(status="failed", error_message="服务重启导致解析中断，请重新上传")
        )
        db.commit()
    finally:
        db.close()


def get_document_or_404(db: Session, document_id: int) -> Document:
    document = db.get(Document, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="文档不存在")
    return document


def list_project_documents(db: Session, project_id: int) -> list[Document]:
    return list(
        db.scalars(
            select(Document)
            .where(Document.project_id == project_id)
            .order_by(Document.created_at.desc(), Document.id.desc())
        ).all()
    )


def list_document_sections(db: Session, document_id: int) -> list[DocumentSection]:
    return list(
        db.scalars(
            select(DocumentSection)
            .where(DocumentSection.document_id == document_id)
            .order_by(DocumentSection.page_num, DocumentSection.id)
        ).all()
    )


def get_latest_success_document(db: Session, project_id: int) -> Document | None:
    """项目最新解析成功的文档（概念提取的输入来源）。"""
    return db.scalars(
        select(Document)
        .where(Document.project_id == project_id, Document.status == "success")
        .order_by(Document.created_at.desc(), Document.id.desc())
    ).first()
