"""跨论文对比实验工作台接口。"""

from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session

from app.models.comparison_benchmark import ComparisonBenchmark
from app.models.database import get_db
from app.models.document import Document
from app.models.project import Project
from app.schemas.comparison import ComparisonGenerateRequest, ComparisonRead
from app.schemas.response import ApiResponse, success
from app.services import comparison as comparison_service

router = APIRouter(prefix="/projects/{project_id}/comparisons", tags=["对比实验"])


@router.post(
    "/generate",
    response_model=ApiResponse[ComparisonRead],
    summary="生成跨论文对比实验（2-3 篇同项目论文，统一指标基准）",
)
def generate_comparison(
    project_id: int,
    payload: ComparisonGenerateRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    if comparison_service.get_processing(db, project_id) is not None:
        raise HTTPException(status_code=409, detail="已有对比实验生成中，请稍候")

    for doc_id in payload.document_ids:
        doc = db.get(Document, doc_id)
        if doc is None or doc.project_id != project_id:
            raise HTTPException(status_code=404, detail=f"文档 {doc_id} 不存在或不属于该项目")
        if doc.status != "success":
            raise HTTPException(status_code=400, detail=f"文档「{doc.filename}」尚未解析成功")

    benchmark = ComparisonBenchmark(
        project_id=project_id,
        status="processing",
        document_ids=payload.document_ids,
    )
    db.add(benchmark)
    db.commit()
    db.refresh(benchmark)
    background_tasks.add_task(comparison_service.run_generation_in_background, benchmark.id)
    return success(benchmark)


@router.get(
    "",
    response_model=ApiResponse[ComparisonRead | None],
    summary="最新对比实验（对齐报告 + UES + 实验 ID，轮询）",
)
def get_comparison(project_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return success(comparison_service.get_latest(db, project_id))
