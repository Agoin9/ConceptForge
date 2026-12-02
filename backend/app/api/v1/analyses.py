"""实验类型识别与可生成性分析接口。"""

from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session

from app.models.database import get_db
from app.models.experiment_analysis import ExperimentAnalysis
from app.schemas.experiment_analysis import ExperimentAnalysisRead
from app.schemas.response import ApiResponse, success
from app.services import experiment_analysis as analysis_service
from app.services.document import get_document_or_404, list_document_sections

router = APIRouter(prefix="/documents/{document_id}/analysis", tags=["实验分析"])


@router.post(
    "",
    response_model=ApiResponse[ExperimentAnalysisRead],
    summary="触发实验类型识别与可生成性分析（后台执行，DeepSeek 失败自动降级）",
)
def trigger_analysis(
    document_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> Any:
    document = get_document_or_404(db, document_id)
    if document.status != "success":
        raise HTTPException(status_code=400, detail="文档尚未解析成功，请等待解析完成")
    if not list_document_sections(db, document.id):
        raise HTTPException(status_code=400, detail="文档没有解析出章节，请重新上传解析")
    if analysis_service.get_processing_analysis(db, document_id) is not None:
        raise HTTPException(status_code=409, detail="已有分析任务进行中，请稍候")

    run = ExperimentAnalysis(document_id=document_id, status="pending")
    db.add(run)
    db.commit()
    db.refresh(run)

    background_tasks.add_task(analysis_service.run_analysis_in_background, run.id)
    return success(run)


@router.get(
    "",
    response_model=ApiResponse[ExperimentAnalysisRead | None],
    summary="最新分析结果（含可行性分析报告）",
)
def get_analysis(document_id: int, db: Session = Depends(get_db)) -> Any:
    get_document_or_404(db, document_id)
    return success(analysis_service.get_latest_analysis(db, document_id))
