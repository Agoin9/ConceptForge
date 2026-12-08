"""UES（Universal Experiment Specification）通用实验描述规范 —— Pydantic 校验器。

UES 是 ConceptForge 的核心标准，用于完整描述一个交互式实验：
- 5 种实验类型：算法模型 / 数学模拟 / 数据分析 / 流程机制 / 实验方案
- 12 个必需字段：metadata、objective、evidence、inputs、parameters、
  computation、state、visualization、interactions、outputs、assumptions、tests
- 强制溯源：evidence 至少 1 条原文引用（内容 + 页码）

JSON Schema 由本模型生成（scripts/generate_ues_schema.py → backend/ues.schema.json），
保证 Schema 与校验器永远一致。
"""

from enum import Enum
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator

UES_VERSION = "1.0"


class ExperimentType(str, Enum):
    """实验类型。"""

    ALGORITHM_MODEL = "algorithm_model"  # 算法模型
    MATH_SIMULATION = "math_simulation"  # 数学模拟
    DATA_ANALYSIS = "data_analysis"  # 数据分析
    PROCESS_MECHANISM = "process_mechanism"  # 流程机制
    EXPERIMENT_PLAN = "experiment_plan"  # 实验方案


class DataType(str, Enum):
    """数据值类型。"""

    SCALAR = "scalar"
    VECTOR = "vector"
    MATRIX = "matrix"
    DATASET = "dataset"
    TEXT = "text"
    OTHER = "other"


class ParamType(str, Enum):
    """参数类型。"""

    FLOAT = "float"
    INT = "int"
    BOOL = "bool"
    STRING = "string"
    ENUM = "enum"


class ChartType(str, Enum):
    """可视化图表类型。"""

    LINE = "line"
    SCATTER = "scatter"
    BAR = "bar"
    SURFACE = "surface"
    HEATMAP = "heatmap"
    CONTOUR = "contour"
    TABLE = "table"
    GRAPH = "graph"
    CUSTOM = "custom"


class InteractionType(str, Enum):
    """交互方式。"""

    SLIDER = "slider"  # 滑块
    STEPPER = "stepper"  # 单步
    TOGGLE = "toggle"  # 开关
    DRAG = "drag"  # 拖拽
    SELECT = "select"  # 下拉选择
    BUTTON = "button"  # 按钮


class PaperRef(BaseModel):
    """来源论文引用。"""

    title: str = Field(..., min_length=1, max_length=500, description="论文标题")
    authors: list[str] = Field(default_factory=list, description="作者列表")
    venue: str | None = Field(default=None, max_length=200, description="发表刊物 / 会议")
    year: int | None = Field(default=None, ge=1000, le=2100, description="发表年份")
    document_id: int | None = Field(default=None, gt=0, description="平台内文档 ID（可选）")
    note: str | None = Field(default=None, max_length=500, description="补充说明")


class Metadata(BaseModel):
    """实验元信息：名称、领域、来源论文。"""

    name: str = Field(..., min_length=1, max_length=200, description="实验名称")
    domain: str = Field(..., min_length=1, max_length=200, description="所属领域")
    description: str = Field(..., min_length=1, max_length=2000, description="实验简介")
    tags: list[str] = Field(default_factory=list, description="标签")
    source_papers: list[PaperRef] = Field(default_factory=list, description="来源论文")


class Objective(BaseModel):
    """实验目标。"""

    statement: str = Field(..., min_length=1, max_length=2000, description="目标描述")
    hypotheses: list[str] = Field(default_factory=list, description="待验证假设")
    success_criteria: list[str] = Field(default_factory=list, description="成功判定标准")


class Evidence(BaseModel):
    """原文依据：所有实验设定必须可溯源到原文。"""

    quote: str = Field(..., min_length=1, max_length=5000, description="原文引用内容")
    page_num: int = Field(..., ge=1, description="页码")
    source: str | None = Field(default=None, max_length=500, description="出处（如章节标题）")
    note: str | None = Field(default=None, max_length=500, description="说明")


class InputSpec(BaseModel):
    """输入数据定义。"""

    name: str = Field(..., min_length=1, max_length=100, description="输入名称（变量名）")
    data_type: DataType = Field(..., description="数据类型")
    shape: list[int] | None = Field(default=None, description="数据形状（vector/matrix/dataset）")
    default: Any | None = Field(default=None, description="默认值")
    source: str | None = Field(default=None, max_length=500, description="数据来源说明")
    description: str | None = Field(default=None, max_length=1000, description="说明")


