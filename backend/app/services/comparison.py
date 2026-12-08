"""对比实验工作台业务逻辑：后台生成 + 创建实验（复用引擎/渲染/验证链路）。"""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.comparison_benchmark import ComparisonBenchmark
from app.models.concept import Concept
from app.models.database import SessionLocal
from app.models.document import Document
from app.models.document_section import DocumentSection
from app.models.experiment import Experiment
from app.models.experiment_verification import ExperimentVerification
from app.schemas.ues import UESDocument
from app.services.comparison_generator import generate_comparison
from app.services.experiment import create_experiment_from_ues, run_verification_in_background
from app.services.experiment_generator import _smoke_test_ues


def _paper_context(db: Session, document: Document, slug: str) -> dict:
    """构建单篇论文的生成上下文（含真实证据：方法章节首句）。"""
    sections = list(
        db.scalars(
            select(DocumentSection)
            .where(DocumentSection.document_id == document.id)
            .order_by(DocumentSection.page_num, DocumentSection.id)
        ).all()
    )
    methods = [s for s in sections if s.section_type == "methods"] or sections
    excerpt = ""
    evidence: list[dict] = []
    for section in methods[:2]:
        first_line = next(
            (line.strip() for line in section.content.splitlines() if line.strip()), ""
        )
        if not excerpt:
            excerpt = section.content[:800]
        if first_line and len(evidence) < 2:
            evidence.append({"quote": first_line[:300], "page_num": section.page_num})
    return {
        "slug": slug,
        "document_id": document.id,
        "name": document.filename,
        "excerpt": excerpt,
        "evidence": evidence,
    }


def run_generation_in_background(benchmark_id: int) -> None:
    """后台生成：对齐方案 → 对比 UES → 校验 + 冒烟 → 创建实验 → 触发验证。"""
    db = SessionLocal()
    try:
        benchmark = db.get(ComparisonBenchmark, benchmark_id)
        if benchmark is None:
            return

        documents = [
            db.get(Document, doc_id) for doc_id in benchmark.document_ids
        ]
        if any(d is None for d in documents):
            raise ValueError("参与对比的文档不存在")
        if any(d.status != "success" for d in documents):
            raise ValueError("存在未解析成功的文档，请先完成解析")

        papers_context = [
            _paper_context(db, doc, slug)
            for slug, doc in zip(("a", "b", "c"), documents)
        ]
        concepts_hint = [
            {"name": c.name, "concept_type": c.concept_type, "definition": (c.definition or "")[:120]}
            for c in db.scalars(
                select(Concept).where(Concept.project_id == benchmark.project_id)
            ).all()
        ]

        method, note, alignment, ues = generate_comparison(papers_context, concepts_hint)

        # 对齐报告的 papers 补全论文名（AI 输出常缺 name 字段，前端按 slug 分组展示需要）
        name_by_doc = {p["document_id"]: p["name"] for p in papers_context}
        for paper in alignment.get("papers") or []:
            if not paper.get("name") and paper.get("document_id") in name_by_doc:
                paper["name"] = name_by_doc[paper["document_id"]]

        # 复用现有链路：Schema 校验 + 运行时冒烟测试（跑不起来的不入库）
        UESDocument.model_validate(ues)
        smoke_error = _smoke_test_ues(ues)
        if smoke_error:
            raise ValueError(f"对比实验冒烟测试失败：{smoke_error}")

        # 创建实验（复用引擎执行与渲染），名称含参与论文
        names = " vs ".join(p["name"][:20] for p in papers_context[:3])
        ues["metadata"]["name"] = f"跨论文对比：{names}"
        experiment, _spec = create_experiment_from_ues(db, benchmark.project_id, ues)

        # 自动触发验证中心（复用）
        verification = ExperimentVerification(experiment_id=experiment.id, status="pending")
        db.add(verification)
        db.commit()
        db.refresh(verification)

        # 仅保留最新一次对比任务
        db.execute(
            delete(ComparisonBenchmark).where(
                ComparisonBenchmark.project_id == benchmark.project_id,
                ComparisonBenchmark.id != benchmark_id,
            )
        )
        benchmark = db.get(ComparisonBenchmark, benchmark_id)
        benchmark.status = "success"
        benchmark.method = method
        benchmark.experiment_id = experiment.id
        benchmark.alignment = alignment
        benchmark.ues = ues
        benchmark.error_message = note
        db.commit()

        run_verification_in_background(verification.id)
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        benchmark = db.get(ComparisonBenchmark, benchmark_id)
        if benchmark is not None:
            benchmark.status = "failed"
            benchmark.error_message = str(exc)[:2000]
            db.commit()
    finally:
        db.close()


def get_latest(db: Session, project_id: int) -> ComparisonBenchmark | None:
    return db.scalars(
        select(ComparisonBenchmark)
        .where(ComparisonBenchmark.project_id == project_id)
        .order_by(ComparisonBenchmark.created_at.desc(), ComparisonBenchmark.id.desc())
    ).first()


def get_processing(db: Session, project_id: int) -> ComparisonBenchmark | None:
    return db.scalars(
        select(ComparisonBenchmark)
        .where(ComparisonBenchmark.project_id == project_id, ComparisonBenchmark.status == "processing")
    ).first()
