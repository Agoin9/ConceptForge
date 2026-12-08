"""科研报告接口。"""

from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.models.database import get_db
from app.models.project import Project
from app.models.research_report import ResearchReport
from app.schemas.platform import ReportRead
from app.schemas.response import ApiResponse, success
from app.services import report as report_service
from app.services.report_generator import report_to_markdown

router = APIRouter(prefix="/projects/{project_id}/reports", tags=["科研报告"])


@router.post(
    "/generate",
    response_model=ApiResponse[ReportRead],
    summary="生成可追溯科研报告（真实实验记录 + AI 叙述，后台执行）",
)
def generate_report(
    project_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    if report_service.get_processing(db, project_id) is not None:
        raise HTTPException(status_code=409, detail="已有报告生成中，请稍候")

    report = ResearchReport(project_id=project_id, status="processing")
    db.add(report)
    db.commit()
    db.refresh(report)
    background_tasks.add_task(report_service.run_generation_in_background, report.id)
    return success(report)


@router.get(
    "",
    response_model=ApiResponse[ReportRead | None],
    summary="最新科研报告（轮询）",
)
def get_report(project_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return success(report_service.get_latest(db, project_id))


@router.get(
    "/export",
    response_class=PlainTextResponse,
    summary="导出科研报告为 Markdown",
)
def export_report(project_id: int, db: Session = Depends(get_db)) -> PlainTextResponse:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    report = report_service.get_latest(db, project_id)
    if report is None or not report.report:
        raise HTTPException(status_code=404, detail="尚无科研报告")
    markdown = report_to_markdown(report.report)
    return PlainTextResponse(
        content=markdown,
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename=report_{project_id}.md"},
    )