class ParameterSpec(BaseModel):
    """参数定义：名称、类型、默认值、范围、说明。"""

    name: str = Field(..., min_length=1, max_length=100, description="参数名")
    param_type: ParamType = Field(..., description="参数类型")
    default: Any = Field(..., description="默认值")
    min: float | None = Field(default=None, description="最小值")
    max: float | None = Field(default=None, description="最大值")
    step: float | None = Field(default=None, gt=0, description="步长（滑块/步进器）")
    options: list[str] | None = Field(default=None, description="可选值（param_type=enum 时必填）")
    unit: str | None = Field(default=None, max_length=50, description="单位")
    description: str | None = Field(default=None, max_length=1000, description="说明")

    @model_validator(mode="after")
    def _check(self) -> "ParameterSpec":
        if self.param_type == ParamType.ENUM and not self.options:
            raise ValueError("param_type 为 enum 时必须提供 options")
        if self.min is not None and self.max is not None and self.min > self.max:
            raise ValueError("min 不能大于 max")
        return self


class ComputationStep(BaseModel):
    """计算步骤：输入、输出、计算逻辑。"""

    id: str = Field(..., min_length=1, max_length=100, description="步骤 ID（文档内唯一）")
    name: str = Field(..., min_length=1, max_length=200, description="步骤名称")
    inputs: list[str] = Field(
        default_factory=list, description="输入变量（引用参数/输入/状态/前序步骤输出）"
    )
    outputs: list[str] = Field(default_factory=list, description="输出变量")
    logic: str = Field(
        ...,
        min_length=1,
        max_length=5000,
        description=(
            "计算逻辑：受限 Python 语法（沙箱执行）。支持：算术（幂用 **）、比较、布尔、"
            "赋值、if/elif/else、while/for（有步数上限）；可用函数：abs/min/max/round/pow/"
            "sqrt/exp/log/log10/sin/cos/tan/floor/ceil/len/range/sum/mean/linspace/append/"
            "random/uniform 与常量 pi/e；禁止属性访问、import、try/def/lambda、文件与网络。"
            "迭代约定：state 放 iteration=0、converged=False；每轮顺序执行全部步骤；"
            "converged=True 表示收敛；参数 max_iterations 控制最大轮数"
        ),
    )
    description: str | None = Field(default=None, max_length=1000, description="说明")


class StateVar(BaseModel):
    """实验状态变量。"""

    name: str = Field(..., min_length=1, max_length=100, description="状态变量名")
    initial_value: Any = Field(..., description="初始值")
    description: str | None = Field(default=None, max_length=1000, description="说明")


class VisualizationSpec(BaseModel):
    """可视化组件配置：图表类型、数据绑定。"""

    id: str = Field(..., min_length=1, max_length=100, description="组件 ID（文档内唯一）")
    chart_type: ChartType = Field(..., description="图表类型")
    title: str | None = Field(default=None, max_length=200, description="图表标题")
    bindings: dict[str, str] = Field(
        default_factory=dict, description="数据绑定（角色 → 变量名），如 {'x': 'epoch', 'y': 'loss'}"
    )
    options: dict[str, Any] = Field(default_factory=dict, description="图表附加配置")


class InteractionSpec(BaseModel):
    """交互方式：滑块、单步、拖拽等。"""

    id: str = Field(..., min_length=1, max_length=100, description="交互 ID（文档内唯一）")
    target: str = Field(..., min_length=1, max_length=100, description="绑定的参数/状态/输入变量名")
    interaction_type: InteractionType = Field(..., description="交互方式")
    min: float | None = Field(default=None, description="取值范围下限（slider/drag）")
    max: float | None = Field(default=None, description="取值范围上限（slider/drag）")
    step: float | None = Field(default=None, gt=0, description="步长（slider/stepper）")
    options: list[str] | None = Field(default=None, description="可选项（select）")
    label: str | None = Field(default=None, max_length=200, description="界面标签")
    description: str | None = Field(default=None, max_length=1000, description="说明")

    @model_validator(mode="after")
    def _check(self) -> "InteractionSpec":
        if self.interaction_type == InteractionType.SELECT and not self.options:
            raise ValueError("interaction_type 为 select 时必须提供 options")
        if self.min is not None and self.max is not None and self.min > self.max:
            raise ValueError("min 不能大于 max")
        return self


class OutputSpec(BaseModel):
    """输出结果定义。"""

    name: str = Field(..., min_length=1, max_length=100, description="输出名（变量名）")
    data_type: DataType = Field(..., description="数据类型")
    format: str | None = Field(default=None, max_length=50, description="输出形式（value/chart/text/table/file）")
    description: str | None = Field(default=None, max_length=1000, description="说明")


