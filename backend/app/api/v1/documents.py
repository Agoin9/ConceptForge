"""论文文档接口：上传、状态查询、章节列表。"""

from pathlib import Path
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.models.database import get_db
from app.models.document import Document
from app.models.project import Project
from app.schemas.document import DocumentRead, DocumentSectionRead
from app.schemas.response import ApiResponse, success
from app.services.document import (
    get_document_or_404,
    list_document_sections,
    list_project_documents,
    parse_document_in_background,
)

documents_router = APIRouter(prefix="/documents", tags=["文档管理"])
project_documents_router = APIRouter(prefix="/projects/{project_id}/documents", tags=["文档管理"])

CHUNK_SIZE = 1024 * 1024  # 分块写盘，1MB/块


@project_documents_router.post(
    "",
    response_model=ApiResponse[DocumentRead],
    summary="上传 PDF 论文（后台自动解析章节）",
)
def upload_document(
    project_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    file: UploadFile = File(..., description="PDF 文件（仅支持文本版）"),
) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")

    filename = file.filename or ""
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="仅支持 PDF 文件")

    # 以随机文件名落盘，避免路径冲突；原始文件名存数据库
    stored_name = f"{uuid4().hex}.pdf"
    dest = Path(settings.UPLOAD_DIR) / stored_name
    dest.parent.mkdir(parents=True, exist_ok=True)

    size = 0
    try:
        with dest.open("wb") as buffer:
            while chunk := file.file.read(CHUNK_SIZE):
                size += len(chunk)
                if size > settings.MAX_UPLOAD_SIZE:
                    raise HTTPException(
                        status_code=413,
                        detail=f"文件过大，上限 {settings.MAX_UPLOAD_SIZE // (1024 * 1024)}MB",
                    )
                buffer.write(chunk)
    except HTTPException:
        dest.unlink(missing_ok=True)
        raise
    except Exception as exc:  # noqa: BLE001
        dest.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=f"文件保存失败：{exc}") from exc

    if size == 0:
        dest.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="上传的文件为空")

    document = Document(
        project_id=project_id,
        filename=filename,
        file_path=str(dest),
        status="pending",
    )
    db.add(document)
    db.commit()
    db.refresh(document)

    # 响应返回后由后台任务执行解析，前端通过状态轮询获取结果
    background_tasks.add_task(parse_document_in_background, document.id)
    return success(document)


@project_documents_router.get(
    "",
    response_model=ApiResponse[list[DocumentRead]],
    summary="项目文档列表（含解析状态）",
)
def list_documents(project_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return success(list_project_documents(db, project_id))


@documents_router.get(
    "/{document_id}",
    response_model=ApiResponse[DocumentRead],
    summary="文档详情（状态轮询）",
)
def get_document(document_id: int, db: Session = Depends(get_db)) -> Any:
    return success(get_document_or_404(db, document_id))


@documents_router.get(
    "/{document_id}/sections",
    response_model=ApiResponse[list[DocumentSectionRead]],
    summary="章节列表（按标题层级拆分的结果）",
)
def list_sections(document_id: int, db: Session = Depends(get_db)) -> Any:
    get_document_or_404(db, document_id)
    return success(list_document_sections(db, document_id))
