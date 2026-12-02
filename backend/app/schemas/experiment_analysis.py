"""实验可行性分析报告的 Pydantic 模型。"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.ues import ExperimentType


class AnalysisEvidence(BaseModel):
    """报告中的原文证据（逐字溯源）。"""

    quote: str = Field(..., min_length=1, max_length=2000, description="原文逐字引用")
    page_num: int = Field(..., ge=1, description="页码")
    source: str | None = Field(default=None, max_length=500, description="出处（章节标题）")


class ExperimentAnalysisReport(BaseModel):
    """实验类型识别与可生成性分析报告。"""

    summary: str = Field(..., min_length=1, max_length=2000, description="总体结论")
    experiment_type: ExperimentType = Field(..., description="识别出的实验类型（UES 五选一）")
    feasibility_score: int = Field(..., ge=0, le=100, description="可行性评分 0-100")
    has_clear_method: bool = Field(..., description="是否有明确方法")
    has_manipulable_variables: bool = Field(..., description="是否有可操作变量")
    has_computable_formulas: bool = Field(..., description="是否有可计算公式")
    requires_external_dataset: bool = Field(..., description="是否需要外部数据集")
    dataset_description: str | None = Field(default=None, max_length=1000, description="所需数据集说明")
    missing_parameters: list[str] = Field(default_factory=list, description="缺失的关键参数")
    core_formulas: list[str] = Field(default_factory=list, description="论文中的可计算公式")
    manipulable_variables: list[str] = Field(default_factory=list, description="可操作的变量")
    simplified: bool = Field(default=False, description="是否建议生成简化原理实验（需标注）")
    simplification_note: str | None = Field(default=None, max_length=2000, description="简化标注说明")
    suggested_title: str | None = Field(default=None, max_length=200, description="建议的实验标题")
    suggested_summary: str | None = Field(default=None, max_length=2000, description="建议实验概述")
    questions_for_user: list[str] = Field(default_factory=list, description="需要用户补充的信息")
    evidence: list[AnalysisEvidence] = Field(..., min_length=1, description="支撑结论的原文证据")


class ExperimentAnalysisRead(BaseModel):
    """分析任务响应（含报告）。"""

    id: int
    document_id: int
    status: str
    method: str
    report: ExperimentAnalysisReport | None = None
    error_message: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
