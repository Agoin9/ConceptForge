"""知识概念业务逻辑：提取任务、概念与关系查询。"""

from pathlib import Path

from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session, aliased

from app.models.concept import Concept
from app.models.concept_extraction import ConceptExtraction
from app.models.concept_relation import ConceptRelation
from app.models.database import SessionLocal
from app.models.document import Document
from app.models.document_section import DocumentSection
from app.schemas.concept import ConceptRead, ConceptRelationRead
from app.services.concept_extractor import ExtractionError, extract_concepts, select_sections
from app.services.document import list_document_sections
from app.services.document_parser import extract_pages


def run_extraction_in_background(project_id: int, run_id: int) -> None:
    """后台提取任务：processing → success / failed（使用独立会话）。"""
    db = SessionLocal()
    try:
        run = db.get(ConceptExtraction, run_id)
        if run is None:
            return
        run.status = "processing"
        db.commit()

        # 仅保留最新一次任务记录
        db.execute(
            delete(ConceptExtraction).where(
                ConceptExtraction.project_id == project_id,
                ConceptExtraction.id != run_id,
            )
        )
        db.commit()

        document = db.scalars(
            select(Document)
            .where(Document.project_id == project_id, Document.status == "success")
            .order_by(Document.created_at.desc(), Document.id.desc())
        ).first()
        if document is None:
            raise ExtractionError("请先上传并解析论文文档")

        sections = list_document_sections(db, document.id)
        if not sections:
            raise ExtractionError("文档没有解析出章节，请重新上传解析")

        pages = extract_pages(Path(document.file_path))
        page_map = {page: text for page, text in pages}

        method, note, items, relations = extract_concepts(
            select_sections(sections), page_map
        )
        if not items:
            raise ExtractionError("未能提取到任何概念（请确认论文包含方法章节）")

        # 清空旧概念与关系后重建
        concept_ids = select(Concept.id).where(Concept.project_id == project_id)
        db.execute(
            delete(ConceptRelation).where(
                or_(
                    ConceptRelation.source_concept_id.in_(concept_ids),
                    ConceptRelation.target_concept_id.in_(concept_ids),
                )
            )
        )
        db.execute(delete(Concept).where(Concept.project_id == project_id))

        name_to_id: dict[str, int] = {}
        for item in items:
            concept = Concept(
                project_id=project_id,
                name=item["name"],
                definition=item.get("definition"),
                concept_type=item["category"],
                source_quote=item["source_quote"],
                page_num=item["page_num"] or 1,
                source_section_id=item.get("source_section_id"),
            )
            db.add(concept)
            db.flush()
            name_to_id[concept.name.lower()] = concept.id

        for rel in relations:
            source_id = name_to_id.get(rel["source"].lower())
            target_id = name_to_id.get(rel["target"].lower())
            if source_id and target_id and source_id != target_id:
                db.add(
                    ConceptRelation(
                        source_concept_id=source_id,
                        target_concept_id=target_id,
                        relation_type=rel["relation_type"],
                    )
                )

        run = db.get(ConceptExtraction, run_id)
        run.status = "success"
        run.method = method
        run.error_message = note
        db.commit()
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        run = db.get(ConceptExtraction, run_id)
        if run is not None:
            run.status = "failed"
            run.error_message = str(exc)[:2000]
            db.commit()
    finally:
        db.close()


def get_latest_extraction(db: Session, project_id: int) -> ConceptExtraction | None:
    return db.scalars(
        select(ConceptExtraction)
        .where(ConceptExtraction.project_id == project_id)
        .order_by(ConceptExtraction.created_at.desc(), ConceptExtraction.id.desc())
    ).first()


def get_processing_extraction(db: Session, project_id: int) -> ConceptExtraction | None:
    return db.scalars(
        select(ConceptExtraction)
        .where(
            ConceptExtraction.project_id == project_id,
            ConceptExtraction.status.in_(("pending", "processing")),
        )
    ).first()


def list_concepts_with_section(db: Session, project_id: int) -> list[ConceptRead]:
    rows = db.execute(
        select(Concept, DocumentSection.title)
        .outerjoin(DocumentSection, Concept.source_section_id == DocumentSection.id)
        .where(Concept.project_id == project_id)
        .order_by(Concept.id)
    ).all()
    return [
        ConceptRead(
            id=concept.id,
            project_id=concept.project_id,
            name=concept.name,
            definition=concept.definition,
            concept_type=concept.concept_type,
            source_quote=concept.source_quote,
            page_num=concept.page_num,
            source_section_id=concept.source_section_id,
            source_section_title=section_title,
            source_type=concept.source_type,
            updated_at=concept.updated_at,
            updated_by=concept.updated_by,
        )
        for concept, section_title in rows
    ]


def list_relations(db: Session, project_id: int) -> list[ConceptRelationRead]:
    source = aliased(Concept)
    target = aliased(Concept)
    project_concept_ids = select(Concept.id).where(Concept.project_id == project_id)
    rows = db.execute(
        select(ConceptRelation, source.name, target.name)
        .join(source, ConceptRelation.source_concept_id == source.id)
        .join(target, ConceptRelation.target_concept_id == target.id)
        .where(ConceptRelation.source_concept_id.in_(project_concept_ids))
        .order_by(ConceptRelation.id)
    ).all()
    return [
        ConceptRelationRead(
            id=relation.id,
            source_concept_id=relation.source_concept_id,
            target_concept_id=relation.target_concept_id,
            relation_type=relation.relation_type,
            source_name=source_name,
            target_name=target_name,
        )
        for relation, source_name, target_name in rows
    ]
