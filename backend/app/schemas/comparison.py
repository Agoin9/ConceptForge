"""跨论文对比实验 Pydantic 模型。"""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class ComparisonGenerateRequest(BaseModel):
    """发起对比实验生成请求。"""

    document_ids: list[int] = Field(..., min_length=2, max_length=3)


class ComparisonRead(BaseModel):
    """对比实验任务响应。"""

    id: int
    project_id: int
    status: str
    method: str
    document_ids: list[int] = Field(default_factory=list)
    experiment_id: int | None = None
    alignment: dict[str, Any] | None = None
    ues: dict[str, Any] | None = None
    error_message: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
