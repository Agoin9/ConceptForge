"""实验业务逻辑：后台生成、确认创建、验证、查询。"""

from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.database import SessionLocal
from app.models.document import Document
from app.models.experiment import Experiment
from app.models.experiment_generation import ExperimentGeneration
from app.models.experiment_run import ExperimentRun
from app.models.experiment_spec import ExperimentSpec
from app.models.experiment_verification import ExperimentVerification
from app.services.concept_extractor import select_sections
from app.services.document import list_document_sections
from app.services.document_parser import extract_pages
from app.services.experiment_engine.engine import drop_session
from app.services.experiment_generator import generate_ues
from app.services.experiment_verifier import verify_ues


def run_generation_in_background(generation_id: int) -> None:
    """后台生成任务：设计方案 → UES → Schema 校验 → 保存草稿。"""
    db = SessionLocal()
    try:
        generation = db.get(ExperimentGeneration, generation_id)
        if generation is None:
            return
        generation.status = "processing"
        db.commit()

        document = db.get(Document, generation.document_id)
        if document is None:
            raise ValueError("文档不存在")
        if document.status != "success":
            raise ValueError("文档尚未解析成功，请等待解析完成")
        sections = list_document_sections(db, document.id)
        if not sections:
            raise ValueError("文档没有解析出章节，请重新上传解析")

        # 可行性分析报告（存在则作为 Prompt 输入）
        from app.models.experiment_analysis import ExperimentAnalysis

        analysis = db.scalars(
            select(ExperimentAnalysis)
            .where(ExperimentAnalysis.document_id == document.id)
            .order_by(ExperimentAnalysis.created_at.desc(), ExperimentAnalysis.id.desc())
        ).first()
        analysis_report = analysis.report if analysis else None

        pages = extract_pages(Path(document.file_path))
        page_map = {page: text for page, text in pages}

        method, note, design, ues = generate_ues(
            select_sections(sections), page_map, document.filename, analysis_report
        )

        generation = db.get(ExperimentGeneration, generation_id)
        generation.status = "success"
        generation.method = method
        generation.design = design or None
        generation.ues = ues
        generation.error_message = note
        db.commit()
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        generation = db.get(ExperimentGeneration, generation_id)
        if generation is not None:
            generation.status = "failed"
            generation.error_message = str(exc)[:2000]
            db.commit()
    finally:
        db.close()


def get_latest_generation(db: Session, document_id: int) -> ExperimentGeneration | None:
    return db.scalars(
        select(ExperimentGeneration)
        .where(ExperimentGeneration.document_id == document_id)
        .order_by(ExperimentGeneration.created_at.desc(), ExperimentGeneration.id.desc())
    ).first()


def get_processing_generation(db: Session, document_id: int) -> ExperimentGeneration | None:
    return db.scalars(
        select(ExperimentGeneration)
        .where(
            ExperimentGeneration.document_id == document_id,
            ExperimentGeneration.status.in_(("pending", "processing")),
        )
    ).first()


