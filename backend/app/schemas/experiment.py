"""实验相关的 Pydantic 请求/响应模型。"""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class ExperimentRead(BaseModel):
    """实验摘要（列表）。"""

    id: int
    project_id: int
    name: str
    type: str
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ExperimentDetail(ExperimentRead):
    """实验详情（含当前 UES 配置与最新验证等级）。"""

    spec: dict[str, Any] | None = None
    spec_version: int | None = None
    verification_level: str | None = None
    verification_status: str | None = None


class ExperimentGenerationRead(BaseModel):
    """实验生成任务响应。"""

    id: int
    document_id: int
    status: str
    method: str
    design: dict[str, Any] | None = None
    ues: dict[str, Any] | None = None
    error_message: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ExperimentConfirmRequest(BaseModel):
    """确认创建实验请求：用户可修改参数范围后的完整 UES 文档。"""

    ues: dict[str, Any] = Field(..., description="完整 UES 文档（须通过 Schema 校验）")


class ExperimentUpdate(BaseModel):
    """实验基础信息修订。"""

    name: str | None = Field(default=None, min_length=1, max_length=200)


class SpecSaveRequest(BaseModel):
    """保存手动修改后的实验配置（新版本，Schema 校验）。"""

    name: str | None = Field(default=None, min_length=1, max_length=200)
    ues: dict[str, Any] = Field(..., description="完整 UES 文档（须通过 Schema 校验）")
    note: str = Field(default="", max_length=500)


class SpecRollbackRequest(BaseModel):
    """回退到历史版本。"""

    version: int = Field(..., ge=1)


class SpecVersionRead(BaseModel):
    """配置版本记录（标注 AI 生成 / 人工修改）。"""

    version: int
    source: str
    note: str | None = None
    created_at: datetime | None = None


class ExperimentVerificationRead(BaseModel):
    """验证任务响应（含报告）。"""

    id: int
    experiment_id: int
    status: str
    report: dict[str, Any] | None = None
    error_message: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RunCommand(BaseModel):
    """执行引擎指令。"""

    command: str = Field(..., description="step / run / pause / reset / update_params")
    values: dict[str, Any] = Field(
        default_factory=dict, description="update_params 时的变量新值"
    )


class RunResult(BaseModel):
    """执行结果：状态、中间结果、图表数据（vars/state）、日志。

    统一错误结构（所有实验一致）：
    error 为友好中文提示；error_type 供前端分类展示
    （param_error 参数非法 / index_error 下标越界 / compute_error 计算错误 /
      sandbox_error 沙箱语法 / timeout_error 超时 / engine_error 引擎异常）；
    error_step 定位出错的计算步骤。
    """

    status: str
    iteration: int
    converged: bool
    params: dict[str, Any] = Field(default_factory=dict)
    state: dict[str, Any] = Field(default_factory=dict)
    vars: dict[str, Any] = Field(default_factory=dict)
    log: list[str] = Field(default_factory=list)
    loss_exploded: bool = False
    error: str | None = None
    error_type: str | None = None
    error_step: str | None = None


class ExperimentRunCreate(BaseModel):
    """保存运行记录请求。"""

    note: str = Field(default="", max_length=500, description="备注")


class ExperimentRunRead(BaseModel):
    """运行记录响应。"""

    id: int
    experiment_id: int
    note: str
    params: dict[str, Any] = Field(default_factory=dict)
    result: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ExperimentCompareRequest(BaseModel):
    """实验对比请求：两个运行记录 ID。"""

    run_id_a: int = Field(..., gt=0)
    run_id_b: int = Field(..., gt=0)


class DiffItem(BaseModel):
    """单个字段差异。"""

    key: str
    value_a: Any = None
    value_b: Any = None


class ExperimentCompareResult(BaseModel):
    """对比结果：参数差异 + 结果差异（仅含不同的字段）。"""

    run_a: ExperimentRunRead
    run_b: ExperimentRunRead
    params_diff: list[DiffItem] = Field(default_factory=list)
    result_diff: list[DiffItem] = Field(default_factory=list)
    metrics_diff: list[DiffItem] = Field(default_factory=list)