class AssumptionSpec(BaseModel):
    """简化假设说明。

    source_type 三态区分实验条件的来源：
    - paper：论文原文信息（有原文依据支撑）
    - ai：AI 推断（AI 补全的实验条件，默认值，兼容旧数据）
    - human：人为补充（用户手动添加的条件）
    """

    statement: str = Field(..., min_length=1, max_length=2000, description="假设内容")
    impact: str | None = Field(default=None, max_length=2000, description="假设对结论的影响")
    source_type: str = Field(
        default="ai", pattern="^(paper|ai|human)$", description="来源：paper 论文原文 / ai AI推断 / human 人为补充"
    )


class TestCase(BaseModel):
    """验证用例。"""

    id: str = Field(..., min_length=1, max_length=100, description="用例 ID（文档内唯一）")
    name: str = Field(..., min_length=1, max_length=200, description="用例名称")
    parameters: dict[str, Any] = Field(default_factory=dict, description="参数设置（参数名 → 值）")
    expected: dict[str, Any] = Field(default_factory=dict, description="期望结果（输出名 → 期望值）")
    description: str | None = Field(default=None, max_length=1000, description="说明")


class UESDocument(BaseModel):
    """UES 文档：一份完整的交互式实验描述。

    12 个必需字段全部必填（列表可以为空），多余字段一律拒绝（extra=forbid）。
    """

    model_config = ConfigDict(extra="forbid")

    version: str = Field(default=UES_VERSION, description="UES 规范版本")
    type: ExperimentType = Field(
        ..., description="实验类型（algorithm_model/math_simulation/data_analysis/process_mechanism/experiment_plan）"
    )
    metadata: Metadata = Field(..., description="实验元信息（名称、领域、来源论文）")
    objective: Objective = Field(..., description="实验目标")
    evidence: list[Evidence] = Field(..., min_length=1, description="原文引用列表（内容 + 页码）")
    inputs: list[InputSpec] = Field(..., description="输入数据定义")
    parameters: list[ParameterSpec] = Field(..., description="参数定义（名称、类型、默认值、范围、说明）")
    computation: list[ComputationStep] = Field(..., description="计算步骤列表（输入、输出、计算逻辑）")
    state: list[StateVar] = Field(..., description="实验状态变量")
    visualization: list[VisualizationSpec] = Field(..., description="可视化组件配置（图表类型、数据绑定）")
    interactions: list[InteractionSpec] = Field(..., description="交互方式（滑块、单步、拖拽等）")
    outputs: list[OutputSpec] = Field(..., description="输出结果定义")
    assumptions: list[AssumptionSpec] = Field(..., description="简化假设说明")
    tests: list[TestCase] = Field(..., description="验证用例")

    @model_validator(mode="after")
    def _check_document(self) -> "UESDocument":
        # 各分节 ID 唯一
        for section_name, items in (
            ("computation", self.computation),
            ("visualization", self.visualization),
            ("interactions", self.interactions),
            ("tests", self.tests),
        ):
            seen: set[str] = set()
            for item in items:
                if item.id in seen:
                    raise ValueError(f"{section_name} 中存在重复 ID：{item.id}")
                seen.add(item.id)

        # 交互目标必须引用已定义的参数 / 状态 / 输入
        known_names = (
            {p.name for p in self.parameters}
            | {s.name for s in self.state}
            | {i.name for i in self.inputs}
        )
        for interaction in self.interactions:
            if interaction.target not in known_names:
                raise ValueError(
                    f"interaction '{interaction.id}' 的 target '{interaction.target}'"
                    " 未在 parameters/state/inputs 中定义"
                )

        # 可视化数据绑定必须引用「参数/输入/状态/计算步骤输出」中真实存在的变量，
        # 否则图表永远拿不到数据（AI 生成时常见的变量漂移问题）
        bindable_names = known_names | {
            output
            for step in self.computation
            for output in step.outputs
        }
        for viz in self.visualization:
            for role, var in viz.bindings.items():
                if var not in bindable_names:
                    raise ValueError(
                        f"visualization '{viz.id}' 的绑定 {role}->'{var}'"
                        " 未在 parameters/inputs/state/computation outputs 中定义"
                    )
        return self


def validate_ues(data: dict[str, Any]) -> UESDocument:
    """校验 UES 数据，返回解析后的文档；不合法时抛出 pydantic.ValidationError。"""
    return UESDocument.model_validate(data)
