"""学习评测中心 Pydantic 模型。"""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class QuizRead(BaseModel):
    """测验响应。"""

    id: int
    project_id: int
    title: str
    status: str
    method: str
    error_message: str | None = None
    question_count: int = 0
    created_at: datetime


class QuestionRead(BaseModel):
    """题目响应（含标准答案——平台为自测学习场景）。"""

    id: int
    quiz_id: int
    concept_id: int | None = None
    concept_name: str | None = None
    experiment_id: int | None = None
    content: str
    question_type: str
    options: list[str] | None = None
    answer: str
    explanation: str | None = None
    source_quote: str | None = None
    page_num: int | None = None


class QuizDetail(QuizRead):
    """测验详情（含题目）。"""

    questions: list[QuestionRead] = Field(default_factory=list)


class QuizSubmitRequest(BaseModel):
    """答题提交：题目 ID → 用户答案（多选为数组）。"""

    answers: dict[str, Any] = Field(default_factory=dict)


class WrongDiagnosis(BaseModel):
    """错因诊断。"""

    question_id: int
    error_type: str  # concept / param / formula / step / result_judgment
    error_type_label: str
    concept_name: str | None = None
    recommended_experiment_id: int | None = None
    recommendation: str | None = None


class QuestionResult(BaseModel):
    """单题结果。"""

    question_id: int
    correct: bool
    user_answer: Any = None
    standard_answer: str
    explanation: str | None = None
    diagnosis: WrongDiagnosis | None = None


class QuizSubmitResult(BaseModel):
    """提交结果：得分与逐题解析。"""

    submission_id: int
    quiz_id: int
    score: int  # 0-100
    correct_count: int
    total: int
    questions: list[QuestionResult] = Field(default_factory=list)
    diagnoses: list[WrongDiagnosis] = Field(default_factory=list)


class KnowledgePointStat(BaseModel):
    """知识点掌握情况。"""

    concept_name: str
    concept_type: str | None = None
    attempts: int
    correct: int
    mastery: float  # 0-1，无数据为 0


class ErrorTypeStat(BaseModel):
    """错因类型统计。"""

    error_type: str
    label: str
    count: int


class QuizProgress(BaseModel):
    """学习进度统计。"""

    points: list[KnowledgePointStat] = Field(default_factory=list)
    error_types: list[ErrorTypeStat] = Field(default_factory=list)
    weak_points: list[KnowledgePointStat] = Field(default_factory=list)  # mastery < 0.6 且尝试过
    to_review: list[KnowledgePointStat] = Field(default_factory=list)  # 最近一次提交出错的点
    total_attempts: int = 0
    average_score: float = 0.0


class QuestionCreate(BaseModel):
    """手动新增题目（支持全部题型）。"""

    question_type: str = Field(..., pattern="^(single_choice|multiple_choice|true_false|fill_blank|param_prediction)$")
    content: str = Field(..., min_length=1, max_length=2000)
    options: list[str] | None = None
    answer: str = Field(..., min_length=1, max_length=1000)
    explanation: str | None = Field(default=None, max_length=2000)
    concept_id: int | None = None
    experiment_id: int | None = None
    source_quote: str | None = Field(default=None, max_length=1000)
    page_num: int | None = Field(default=None, ge=1)


class QuestionUpdate(BaseModel):
    """手动修订题目（仅更新传入字段）。"""

    question_type: str | None = Field(default=None, pattern="^(single_choice|multiple_choice|true_false|fill_blank|param_prediction)$")
    content: str | None = Field(default=None, min_length=1, max_length=2000)
    options: list[str] | None = None
    answer: str | None = Field(default=None, min_length=1, max_length=1000)
    explanation: str | None = Field(default=None, max_length=2000)
    concept_id: int | None = None
    experiment_id: int | None = None
    source_quote: str | None = Field(default=None, max_length=1000)
    page_num: int | None = Field(default=None, ge=1)


class QuestionReorder(BaseModel):
    """题目排序：按给定顺序设置 sort_order。"""

    question_ids: list[int] = Field(..., min_length=1)
