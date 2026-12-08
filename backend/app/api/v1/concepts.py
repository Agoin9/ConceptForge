"""知识图谱接口：触发提取、状态查询、概念与关系列表 + 手动增删改查。"""

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import delete, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.concept import Concept
from app.models.concept_extraction import ConceptExtraction
from app.models.concept_relation import ConceptRelation
from app.models.database import get_db
from app.models.project import Project
from app.schemas.concept import (
    ConceptCreate,
    ConceptExtractionRead,
    ConceptRead,
    ConceptRelationRead,
    ConceptUpdate,
    RelationCreate,
    RelationUpdate,
)
from app.schemas.response import ApiResponse, success
from app.services import concept as concept_service
from app.services.document import get_latest_success_document

router = APIRouter(prefix="/projects/{project_id}/concepts", tags=["知识图谱"])
# 概念/关系按 ID 操作的全局路由
concepts_global_router = APIRouter(prefix="/concepts", tags=["知识图谱"])


def _now() -> datetime:
    """统一的人工修订时间（naive UTC，与 SQLite 存储一致）。"""
    return datetime.now(timezone.utc).replace(tzinfo=None)


@router.post(
    "/extract",
    response_model=ApiResponse[ConceptExtractionRead],
    summary="触发概念提取（后台执行，DeepSeek 失败自动降级）",
)
def trigger_extraction(
    project_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    if get_latest_success_document(db, project_id) is None:
        raise HTTPException(status_code=400, detail="请先上传并解析论文文档")
    if concept_service.get_processing_extraction(db, project_id) is not None:
        raise HTTPException(status_code=409, detail="已有提取任务进行中，请稍候")

    run = ConceptExtraction(project_id=project_id, status="pending")
    db.add(run)
    db.commit()
    db.refresh(run)

    background_tasks.add_task(
        concept_service.run_extraction_in_background, project_id, run.id
    )
    return success(run)


@router.get(
    "/extraction",
    response_model=ApiResponse[ConceptExtractionRead | None],
    summary="最新提取任务状态（轮询）",
)
def get_latest_extraction(project_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return success(concept_service.get_latest_extraction(db, project_id))


@router.get(
    "",
    response_model=ApiResponse[list[ConceptRead]],
    summary="概念列表（含原文依据与页码）",
)
def list_concepts(project_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return success(concept_service.list_concepts_with_section(db, project_id))


@router.get(
    "/relations",
    response_model=ApiResponse[list[ConceptRelationRead]],
    summary="概念关系列表（含两端概念名称）",
)
def list_relations(project_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return success(concept_service.list_relations(db, project_id))


# ============ 概念手动增删改查（source_type = manual，与 AI 提取区分） ============


def _concept_read(db: Session, concept: Concept) -> ConceptRead:
    title = None
    if concept.source_section_id is not None:
        from app.models.document_section import DocumentSection

        section = db.get(DocumentSection, concept.source_section_id)
        title = section.title if section else None
    return ConceptRead(
        id=concept.id,
        project_id=concept.project_id,
        name=concept.name,
        definition=concept.definition,
        concept_type=concept.concept_type,
        source_quote=concept.source_quote,
        page_num=concept.page_num,
        source_section_id=concept.source_section_id,
        source_section_title=title,
        source_type=concept.source_type,
        updated_at=concept.updated_at,
        updated_by=concept.updated_by,
    )


@router.post(
    "",
    response_model=ApiResponse[ConceptRead],
    summary="手动新增概念（标记 source_type=manual）",
)
def create_concept(
    project_id: int, payload: ConceptCreate, db: Session = Depends(get_db)
) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    concept = Concept(
        project_id=project_id,
        source_type="manual",
        updated_at=_now(),
        updated_by="manual",
        **payload.model_dump(),
    )
    db.add(concept)
    db.commit()
    db.refresh(concept)
    return success(_concept_read(db, concept))


@concepts_global_router.put(
    "/{concept_id}",
    response_model=ApiResponse[ConceptRead],
    summary="手动修订概念（定义/解释/原文依据等，标记人工修订）",
)
def update_concept(
    concept_id: int, payload: ConceptUpdate, db: Session = Depends(get_db)
) -> Any:
    concept = db.get(Concept, concept_id)
    if concept is None:
        raise HTTPException(status_code=404, detail="概念不存在")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(concept, field, value)
    concept.source_type = "manual"
    concept.updated_at = _now()
    concept.updated_by = "manual"
    db.commit()
    db.refresh(concept)
    return success(_concept_read(db, concept))


@concepts_global_router.delete(
    "/{concept_id}",
    response_model=ApiResponse[None],
    summary="删除概念（连带删除其关系）",
)
def delete_concept(concept_id: int, db: Session = Depends(get_db)) -> Any:
    concept = db.get(Concept, concept_id)
    if concept is None:
        raise HTTPException(status_code=404, detail="概念不存在")
    db.execute(
        delete(ConceptRelation).where(
            or_(
                ConceptRelation.source_concept_id == concept_id,
                ConceptRelation.target_concept_id == concept_id,
            )
        )
    )
    db.delete(concept)
    db.commit()
    return success(None)


# ============ 概念关系手动增删改 ============


@router.post(
    "/relations",
    response_model=ApiResponse[ConceptRelationRead],
    summary="手动新增概念关系（前置知识/组成/步骤/相关）",
)
def create_relation(
    project_id: int, payload: RelationCreate, db: Session = Depends(get_db)
) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    source = db.get(Concept, payload.source_concept_id)
    target = db.get(Concept, payload.target_concept_id)
    if source is None or target is None:
        raise HTTPException(status_code=404, detail="关联的概念不存在")
    if source.id == target.id:
        raise HTTPException(status_code=422, detail="不能创建指向自身的关系")
    relation = ConceptRelation(
        source_concept_id=payload.source_concept_id,
        target_concept_id=payload.target_concept_id,
        relation_type=payload.relation_type,
    )
    db.add(relation)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="该关系已存在") from None
    db.refresh(relation)
    return success(
        ConceptRelationRead(
            id=relation.id,
            source_concept_id=relation.source_concept_id,
            target_concept_id=relation.target_concept_id,
            relation_type=relation.relation_type,
            source_name=source.name,
            target_name=target.name,
        )
    )


@concepts_global_router.put(
    "/relations/{relation_id}",
    response_model=ApiResponse[ConceptRelationRead],
    summary="修改关系类型",
)
def update_relation(
    relation_id: int, payload: RelationUpdate, db: Session = Depends(get_db)
) -> Any:
    relation = db.get(ConceptRelation, relation_id)
    if relation is None:
        raise HTTPException(status_code=404, detail="关系不存在")
    relation.relation_type = payload.relation_type
    db.commit()
    db.refresh(relation)
    source = db.get(Concept, relation.source_concept_id)
    target = db.get(Concept, relation.target_concept_id)
    return success(
        ConceptRelationRead(
            id=relation.id,
            source_concept_id=relation.source_concept_id,
            target_concept_id=relation.target_concept_id,
            relation_type=relation.relation_type,
            source_name=source.name if source else "",
            target_name=target.name if target else "",
        )
    )


@concepts_global_router.delete(
    "/relations/{relation_id}",
    response_model=ApiResponse[None],
    summary="删除概念关系",
)
def delete_relation(relation_id: int, db: Session = Depends(get_db)) -> Any:
    relation = db.get(ConceptRelation, relation_id)
    if relation is None:
        raise HTTPException(status_code=404, detail="关系不存在")
    db.delete(relation)
    db.commit()
    return success(None)
