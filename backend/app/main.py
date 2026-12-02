"""FastAPI 应用入口：生命周期、CORS、统一响应、路由挂载与系统接口。"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_router
from app.config.settings import settings
from app.models.database import create_db_and_tables
from app.services.document import recover_interrupted_documents
from app.services.user import ensure_demo_user


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """应用生命周期：准备上传目录、建表、恢复中断任务并播种开发数据。

    注意顺序：必须先建表，再执行依赖表结构的恢复任务（全新数据库首次启动
    时表尚不存在，先恢复会导致 no such table 崩溃）。
    """
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    create_db_and_tables()
    recover_interrupted_documents()
    ensure_demo_user()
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


@app.exception_handler(HTTPException)
async def http_exception_handler(_: Request, exc: HTTPException) -> JSONResponse:
    """业务异常 → 统一响应格式。"""
    message = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={"code": exc.status_code, "message": message, "data": None},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _: Request, exc: RequestValidationError
) -> JSONResponse:
    """请求参数校验失败（Pydantic）→ 统一响应格式。"""
    errors = exc.errors()
    if errors:
        first = errors[0]
        location = ".".join(str(item) for item in first.get("loc", ()))
        message = (
            f"{location}: {first.get('msg', '参数校验失败')}"
            if location
            else first.get("msg", "参数校验失败")
        )
    else:
        message = "参数校验失败"
    return JSONResponse(
        status_code=422,
        content={"code": 422, "message": message, "data": None},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_: Request, _exc: Exception) -> JSONResponse:
    """未捕获异常 → 统一响应格式（HTTP 500）。"""
    return JSONResponse(
        status_code=500,
        content={"code": 500, "message": "服务器内部错误", "data": None},
    )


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
