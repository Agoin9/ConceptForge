"""API v1 路由汇总。

各业务模块的路由文件放在本目录下（如 projects.py、documents.py、
concepts.py、analyses.py），并在下方统一注册。
"""

from fastapi import APIRouter

from app.api.v1 import (
    analyses,
    concepts,
    documents,
    experiments,
    presentations,
    projects,
    quizzes,
)

api_router = APIRouter()

api_router.include_router(projects.router, prefix="/projects", tags=["项目管理"])
api_router.include_router(documents.documents_router)
api_router.include_router(documents.project_documents_router)
api_router.include_router(concepts.router)
api_router.include_router(analyses.router)
api_router.include_router(experiments.documents_experiments_router)
api_router.include_router(experiments.router)
api_router.include_router(quizzes.router)
api_router.include_router(presentations.router)
