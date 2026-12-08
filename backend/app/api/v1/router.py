"""API v1 路由汇总。

各业务模块的路由文件放在本目录下（如 projects.py、documents.py、
concepts.py、analyses.py），并在下方统一注册。
"""

from fastapi import APIRouter

from app.api.v1 import (
    analyses,
    comparisons,
    concepts,
    documents,
    experiments,
    insights,
    platform,
    presentations,
    projects,
    quizzes,
    reports,
)

api_router = APIRouter()

api_router.include_router(projects.router, prefix="/projects", tags=["项目管理"])
api_router.include_router(documents.documents_router)
api_router.include_router(documents.project_documents_router)
api_router.include_router(concepts.router)
api_router.include_router(concepts.concepts_global_router)
api_router.include_router(analyses.router)
api_router.include_router(experiments.documents_experiments_router)
api_router.include_router(experiments.router)
api_router.include_router(quizzes.router)
api_router.include_router(quizzes.questions_global_router)
api_router.include_router(presentations.router)
api_router.include_router(reports.router)
api_router.include_router(insights.router)
api_router.include_router(platform.library_router)
api_router.include_router(platform.records_router)
api_router.include_router(platform.recommend_router)
api_router.include_router(platform.graph_router)
api_router.include_router(platform.system_router)
api_router.include_router(comparisons.router)
