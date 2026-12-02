"""组会讲解中心接口。"""

from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.models.database import get_db
from app.models.presentation import Presentation
from app.models.project import Project
from app.schemas.presentation import PresentationRead, script_to_markdown
from app.schemas.response import ApiResponse, success
from app.services import presentation as presentation_service

router = APIRouter(prefix="/projects/{project_id}/presentations", tags=["组会讲解"])


@router.post(
    "/generate",
    response_model=ApiResponse[PresentationRead],
    summary="生成讲解脚本（八段式 + 讨论问题，后台执行）",
)
def generate_presentation(
    project_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    if presentation_service.get_processing(db, project_id) is not None:
        raise HTTPException(status_code=409, detail="已有讲解脚本生成中，请稍候")

    presentation = Presentation(project_id=project_id, status="processing")
    db.add(presentation)
    db.commit()
    db.refresh(presentation)
    background_tasks.add_task(
        presentation_service.run_generation_in_background, presentation.id
    )
    return success(presentation)


@router.get(
    "",
    response_model=ApiResponse[PresentationRead | None],
    summary="最新讲解脚本（轮询）",
)
def get_presentation(project_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return success(presentation_service.get_latest(db, project_id))


@router.get(
    "/export",
    response_class=PlainTextResponse,
    summary="导出讲解脚本为 Markdown",
)
def export_presentation(project_id: int, db: Session = Depends(get_db)) -> PlainTextResponse:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    presentation = presentation_service.get_latest(db, project_id)
    if presentation is None or not presentation.script:
        raise HTTPException(status_code=404, detail="尚无讲解脚本")
    markdown = script_to_markdown(presentation.script)
    return PlainTextResponse(
        content=markdown,
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename=presentation_{project_id}.md"},
    )
