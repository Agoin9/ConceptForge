"""文档与章节的 Pydantic 请求/响应模型。"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict


class DocumentRead(BaseModel):
    """文档响应（含解析状态）。"""

    id: int
    project_id: int
    filename: str
    file_path: str
    status: str
    error_message: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DocumentSectionRead(BaseModel):
    """章节响应。"""

    id: int
    document_id: int
    title: str
    content: str
    page_num: int
    section_type: str

    model_config = ConfigDict(from_attributes=True)
