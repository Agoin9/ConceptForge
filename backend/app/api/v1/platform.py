"""平台级接口：论文知识库 / 实验记录与多组对比 / 文献推荐 / 全局图谱 / 系统状态。"""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config.settings import settings
from app.models.concept import Concept
from app.models.concept_relation import ConceptRelation
from app.models.database import get_db
from app.models.document import Document
from app.models.document_section import DocumentSection
from app.models.experiment import Experiment
from app.models.experiment_run import ExperimentRun
from app.models.project import Project
from app.schemas.platform import (
    CompareMultiRequest,
    CompareMultiResult,
    DeepSeekStatus,
    DiffColumn,
    GraphOverview,
    LibraryDocument,
    LibrarySearchResult,
    LibraryConceptHit,
    RecommendPair,
    RecordRead,
    SeriesItem,
)
from app.schemas.response import ApiResponse, success

library_router = APIRouter(prefix="/library", tags=["论文知识库"])
records_router = APIRouter(prefix="/records", tags=["实验记录"])
recommend_router = APIRouter(prefix="/recommendations", tags=["文献推荐"])
graph_router = APIRouter(prefix="/graph", tags=["研究知识图谱"])
system_router = APIRouter(prefix="/system", tags=["系统"])


def _doc_row(db: Session, doc: Document, project: Project) -> LibraryDocument:
    section_count = db.scalar(
        select(func.count()).select_from(DocumentSection).where(DocumentSection.document_id == doc.id)
    ) or 0
    concept_count = db.scalar(
        select(func.count())
        .select_from(Concept)
        .join(DocumentSection, Concept.source_section_id == DocumentSection.id)
        .where(DocumentSection.document_id == doc.id)
    ) or 0
    return LibraryDocument(
        id=doc.id,
        filename=doc.filename,
        status=doc.status,
        created_at=doc.created_at,
        project_id=doc.project_id,
        project_name=project.name,
        section_count=section_count,
        concept_count=concept_count,
    )


@library_router.get(
    "/documents",
    response_model=ApiResponse[list[LibraryDocument]],
    summary="论文知识库：跨项目文档聚合（含章节/概念统计）",
)
def list_library_documents(
    project_id: int | None = Query(default=None, description="按项目过滤"),
    db: Session = Depends(get_db),
) -> Any:
    projects = {p.id: p for p in db.scalars(select(Project)).all()}
    stmt = select(Document).order_by(Document.created_at.desc(), Document.id.desc())
    if project_id is not None:
        stmt = stmt.where(Document.project_id == project_id)
    docs = db.scalars(stmt).all()
    return success(
        [_doc_row(db, doc, projects[doc.project_id]) for doc in docs if doc.project_id in projects]
    )


@library_router.get(
    "/search",
    response_model=ApiResponse[LibrarySearchResult],
    summary="论文知识库：关键词搜索（文档名 + 概念）",
)
def search_library(q: str = Query(..., min_length=1, description="关键词"), db: Session = Depends(get_db)) -> Any:
    keyword = f"%{q}%"
    projects = {p.id: p for p in db.scalars(select(Project)).all()}
    docs = db.scalars(select(Document).where(Document.filename.like(keyword)).limit(10)).all()
    concepts = db.scalars(select(Concept).where(Concept.name.like(keyword)).limit(20)).all()
    return success(
        LibrarySearchResult(
            query=q,
            documents=[_doc_row(db, d, projects[d.project_id]) for d in docs if d.project_id in projects],
            concepts=[
                LibraryConceptHit(
                    id=c.id,
                    name=c.name,
                    concept_type=c.concept_type,
                    definition=c.definition,
                    page_num=c.page_num,
                    project_id=c.project_id,
                    project_name=projects[c.project_id].name if c.project_id in projects else "",
                )
                for c in concepts
            ],
        )
    )


