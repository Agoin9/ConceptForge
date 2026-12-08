"""实验接口：生成、确认创建、执行引擎、验证报告。"""

from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.database import get_db
from app.models.experiment import Experiment
from app.models.experiment_generation import ExperimentGeneration
from app.models.experiment_spec import ExperimentSpec
from app.models.experiment_verification import ExperimentVerification
from app.models.project import Project
from app.schemas.experiment import (
    ExperimentCompareRequest,
    ExperimentCompareResult,
    ExperimentConfirmRequest,
    ExperimentDetail,
    ExperimentGenerationRead,
    ExperimentRead,
    ExperimentRunCreate,
    ExperimentRunRead,
    ExperimentUpdate,
    ExperimentVerificationRead,
    RunCommand,
    RunResult,
    SpecRollbackRequest,
    SpecSaveRequest,
    SpecVersionRead,
)
from app.schemas.response import ApiResponse, success
from app.schemas.ues import UESDocument
from app.services import experiment as experiment_service
from app.services.document import get_document_or_404
from app.services.experiment_engine import engine
from app.services.experiment_engine.engine import EngineError

router = APIRouter(tags=["实验"])

documents_experiments_router = APIRouter(
    prefix="/documents/{document_id}/experiments", tags=["实验"]
)


def _experiment_detail(db: Session, experiment: Experiment) -> ExperimentDetail:
    spec = experiment_service.get_latest_spec(db, experiment.id)
    verification = experiment_service.get_latest_verification(db, experiment.id)
    return ExperimentDetail(
        id=experiment.id,
        project_id=experiment.project_id,
        name=experiment.name,
        type=experiment.type,
        status=experiment.status,
        created_at=experiment.created_at,
        spec=spec.spec_json if spec else None,
        spec_version=spec.version if spec else None,
        verification_level=(verification.report or {}).get("authenticity_level")
        if verification and verification.report
        else None,
        verification_status=verification.status if verification else None,
    )


# ---- 生成 ----

@documents_experiments_router.post(
    "/generate",
    response_model=ApiResponse[ExperimentGenerationRead],
    summary="触发实验自动生成（后台：方案设计 → UES 转换 → Schema 校验）",
)
def trigger_generation(
    document_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> Any:
    document = get_document_or_404(db, document_id)
    if document.status != "success":
        raise HTTPException(status_code=400, detail="文档尚未解析成功，请等待解析完成")
    if experiment_service.get_processing_generation(db, document_id) is not None:
        raise HTTPException(status_code=409, detail="已有生成任务进行中，请稍候")

    run = ExperimentGeneration(document_id=document_id, status="pending")
    db.add(run)
    db.commit()
    db.refresh(run)
    background_tasks.add_task(experiment_service.run_generation_in_background, run.id)
    return success(run)


@documents_experiments_router.get(
    "/generation",
    response_model=ApiResponse[ExperimentGenerationRead | None],
    summary="最新生成任务状态（含设计方案草稿与 UES）",
)
def get_generation(document_id: int, db: Session = Depends(get_db)) -> Any:
    get_document_or_404(db, document_id)
    return success(experiment_service.get_latest_generation(db, document_id))


@documents_experiments_router.post(
    "/confirm",
    response_model=ApiResponse[ExperimentDetail],
    summary="确认创建实验（UES 须通过 Schema 校验）",
)
def confirm_experiment(
    document_id: int,
    payload: ExperimentConfirmRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> Any:
    document = get_document_or_404(db, document_id)
    project = db.get(Project, document.project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="项目不存在")

    try:
        ues = UESDocument.model_validate(payload.ues)
    except ValidationError as exc:
        errors = [
            f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}"
            for e in exc.errors()[:10]
        ]
        raise HTTPException(
            status_code=422, detail=f"UES 校验失败：{'；'.join(errors)}"
        ) from exc

    experiment, _spec = experiment_service.create_experiment_from_ues(
        db, project.id, ues.model_dump()
    )
    # 创建后自动触发验证中心（后台执行四类检查并评定真实性等级）
    verification = ExperimentVerification(experiment_id=experiment.id, status="pending")
    db.add(verification)
    db.commit()
    db.refresh(verification)
    background_tasks.add_task(
        experiment_service.run_verification_in_background, verification.id
    )
    return success(_experiment_detail(db, experiment))


# ---- 实验列表 / 详情 ----

@router.get(
    "/projects/{project_id}/experiments",
    response_model=ApiResponse[list[ExperimentRead]],
    summary="项目实验列表",
)
def list_experiments(project_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Project, project_id) is None:
        raise HTTPException(status_code=404, detail="项目不存在")
    return success(experiment_service.list_project_experiments(db, project_id))


@router.get(
    "/experiments/{experiment_id}",
    response_model=ApiResponse[ExperimentDetail],
    summary="实验详情（含 UES 配置与验证等级）",
)
def get_experiment(experiment_id: int, db: Session = Depends(get_db)) -> Any:
    experiment = db.get(Experiment, experiment_id)
    if experiment is None:
        raise HTTPException(status_code=404, detail="实验不存在")
    return success(_experiment_detail(db, experiment))


@router.put(
    "/experiments/{experiment_id}",
    response_model=ApiResponse[ExperimentDetail],
    summary="修订实验基础信息（名称）",
)
def update_experiment(
    experiment_id: int, payload: ExperimentUpdate, db: Session = Depends(get_db)
) -> Any:
    experiment = db.get(Experiment, experiment_id)
    if experiment is None:
        raise HTTPException(status_code=404, detail="实验不存在")
    if payload.name:
        experiment.name = payload.name
        db.commit()
        db.refresh(experiment)
    return success(_experiment_detail(db, experiment))


@router.post(
    "/experiments/{experiment_id}/spec/save",
    response_model=ApiResponse[ExperimentDetail],
    summary="保存手动修改后的配置（Schema 校验，生成新版本，标注人工修改）",
)
def save_spec(
    experiment_id: int, payload: SpecSaveRequest, db: Session = Depends(get_db)
) -> Any:
    experiment = db.get(Experiment, experiment_id)
    if experiment is None:
        raise HTTPException(status_code=404, detail="实验不存在")
    try:
        ues = UESDocument.model_validate(payload.ues)
    except ValidationError as exc:
        errors = [
            f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}"
            for e in exc.errors()[:10]
        ]
        raise HTTPException(
            status_code=422, detail=f"UES 校验失败：{'；'.join(errors)}"
        ) from exc

    if payload.name:
        experiment.name = payload.name
    new_spec = experiment_service.save_manual_spec(
        db, experiment_id, ues.model_dump(), payload.note or "人工修改"
    )
    db.refresh(experiment)
    return success(_experiment_detail(db, experiment))


