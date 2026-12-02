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
    """执行结果：状态、中间结果、图表数据（vars/state）、日志。"""

    status: str
    iteration: int
    converged: bool
    params: dict[str, Any] = Field(default_factory=dict)
    state: dict[str, Any] = Field(default_factory=dict)
    vars: dict[str, Any] = Field(default_factory=dict)
    log: list[str] = Field(default_factory=list)
    loss_exploded: bool = False
    error: str | None = None
