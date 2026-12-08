"""创新点探索业务逻辑：后台生成与查询。"""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.concept import Concept
from app.models.database import SessionLocal
from app.models.experiment import Experiment
from app.models.experiment_spec import ExperimentSpec
from app.models.insight import Insight
from app.services.insight_generator import generate_insights


def run_generation_in_background(insight_id: int) -> None:
    """后台生成创新点探索结果。"""
    db = SessionLocal()
    try:
        insight = db.get(Insight, insight_id)
        if insight is None:
            return
        concepts = list(
            db.scalars(
                select(Concept)
                .where(Concept.project_id == insight.project_id)
                .order_by(Concept.id)
            ).all()
        )
        if not concepts:
            raise ValueError("项目还没有提取概念，请先在知识图谱页提取")
        experiments = list(
            db.scalars(
                select(Experiment).where(Experiment.project_id == insight.project_id)
            ).all()
        )
        experiment_ids = [e.id for e in experiments]
        ues_list: list[dict] = []
        assumptions: list[dict] = []
        if experiment_ids:
            specs = db.scalars(
                select(ExperimentSpec).where(ExperimentSpec.experiment_id.in_(experiment_ids))
            ).all()
            for spec in specs:
                ues = spec.spec_json or {}
                ues_list.append(ues)
                assumptions.extend(ues.get("assumptions") or [])

        method, result = generate_insights(concepts, assumptions, experiments, ues_list)

        db.execute(
            delete(Insight).where(
                Insight.project_id == insight.project_id, Insight.id != insight_id
            )
        )
        insight = db.get(Insight, insight_id)
        insight.status = "success"
        insight.method = method
        insight.result = result
        insight.error_message = result.pop("_note", None)
        db.commit()
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        insight = db.get(Insight, insight_id)
        if insight is not None:
            insight.status = "failed"
            insight.error_message = str(exc)[:2000]
            db.commit()
    finally:
        db.close()


def get_latest(db: Session, project_id: int) -> Insight | None:
    return db.scalars(
        select(Insight)
        .where(Insight.project_id == project_id)
        .order_by(Insight.created_at.desc(), Insight.id.desc())
    ).first()


def get_processing(db: Session, project_id: int) -> Insight | None:
    return db.scalars(
        select(Insight)
        .where(Insight.project_id == project_id, Insight.status == "processing")
    ).first()
