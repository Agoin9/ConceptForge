"""文档与章节的 Pydantic 请求/响应模型。"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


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
    updated_at: datetime | None = None
    updated_by: str | None = None

    model_config = ConfigDict(from_attributes=True)


class SectionUpdate(BaseModel):
    """手动修订章节（标题/正文，修订记录自动写入）。"""

    title: str | None = Field(default=None, min_length=1, max_length=255)
    content: str | None = Field(default=None, max_length=100000)


class SectionSplit(BaseModel):
    """拆分章节：在 position 字符处拆为两节。"""

    position: int = Field(..., ge=1)


class SectionMerge(BaseModel):
    """合并相邻章节：a 在前，b 在后。"""

    section_a_id: int = Field(..., gt=0)
    section_b_id: int = Field(..., gt=0)