@router.post(
    "/experiments/{experiment_id}/spec/rollback",
    response_model=ApiResponse[ExperimentDetail],
    summary="回退到历史版本（复制旧配置为新版本，标注人工修改）",
)
def rollback_spec(
    experiment_id: int, payload: SpecRollbackRequest, db: Session = Depends(get_db)
) -> Any:
    experiment = db.get(Experiment, experiment_id)
    if experiment is None:
        raise HTTPException(status_code=404, detail="实验不存在")
    target = db.scalars(
        select(ExperimentSpec).where(
            ExperimentSpec.experiment_id == experiment_id,
            ExperimentSpec.version == payload.version,
        )
    ).first()
    if target is None:
        raise HTTPException(status_code=404, detail=f"版本 {payload.version} 不存在")
    new_spec = experiment_service.save_manual_spec(
        db, experiment_id, target.spec_json, f"回退到版本 {payload.version}"
    )
    return success(_experiment_detail(db, experiment))


@router.get(
    "/experiments/{experiment_id}/versions",
    response_model=ApiResponse[list[SpecVersionRead]],
    summary="配置版本列表（AI 生成 / 人工修改标注）",
)
def list_versions(experiment_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Experiment, experiment_id) is None:
        raise HTTPException(status_code=404, detail="实验不存在")
    specs = db.scalars(
        select(ExperimentSpec)
        .where(ExperimentSpec.experiment_id == experiment_id)
        .order_by(ExperimentSpec.version.desc())
    ).all()
    return success(
        [
            SpecVersionRead(
                version=spec.version,
                source=spec.source,
                note=spec.note,
                created_at=spec.created_at,
            )
            for spec in specs
        ]
    )


# ---- 执行引擎 ----

def _load_ues(db: Session, experiment_id: int) -> dict[str, Any]:
    spec = experiment_service.get_latest_spec(db, experiment_id)
    if spec is None:
        raise HTTPException(status_code=400, detail="实验没有可执行的 UES 配置")
    return spec.spec_json


