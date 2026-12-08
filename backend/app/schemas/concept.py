"""知识概念的 Pydantic 请求/响应模型。"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ConceptRead(BaseModel):
    """概念响应（含原文依据与来源标记）。"""

    id: int
    project_id: int
    name: str
    definition: str | None = None
    concept_type: str
    source_quote: str
    page_num: int
    source_section_id: int | None = None
    source_section_title: str | None = None
    source_type: str = "ai"
    updated_at: datetime | None = None
    updated_by: str | None = None


class ConceptCreate(BaseModel):
    """手动新增概念。"""

    name: str = Field(..., min_length=1, max_length=200)
    definition: str | None = Field(default=None, max_length=2000)
    concept_type: str = Field(default="concept", max_length=20)
    source_quote: str = Field(default="", max_length=2000)
    page_num: int = Field(default=1, ge=1)
    source_section_id: int | None = None


class ConceptUpdate(BaseModel):
    """手动修订概念（仅更新传入字段，来源自动标记 manual）。"""

    name: str | None = Field(default=None, min_length=1, max_length=200)
    definition: str | None = Field(default=None, max_length=2000)
    concept_type: str | None = Field(default=None, max_length=20)
    source_quote: str | None = Field(default=None, max_length=2000)
    page_num: int | None = Field(default=None, ge=1)
    source_section_id: int | None = None


class RelationCreate(BaseModel):
    """手动新增概念关系。"""

    source_concept_id: int = Field(..., gt=0)
    target_concept_id: int = Field(..., gt=0)
    relation_type: str = Field(default="related", max_length=20)


class RelationUpdate(BaseModel):
    """修改关系类型。"""

    relation_type: str = Field(..., min_length=1, max_length=20)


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
