"""科研报告业务逻辑：后台生成与查询。"""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.concept import Concept
from app.models.database import SessionLocal
from app.models.experiment import Experiment
from app.models.experiment_run import ExperimentRun
from app.models.experiment_spec import ExperimentSpec
from app.models.project import Project
from app.models.research_report import ResearchReport
from app.services.report_generator import build_full_report


def run_generation_in_background(report_id: int) -> None:
    """后台生成科研报告（真实记录 + AI 叙述）。"""
    db = SessionLocal()
    try:
        report = db.get(ResearchReport, report_id)
        if report is None:
            return
        project = db.get(Project, report.project_id)
        experiments = list(
            db.scalars(
                select(Experiment).where(Experiment.project_id == report.project_id)
            ).all()
        )
        experiment_ids = [e.id for e in experiments]
        records = (
            list(
                db.scalars(
                    select(ExperimentRun).where(
                        ExperimentRun.experiment_id.in_(experiment_ids)
                    )
                ).all()
            )
            if experiment_ids
            else []
        )
        evidence: list[dict] = []
        assumptions: list[dict] = []
        specs = db.scalars(select(ExperimentSpec)).all()
        for spec in specs:
            ues = spec.spec_json or {}
            evidence.extend(ues.get("evidence") or [])
            assumptions.extend(ues.get("assumptions") or [])
        if not experiments and not records:
            raise ValueError("项目还没有实验记录，无法生成报告")

        method, data = build_full_report(
            project.name if project else "",
            experiments,
            records,
            evidence,
            assumptions,
        )
        # 仅保留最新一份
        db.execute(
            delete(ResearchReport).where(
                ResearchReport.project_id == report.project_id,
                ResearchReport.id != report_id,
            )
        )
        report = db.get(ResearchReport, report_id)
        report.status = "success"
        report.method = method
        report.report = data
        report.error_message = None
        db.commit()
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        report = db.get(ResearchReport, report_id)
        if report is not None:
            report.status = "failed"
            report.error_message = str(exc)[:2000]
            db.commit()
    finally:
        db.close()


def get_latest(db: Session, project_id: int) -> ResearchReport | None:
    return db.scalars(
        select(ResearchReport)
        .where(ResearchReport.project_id == project_id)
        .order_by(ResearchReport.created_at.desc(), ResearchReport.id.desc())
    ).first()


def get_processing(db: Session, project_id: int) -> ResearchReport | None:
    return db.scalars(
        select(ResearchReport)
        .where(ResearchReport.project_id == project_id, ResearchReport.status == "processing")
    ).first()
