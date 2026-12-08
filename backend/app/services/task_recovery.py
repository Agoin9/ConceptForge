"""中断任务恢复：启动时把所有 processing 状态的后台任务标记为失败。

背景任务运行在进程内，服务重启（或进程被杀）会留下永远卡在
processing 的僵尸任务，导致前端无限轮询、新任务被 409 拦截。
"""

from sqlalchemy import update

from app.models.concept_extraction import ConceptExtraction
from app.models.database import SessionLocal
from app.models.document import Document
from app.models.experiment_analysis import ExperimentAnalysis
from app.models.experiment_generation import ExperimentGeneration
from app.models.experiment_verification import ExperimentVerification
from app.models.insight import Insight
from app.models.presentation import Presentation
from app.models.quiz import Quiz
from app.models.research_report import ResearchReport

_MESSAGE = "服务重启导致任务中断，请重新触发"

_TASKS = [
    (Document, "文档解析"),
    (ConceptExtraction, "概念提取"),
    (ExperimentAnalysis, "可行性分析"),
    (ExperimentGeneration, "实验生成"),
    (ExperimentVerification, "实验验证"),
    (Quiz, "测验生成"),
    (Presentation, "讲解脚本生成"),
    (ResearchReport, "科研报告生成"),
    (Insight, "创新点探索"),
]


def recover_interrupted_tasks() -> None:
    """启动时执行：processing → failed（幂等）。"""
    db = SessionLocal()
    try:
        for model, label in _TASKS:
            updated = db.execute(
                update(model)
                .where(model.status == "processing")
                .values(status="failed", error_message=f"{label}{_MESSAGE}")
            ).rowcount
            if updated:
                print(f"[recovery] {model.__tablename__}: {updated} 个中断任务已标记为失败")
        db.commit()
    finally:
        db.close()
