"""API v1 路由汇总。

各业务模块的路由文件建议放在本目录下（如 papers.py、experiments.py），
并在下方统一注册：

    from app.api.v1 import papers
    api_router.include_router(papers.router, prefix="/papers", tags=["papers"])
"""

from fastapi import APIRouter

api_router = APIRouter()
