"""项目管理 CRUD 接口。"""

from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.models.database import get_db
from app.schemas.project import ProjectCreate, ProjectListData, ProjectRead, ProjectUpdate
from app.schemas.response import ApiResponse, success
from app.services import project as project_service

router = APIRouter()


@router.post(
    "",
    response_model=ApiResponse[ProjectRead],
    summary="创建项目",
)
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)) -> Any:
    project = project_service.create_project(db, payload)
    return success(project)


@router.get(
    "",
    response_model=ApiResponse[ProjectListData],
    summary="项目列表（分页）",
)
def list_projects(
    user_id: int | None = Query(default=None, gt=0, description="按所属用户过滤"),
    page: int = Query(default=1, ge=1, description="页码，从 1 开始"),
    page_size: int = Query(default=20, ge=1, le=100, description="每页数量"),
    db: Session = Depends(get_db),
) -> Any:
    items, total = project_service.list_projects(
        db, user_id=user_id, page=page, page_size=page_size
    )
    return success(
        ProjectListData(items=items, total=total, page=page, page_size=page_size)
    )


@router.get(
    "/{project_id}",
    response_model=ApiResponse[ProjectRead],
    summary="项目详情",
)
def get_project(project_id: int, db: Session = Depends(get_db)) -> Any:
    project = project_service.get_project_or_404(db, project_id)
    return success(project)


@router.put(
    "/{project_id}",
    response_model=ApiResponse[ProjectRead],
    summary="更新项目",
)
def update_project(
    project_id: int, payload: ProjectUpdate, db: Session = Depends(get_db)
) -> Any:
    project = project_service.get_project_or_404(db, project_id)
    project = project_service.update_project(db, project, payload)
    return success(project)


@router.delete(
    "/{project_id}",
    response_model=ApiResponse[None],
    summary="删除项目",
)
def delete_project(project_id: int, db: Session = Depends(get_db)) -> Any:
    project = project_service.get_project_or_404(db, project_id)
    project_service.delete_project(db, project)
    return success(None)
