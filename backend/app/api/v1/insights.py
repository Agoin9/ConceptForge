"""AI 创新点探索接口。"""

from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session

from app.models.database import get_db
from app.models.insight import Insight
from app.models.project import Project
from app.schemas.platform import InsightRead
from app.schemas.response import ApiResponse, success
from app.services import insight as insight_service

router = APIRouter(prefix="/projects/{project_id}/insights", tags=["创新点探索"])


@router.post(
    "/generate",
    response_model=ApiResponse[InsightRead],
    summary="触发创新点探索（局限性 / 改进假设 / 建议实验，后台执行）",
)
def generate_insights(
    project_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    if insight_service.get_processing(db, project_id) is not None:
        raise HTTPException(status_code=409, detail="已有探索任务进行中，请稍候")

    insight = Insight(project_id=project_id, status="processing")
    db.add(insight)
    db.commit()
    db.refresh(insight)
    background_tasks.add_task(insight_service.run_generation_in_background, insight.id)
    return success(insight)


@router.get(
    "",
    response_model=ApiResponse[InsightRead | None],
    summary="最新创新点探索结果（轮询）",
)
def get_insights(project_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return success(insight_service.get_latest(db, project_id))
