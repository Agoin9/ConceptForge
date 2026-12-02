"""项目管理业务逻辑。"""

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.project import Project
from app.models.user import User
from app.schemas.project import ProjectCreate, ProjectUpdate


def get_project_or_404(db: Session, project_id: int) -> Project:
    """按 ID 获取项目，不存在时抛出 404。"""
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return project


def create_project(db: Session, data: ProjectCreate) -> Project:
    """创建项目（校验所属用户存在）。"""
    if db.get(User, data.user_id) is None:
        raise HTTPException(status_code=404, detail="用户不存在")
    project = Project(**data.model_dump())
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


def list_projects(
    db: Session,
    *,
    user_id: int | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Project], int]:
    """分页查询项目列表，可按用户过滤。"""
    stmt = select(Project)
    count_stmt = select(func.count()).select_from(Project)
    if user_id is not None:
        stmt = stmt.where(Project.user_id == user_id)
        count_stmt = count_stmt.where(Project.user_id == user_id)

    total = db.scalar(count_stmt) or 0
    items = db.scalars(
        stmt.order_by(Project.created_at.desc(), Project.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return list(items), total


def update_project(db: Session, project: Project, data: ProjectUpdate) -> Project:
    """更新项目（仅更新传入的字段）。"""
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(project, field, value)
    db.commit()
    db.refresh(project)
    return project


def delete_project(db: Session, project: Project) -> None:
    """删除项目（关联数据由数据库外键级联删除）。"""
    db.delete(project)
    db.commit()
