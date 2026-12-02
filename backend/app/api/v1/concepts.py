"""知识图谱接口：触发提取、状态查询、概念与关系列表。"""

from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session

from app.models.concept_extraction import ConceptExtraction
from app.models.database import get_db
from app.models.project import Project
from app.schemas.concept import ConceptExtractionRead, ConceptRead, ConceptRelationRead
from app.schemas.response import ApiResponse, success
from app.services import concept as concept_service
from app.services.document import get_latest_success_document

router = APIRouter(prefix="/projects/{project_id}/concepts", tags=["知识图谱"])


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
