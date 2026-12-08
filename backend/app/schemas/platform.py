"""平台级功能（知识库/记录/对比/报告/创新点/推荐/图谱）Pydantic 模型。"""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class LibraryDocument(BaseModel):
    """论文知识库条目（跨项目聚合）。"""

    id: int
    filename: str
    status: str
    created_at: datetime
    project_id: int
    project_name: str
    section_count: int = 0
    concept_count: int = 0


class LibraryConceptHit(BaseModel):
    """知识库概念搜索结果。"""

    id: int
    name: str
    concept_type: str
    definition: str | None = None
    page_num: int
    project_id: int
    project_name: str


class LibrarySearchResult(BaseModel):
    """知识库搜索结果。"""

    query: str
    documents: list[LibraryDocument] = Field(default_factory=list)
    concepts: list[LibraryConceptHit] = Field(default_factory=list)


class RecordRead(BaseModel):
    """全局实验记录条目。"""

    id: int
    experiment_id: int
    experiment_name: str
    experiment_type: str
    project_id: int
    project_name: str
    note: str
    params: dict[str, Any] = Field(default_factory=dict)
    result: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class CompareMultiRequest(BaseModel):
    """多组记录对比请求（2-4 条）。"""

    run_ids: list[int] = Field(..., min_length=2, max_length=4)


class DiffColumn(BaseModel):
    """多组对比中的一列差异。"""

    key: str
    values: dict[str, Any] = Field(default_factory=dict)  # run_id(str) -> value


class SeriesItem(BaseModel):
    """曲线叠加序列。"""

    run_id: int
    note: str
    name: str  # 状态变量名（如 loss_history）
    data: list[float] = Field(default_factory=list)


class CompareMultiResult(BaseModel):
    """多组对比结果。"""

    runs: list[RecordRead] = Field(default_factory=list)
    params_diff: list[DiffColumn] = Field(default_factory=list)
    metrics: list[DiffColumn] = Field(default_factory=list)
    series: list[SeriesItem] = Field(default_factory=list)


class ReportRead(BaseModel):
    """科研报告任务响应。"""

    id: int
    project_id: int
    status: str
    method: str
    report: dict[str, Any] | None = None
    error_message: str | None = None
    created_at: datetime


class InsightRead(BaseModel):
    """创新点探索任务响应。"""

    id: int
    project_id: int
    status: str
    method: str
    result: dict[str, Any] | None = None
    error_message: str | None = None
    created_at: datetime


class RecommendPair(BaseModel):
    """文献关联推荐：一对文档及其共享概念。"""

    doc_a_id: int
    doc_a_name: str
    doc_a_project: str
    doc_b_id: int
    doc_b_name: str
    doc_b_project: str
    shared_concepts: list[str] = Field(default_factory=list)
    overlap_score: float = 0.0


class GraphNode(BaseModel):
    """全局知识图谱节点。"""

    id: int
    name: str
    concept_type: str
    project_id: int
    project_name: str


class GraphEdge(BaseModel):
    """全局知识图谱边。"""

    source: int
    target: int
    relation_type: str


class GraphOverview(BaseModel):
    """全局知识图谱概览。"""

    nodes: list[GraphNode] = Field(default_factory=list)
    edges: list[GraphEdge] = Field(default_factory=list)


class DeepSeekStatus(BaseModel):
    """DeepSeek 配置状态（Key 脱敏）。"""

    configured: bool
    key_hint: str | None = None  # 如 sk-abc***xyz
    base_url: str
    model: str
