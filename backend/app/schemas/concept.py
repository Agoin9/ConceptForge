"""知识概念的 Pydantic 请求/响应模型。"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ConceptRead(BaseModel):
    """概念响应（含原文依据）。"""

    id: int
    project_id: int
    name: str
    definition: str | None = None
    concept_type: str
    source_quote: str
    page_num: int
    source_section_id: int | None = None
    source_section_title: str | None = None


class ConceptRelationRead(BaseModel):
    """概念关系响应（含两端概念名称）。"""

    id: int
    source_concept_id: int
    target_concept_id: int
    relation_type: str
    source_name: str
    target_name: str


class ConceptExtractionRead(BaseModel):
    """概念提取任务响应。"""

    id: int
    project_id: int
    status: str
    method: str
    error_message: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