@router.post(
    "/experiments/{experiment_id}/run",
    response_model=ApiResponse[RunResult],
    summary="执行引擎指令（step / run / pause / reset / update_params）",
)
def run_experiment(
    experiment_id: int, payload: RunCommand, db: Session = Depends(get_db)
) -> Any:
    if db.get(Experiment, experiment_id) is None:
        raise HTTPException(status_code=404, detail="实验不存在")
    ues = _load_ues(db, experiment_id)
    session = engine.get_session(experiment_id, ues)

    try:
        if payload.command == "reset":
            session.reset()
        elif payload.command == "pause":
            session.set_paused()
        elif payload.command == "update_params":
            if not payload.values:
                raise HTTPException(status_code=422, detail="update_params 需要提供 values")
            session.update_params(payload.values)
        elif payload.command == "step":
            session.execute("step")
        elif payload.command == "run":
            session.execute("run")
        else:
            raise HTTPException(status_code=422, detail=f"未知指令：{payload.command}")
    except EngineError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return success(RunResult(**session._result()))


@router.get(
    "/experiments/{experiment_id}/state",
    response_model=ApiResponse[RunResult],
    summary="当前执行状态",
)
def get_experiment_state(experiment_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Experiment, experiment_id) is None:
        raise HTTPException(status_code=404, detail="实验不存在")
    ues = _load_ues(db, experiment_id)
    session = engine.get_session(experiment_id, ues)
    return success(RunResult(**session._result()))


@router.post(
    "/experiments/{experiment_id}/save",
    response_model=ApiResponse[ExperimentDetail],
    summary="保存当前参数为新版本配置",
)
def save_experiment(experiment_id: int, db: Session = Depends(get_db)) -> Any:
    experiment = db.get(Experiment, experiment_id)
    if experiment is None:
        raise HTTPException(status_code=404, detail="实验不存在")
    ues = _load_ues(db, experiment_id)
    session = engine.get_session(experiment_id, ues)
    experiment_service.save_current_params(db, experiment_id, session.params)
    return success(_experiment_detail(db, experiment))


# ---- 验证 ----

@router.get(
    "/experiments/{experiment_id}/verification",
    response_model=ApiResponse[ExperimentVerificationRead | None],
    summary="最新验证报告（真实性等级、问题点、优化建议）",
)
def get_verification(experiment_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Experiment, experiment_id) is None:
        raise HTTPException(status_code=404, detail="实验不存在")
    return success(experiment_service.get_latest_verification(db, experiment_id))


# ---- 运行记录与对比 ----

@router.post(
    "/experiments/{experiment_id}/runs",
    response_model=ApiResponse[ExperimentRunRead],
    summary="保存当前运行记录（从引擎会话抓取参数与结果）",
)
def save_run(
    experiment_id: int, payload: ExperimentRunCreate, db: Session = Depends(get_db)
) -> Any:
    if db.get(Experiment, experiment_id) is None:
        raise HTTPException(status_code=404, detail="实验不存在")
    ues = _load_ues(db, experiment_id)
    session = engine.get_session(experiment_id, ues)
    current = session._result()
    run = experiment_service.create_run(
        db,
        experiment_id,
        payload.note,
        params=current["params"],
        result={
            "status": current["status"],
            "iteration": current["iteration"],
            "converged": current["converged"],
            "state": current["state"],
            "loss_exploded": current["loss_exploded"],
            "error": current["error"],
        },
    )
    return success(run)


@router.get(
    "/experiments/{experiment_id}/runs",
    response_model=ApiResponse[list[ExperimentRunRead]],
    summary="实验的历史运行记录",
)
def list_runs(experiment_id: int, db: Session = Depends(get_db)) -> Any:
    if db.get(Experiment, experiment_id) is None:
        raise HTTPException(status_code=404, detail="实验不存在")
    return success(experiment_service.list_runs(db, experiment_id))


@router.get(
    "/experiments/runs/{run_id}",
    response_model=ApiResponse[ExperimentRunRead],
    summary="运行记录详情（用于加载历史配置）",
)
def get_run(run_id: int, db: Session = Depends(get_db)) -> Any:
    try:
        run = experiment_service.get_run_or_404(db, run_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return success(run)


@router.delete(
    "/experiments/runs/{run_id}",
    response_model=ApiResponse[None],
    summary="删除运行记录",
)
def delete_run(run_id: int, db: Session = Depends(get_db)) -> Any:
    try:
        run = experiment_service.get_run_or_404(db, run_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    experiment_service.delete_run(db, run)
    return success(None)


@router.post(
    "/experiments/compare",
    response_model=ApiResponse[ExperimentCompareResult],
    summary="双实验对比（参数差异 + 结果差异）",
)
def compare_experiments(
    payload: ExperimentCompareRequest, db: Session = Depends(get_db)
) -> Any:
    try:
        run_a = experiment_service.get_run_or_404(db, payload.run_id_a)
        run_b = experiment_service.get_run_or_404(db, payload.run_id_b)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return success(experiment_service.compare_runs(db, run_a, run_b))