def create_experiment_from_ues(
    db: Session, project_id: int, ues: dict
) -> tuple[Experiment, ExperimentSpec]:
    """由 UES 文档创建实验与首个配置版本（source=ai）。"""
    experiment = Experiment(
        project_id=project_id,
        name=ues["metadata"]["name"],
        type=ues["type"],
        status="draft",
    )
    db.add(experiment)
    db.flush()
    spec = ExperimentSpec(
        experiment_id=experiment.id,
        spec_json=ues,
        version=1,
        source="ai",
        note="AI 生成",
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(spec)
    db.commit()
    db.refresh(experiment)
    db.refresh(spec)
    return experiment, spec


def get_latest_spec(db: Session, experiment_id: int) -> ExperimentSpec | None:
    return db.scalars(
        select(ExperimentSpec)
        .where(ExperimentSpec.experiment_id == experiment_id)
        .order_by(ExperimentSpec.version.desc())
    ).first()


def list_project_experiments(db: Session, project_id: int) -> list[Experiment]:
    return list(
        db.scalars(
            select(Experiment)
            .where(Experiment.project_id == project_id)
            .order_by(Experiment.created_at.desc(), Experiment.id.desc())
        ).all()
    )


def get_latest_verification(db: Session, experiment_id: int) -> ExperimentVerification | None:
    return db.scalars(
        select(ExperimentVerification)
        .where(ExperimentVerification.experiment_id == experiment_id)
        .order_by(ExperimentVerification.created_at.desc(), ExperimentVerification.id.desc())
    ).first()


def run_verification_in_background(verification_id: int) -> None:
    """后台验证任务：执行四类检查并评定真实性等级。"""
    db = SessionLocal()
    try:
        verification = db.get(ExperimentVerification, verification_id)
        if verification is None:
            return
        verification.status = "processing"
        db.commit()

        spec = get_latest_spec(db, verification.experiment_id)
        if spec is None:
            raise ValueError("实验没有 UES 配置")
        report = verify_ues(spec.spec_json)

        verification = db.get(ExperimentVerification, verification_id)
        verification.status = "success"
        verification.report = report
        db.commit()

        # 验证通过后更新实验状态；同步失效运行会话
        experiment = db.get(Experiment, verification.experiment_id)
        if experiment is not None:
            experiment.status = "verified"
            db.commit()
        drop_session(verification.experiment_id)
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        verification = db.get(ExperimentVerification, verification_id)
        if verification is not None:
            verification.status = "failed"
            verification.error_message = str(exc)[:2000]
            db.commit()
    finally:
        db.close()


def create_run(
    db: Session, experiment_id: int, note: str, params: dict, result: dict
) -> ExperimentRun:
    run = ExperimentRun(
        experiment_id=experiment_id, note=note, params=params, result=result
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def list_runs(db: Session, experiment_id: int) -> list[ExperimentRun]:
    return list(
        db.scalars(
            select(ExperimentRun)
            .where(ExperimentRun.experiment_id == experiment_id)
            .order_by(ExperimentRun.created_at.desc(), ExperimentRun.id.desc())
        ).all()
    )


def get_run_or_404(db: Session, run_id: int) -> ExperimentRun:
    run = db.get(ExperimentRun, run_id)
    if run is None:
        raise ValueError("运行记录不存在")
    return run


def delete_run(db: Session, run: ExperimentRun) -> None:
    db.delete(run)
    db.commit()


def _diff(a: dict, b: dict) -> list[dict]:
    keys = sorted(set(a) | set(b))
    result = []
    for key in keys:
        if a.get(key) != b.get(key):
            result.append({"key": key, "value_a": a.get(key), "value_b": b.get(key)})
    return result


def compare_runs(db: Session, run_a: ExperimentRun, run_b: ExperimentRun) -> dict:
    """对比两次运行：参数差异、结果（状态变量）差异、指标差异。"""
    params_diff = _diff(run_a.params, run_b.params)
    state_a = (run_a.result or {}).get("state") or {}
    state_b = (run_b.result or {}).get("state") or {}
    result_diff = _diff(state_a, state_b)
    metrics_diff = _diff(
        {
            "iteration": (run_a.result or {}).get("iteration"),
            "converged": (run_a.result or {}).get("converged"),
            "loss_exploded": (run_a.result or {}).get("loss_exploded"),
            "status": (run_a.result or {}).get("status"),
        },
        {
            "iteration": (run_b.result or {}).get("iteration"),
            "converged": (run_b.result or {}).get("converged"),
            "loss_exploded": (run_b.result or {}).get("loss_exploded"),
            "status": (run_b.result or {}).get("status"),
        },
    )
    return {
        "run_a": run_a,
        "run_b": run_b,
        "params_diff": params_diff,
        "result_diff": result_diff,
        "metrics_diff": metrics_diff,
    }


def save_manual_spec(
    db: Session, experiment_id: int, ues: dict, note: str
) -> ExperimentSpec:
    """保存手动修改后的配置为新版本（source=manual + 修订说明 + 时间）。"""
    latest = get_latest_spec(db, experiment_id)
    new_spec = ExperimentSpec(
        experiment_id=experiment_id,
        spec_json=ues,
        version=(latest.version + 1) if latest else 1,
        source="manual",
        note=note[:500],
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(new_spec)
    db.commit()
    db.refresh(new_spec)
    drop_session(experiment_id)
    return new_spec


def save_current_params(
    db: Session, experiment_id: int, current_params: dict
) -> ExperimentSpec:
    """把当前参数值保存为新版本配置（覆盖参数默认值）。"""
    spec = get_latest_spec(db, experiment_id)
    if spec is None:
        raise ValueError("实验没有 UES 配置")
    ues = dict(spec.spec_json)
    for param in ues.get("parameters", []):
        if param["name"] in current_params:
            param["default"] = current_params[param["name"]]
    new_spec = ExperimentSpec(
        experiment_id=experiment_id,
        spec_json=ues,
        version=spec.version + 1,
        source="manual",
        note="保存当前运行参数",
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(new_spec)
    db.commit()
    db.refresh(new_spec)
    drop_session(experiment_id)
    return new_spec