@records_router.get(
    "",
    response_model=ApiResponse[list[RecordRead]],
    summary="全局实验记录（跨实验聚合，可按项目/实验过滤）",
)
def list_records(
    project_id: int | None = Query(default=None),
    experiment_id: int | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> Any:
    experiments = {e.id: e for e in db.scalars(select(Experiment)).all()}
    projects = {p.id: p for p in db.scalars(select(Project)).all()}
    stmt = select(ExperimentRun).order_by(ExperimentRun.created_at.desc(), ExperimentRun.id.desc()).limit(limit)
    if experiment_id is not None:
        stmt = stmt.where(ExperimentRun.experiment_id == experiment_id)
    elif project_id is not None:
        ids = [e.id for e in experiments.values() if e.project_id == project_id]
        if not ids:
            return success([])
        stmt = stmt.where(ExperimentRun.experiment_id.in_(ids))
    runs = db.scalars(stmt).all()
    rows = []
    for run in runs:
        exp = experiments.get(run.experiment_id)
        if exp is None:
            continue
        project = projects.get(exp.project_id)
        rows.append(
            RecordRead(
                id=run.id,
                experiment_id=run.experiment_id,
                experiment_name=exp.name,
                experiment_type=exp.type,
                project_id=exp.project_id,
                project_name=project.name if project else "",
                note=run.note,
                params=run.params or {},
                result=run.result or {},
                created_at=run.created_at,
            )
        )
    return success(rows)


@records_router.post(
    "/compare",
    response_model=ApiResponse[CompareMultiResult],
    summary="多组实验对比（2-4 条记录：参数差异 + 指标 + 曲线叠加）",
)
def compare_records(payload: CompareMultiRequest, db: Session = Depends(get_db)) -> Any:
    runs = {r.id: r for r in db.scalars(select(ExperimentRun).where(ExperimentRun.id.in_(payload.run_ids))).all()}
    missing = [rid for rid in payload.run_ids if rid not in runs]
    if missing:
        raise HTTPException(status_code=404, detail=f"运行记录不存在：{missing}")

    experiments = {e.id: e for e in db.scalars(select(Experiment)).all()}
    projects = {p.id: p for p in db.scalars(select(Project)).all()}

    rows = []
    for rid in payload.run_ids:
        run = runs[rid]
        exp = experiments.get(run.experiment_id)
        rows.append(
            RecordRead(
                id=run.id,
                experiment_id=run.experiment_id,
                experiment_name=exp.name if exp else "",
                experiment_type=exp.type if exp else "",
                project_id=exp.project_id if exp else 0,
                project_name=projects[exp.project_id].name if exp and exp.project_id in projects else "",
                note=run.note,
                params=run.params or {},
                result=run.result or {},
                created_at=run.created_at,
            )
        )

    # 参数差异（并集）
    param_keys: set[str] = set()
    for run in runs.values():
        param_keys |= set((run.params or {}).keys())
    params_diff = []
    for key in sorted(param_keys):
        values = {str(rid): (runs[rid].params or {}).get(key) for rid in payload.run_ids}
        if len(set(repr(v) for v in values.values())) > 1:
            params_diff.append(DiffColumn(key=key, values=values))

    # 指标（迭代/收敛/发散/状态）
    metric_keys = ["iteration", "converged", "loss_exploded", "status"]
    metrics = []
    for key in metric_keys:
        values = {str(rid): (runs[rid].result or {}).get(key) for rid in payload.run_ids}
        if len(set(repr(v) for v in values.values())) > 1:
            metrics.append(DiffColumn(key=key, values=values))

    # 曲线叠加：优先 loss_history，其次第一个数值列表型状态变量
    series: list[SeriesItem] = []
    for rid in payload.run_ids:
        state = (runs[rid].result or {}).get("state") or {}
        name, data = None, []
        if isinstance(state.get("loss_history"), list):
            name, data = "loss_history", state["loss_history"]
        else:
            for key, value in state.items():
                if isinstance(value, list) and value and all(
                    isinstance(v, (int, float)) for v in value[:5]
                ):
                    name, data = key, value
                    break
        if name is not None:
            series.append(
                SeriesItem(
                    run_id=rid,
                    note=runs[rid].note or f"记录 #{rid}",
                    name=name,
                    data=[float(v) for v in data[:500]],
                )
            )
    return success(
        CompareMultiResult(runs=rows, params_diff=params_diff, metrics=metrics, series=series)
    )


@recommend_router.get(
    "",
    response_model=ApiResponse[list[RecommendPair]],
    summary="文献关联推荐（平台内文档概念重叠度，纯计算不调 LLM）",
)
def list_recommendations(db: Session = Depends(get_db)) -> Any:
    """按「共享概念数」计算文档对的关联度。"""
    docs = db.scalars(select(Document)).all()
    if len(docs) < 2:
        return success([])
    projects = {p.id: p for p in db.scalars(select(Project)).all()}

    # 项目级概念全集（文档无章节关联概念时的回退依据）
    project_concepts: dict[int, set[str]] = {}
    for project_id, name in db.execute(select(Concept.project_id, Concept.name)).all():
        project_concepts.setdefault(project_id, set()).add(name)

    doc_concepts: dict[int, set[str]] = {}
    for doc in docs:
        section_ids = db.scalars(
            select(DocumentSection.id).where(DocumentSection.document_id == doc.id)
        ).all()
        names = set()
        if section_ids:
            names = set(
                db.scalars(
                    select(Concept.name).where(Concept.source_section_id.in_(section_ids))
                ).all()
            )
        # 概念按项目组织、提取时整体覆盖：文档无直接关联概念时，
        # 回退到其项目的概念全集（同项目论文共享项目知识库）
        doc_concepts[doc.id] = names or project_concepts.get(doc.project_id, set())

    pairs: list[RecommendPair] = []
    for i in range(len(docs)):
        for j in range(i + 1, len(docs)):
            a, b = docs[i], docs[j]
            shared = sorted(doc_concepts[a.id] & doc_concepts[b.id])
            if not shared:
                continue
            total = len(doc_concepts[a.id] | doc_concepts[b.id])
            pairs.append(
                RecommendPair(
                    doc_a_id=a.id,
                    doc_a_name=a.filename,
                    doc_a_project=projects[a.project_id].name if a.project_id in projects else "",
                    doc_b_id=b.id,
                    doc_b_name=b.filename,
                    doc_b_project=projects[b.project_id].name if b.project_id in projects else "",
                    shared_concepts=shared[:10],
                    overlap_score=round(len(shared) / max(1, total), 3),
                )
            )
    pairs.sort(key=lambda p: (-len(p.shared_concepts), -p.overlap_score))
    return success(pairs[:20])


@graph_router.get(
    "/overview",
    response_model=ApiResponse[GraphOverview],
    summary="全局知识图谱概览（跨项目概念与关系）",
)
def graph_overview(db: Session = Depends(get_db)) -> Any:
    projects = {p.id: p for p in db.scalars(select(Project)).all()}
    concepts = db.scalars(select(Concept)).all()
    nodes = [
        {
            "id": c.id,
            "name": c.name,
            "concept_type": c.concept_type,
            "project_id": c.project_id,
            "project_name": projects[c.project_id].name if c.project_id in projects else "",
        }
        for c in concepts
    ]
    edges = [
        {"source": r.source_concept_id, "target": r.target_concept_id, "relation_type": r.relation_type}
        for r in db.scalars(select(ConceptRelation)).all()
    ]
    return success(GraphOverview(nodes=nodes, edges=edges))


@system_router.get(
    "/deepseek-status",
    response_model=ApiResponse[DeepSeekStatus],
    summary="DeepSeek 配置状态（Key 脱敏）",
)
def deepseek_status() -> Any:
    key = settings.DEEPSEEK_API_KEY
    hint = None
    if key:
        hint = key if len(key) <= 12 else f"{key[:6]}***{key[-4:]}"
    return success(
        DeepSeekStatus(
            configured=bool(key),
            key_hint=hint,
            base_url=settings.DEEPSEEK_BASE_URL,
            model=settings.DEEPSEEK_MODEL,
        )
    )
