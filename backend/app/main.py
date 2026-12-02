"""FastAPI 应用入口：生命周期、CORS、路由挂载与系统接口。"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.config.settings import settings
from app.models.database import create_db_and_tables


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """应用生命周期：启动时初始化数据库表。"""
    create_db_and_tables()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="0.1.0",
    description="ConceptForge 智能学术论文交互式实验生成平台 API",
    lifespan=lifespan,
)

# 开发环境跨域配置（前端经 Vite 代理访问时同样兼容）
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/", tags=["system"], summary="服务信息")
def read_root() -> dict[str, str]:
    return {
        "name": settings.APP_NAME,
        "version": app.version,
        "docs": "/docs",
    }


@app.get("/health", tags=["system"], summary="健康检查")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
