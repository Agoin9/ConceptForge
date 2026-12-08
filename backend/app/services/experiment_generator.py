"""实验自动生成：Prompt 链（设计方案 → UES 文档）+ 严格 Schema 校验。

- 步骤 1：输入论文方法章节 + 可行性分析 → 输出实验设计方案
- 步骤 2：设计方案 → 转换为标准 UES JSON（12 个必需字段）
- 后处理：证据逐字溯源过滤、AI 假设标注、引用完整性修复
- 必须通过 UESDocument 校验才返回；失败自动带错误信息重试一次
- DeepSeek 不可用时降级生成最小可运行 UES（明确标注）
"""

import json
from typing import Any

from pydantic import ValidationError

from app.schemas.ues import UESDocument, UES_VERSION
from app.services import deepseek
from app.services.concept_extractor import (
    ExtractionError,
    build_marked_input,
    locate_quote,
    parse_ai_result,
)
from app.services.experiment_engine.sandbox import validate_restricted, SandboxError
from app.services.experiment_engine.engine import drop_session

DESIGN_SYSTEM_PROMPT = (
    "你是 ConceptForge 平台的实验设计专家。用户会提供：\n"
    "1) 论文方法相关章节原文（带【章节】【第N页】标记）\n"
    "2) 一份实验可行性分析报告\n\n"
    "请基于论文原文设计一个可交互的实验，输出 JSON 设计方案：\n"
    '{"title": "...", "domain": "...", "experiment_type": "五选一", '
    '"summary": "...", "simplified": true/false, "simplification_note": "...",\n'
    ' "parameters": [{"name","param_type","default","min","max","step","options","description"}],\n'
    ' "inputs": [{"name","data_type","default","description"}],\n'
    ' "state": [{"name","initial_value","description"}],\n'
    ' "computation": [{"id","name","logic","description"}],\n'
    ' "visualization": [{"id","chart_type","title","bindings","description"}],\n'
    ' "interactions": [{"id","target","interaction_type","min","max","step","options","label"}],\n'
    ' "outputs": [{"name","data_type","format","description"}],\n'
    ' "tests": [{"id","name","parameters","expected","description"}],\n'
    ' "evidence": [{"quote","page_num"}],\n'
    ' "assumptions": ["..."]}\n\n'
    "硬性要求：\n"
    "1. experiment_type 五选一：algorithm_model / math_simulation / data_analysis / "
    "process_mechanism / experiment_plan\n"
    "2. 参数、公式、步骤必须尽可能来自论文原文；无法从原文确认的内容属于 AI 补充假设\n"
    "3. evidence 的 quote 必须逐字摘自原文（含页码），每条关键设定都要有依据\n"
    "4. assumptions 数组中的每一项都是 AI 补充假设，以「AI假设：」开头\n"
    "5. logic 字段使用受限 Python 语法（沙箱）：算术运算（幂用 **）、比较、布尔、"
    "赋值、if/elif/else、while（有上限）；可用函数 abs/min/max/round/pow/sqrt/exp/log/"
    "log10/sin/cos/tan/floor/ceil/len/range/sum/mean/linspace/append/random/uniform/"
    "pi/e；列表追加必须用 append(seq, item) 函数形式（禁止 seq.append(item) 与一切"
    "属性访问）；禁止 import、文件与网络；禁止 try/def/lambda\n"
    "6. 迭代式实验约定：state 中放 iteration=0 与 converged=False；"
    "每轮执行完所有 computation 步骤；converged 置 True 表示收敛；"
    "参数 max_iterations 控制最大轮数；需要保留历史曲线时用 state 中的列表变量"
    "（如 loss_history），用 append 追加\n"
    "7. visualization 的 bindings 键值必须引用已定义的变量名（参数/输入/状态/步骤输出）\n"
    "8. interactions 的 target 必须引用已定义的参数或状态变量名\n"
    "9. tests 的 parameters 引用参数名；expected 的键为状态变量名，"
    "或「变量名_lt/_gt/_lte/_gte/_eq/_approx」形式的数值断言\n"
    "10. 若可行性分析建议简化实验（simplified=true），按简化方案设计并标注\n"
    "11. 只输出 JSON，不要任何解释性文字"
)

UES_SYSTEM_PROMPT = (
    "你是 UES（Universal Experiment Specification）规范专家。\n"
    "请把给定的实验设计方案严格转换为 UES 1.0 JSON 文档。\n\n"
    "UES 顶层结构（全部必填）：\n"
    '{"version": "1.0", "type": "...", "metadata": {...}, "objective": {...}, '
    '"evidence": [...], "inputs": [...], "parameters": [...], "computation": [...], '
    '"state": [...], "visualization": [...], "interactions": [...], '
    '"outputs": [...], "assumptions": [...], "tests": [...]}\n\n'
    "字段要求：\n"
    "- metadata: {name, domain, description, tags: [], source_papers: []}（source_papers 留空数组）\n"
    "- objective: {statement, hypotheses: [], success_criteria: []}\n"
    "- evidence: [{quote, page_num, source}]，quote 必须逐字摘自原文，至少 1 条\n"
    "- parameters: [{name, param_type: float|int|bool|string|enum, default, min, max, "
    "step, options, unit, description}]，enum 类型必须提供 options；min<=max；step>0\n"
    "- inputs: [{name, data_type: scalar|vector|matrix|dataset|text|other, shape, "
    "default, source, description}]\n"
    "- computation: [{id(唯一), name, inputs: [], outputs: [], logic, description}]；"
    "logic 用受限 Python 语法：幂用 **；列表追加用 append(seq, item) 函数形式，"
    "禁止 seq.append(item) 与一切属性访问；可用函数 abs/min/max/round/pow/sqrt/exp/"
    "log/log10/sin/cos/tan/floor/ceil/len/range/sum/mean/linspace/append/random/"
    "uniform/pi/e；禁止 import/def/lambda/try\n"
    "- state: [{name, initial_value, description}]；迭代实验必须包含 iteration=0 与 "
    "converged=False\n"
    "- visualization: [{id(唯一), chart_type: line|scatter|bar|surface|heatmap|contour|"
    "table|graph|custom, title, bindings: {角色: 变量名}, options: {}}]\n"
    "- interactions: [{id(唯一), target, interaction_type: slider|stepper|toggle|drag|"
    "select|button, min, max, step, options, label, description}]；select 必须带 options\n"
    "- outputs: [{name, data_type, format, description}]\n"
    "- assumptions: [{statement, impact}]，全部为 AI 补充假设\n"
    "- tests: [{id(唯一), name, parameters: {}, expected: {}, description}]\n\n"
    "要求：只输出 JSON；所有引用（bindings/target/inputs/outputs/tests.parameters/expected）"
    "必须与定义的变量名一致；evidence 保持设计稿中的原文逐字摘录。"
)


def _smoke_test_ues(ues: dict[str, Any]) -> str | None:
    """运行时冒烟测试：用默认值实际跑一遍计算流水线。

    防止「结构合法但一运行就崩」的 UES 入库（AI 常生成下标越界、
    字符串当数组等逻辑错误）。返回错误描述或 None。
    """
    try:
        from app.services.experiment_engine.engine import _Session, drop_session

        session = _Session(-1, ues)
        result = session.execute("run")
        drop_session(-1)
        if result.get("error"):
            return f"{result.get('error_type') or 'error'}: {result['error'][:300]}"
        return None
    except Exception as exc:  # noqa: BLE001
        return f"冒烟测试异常：{type(exc).__name__}: {exc}"


def _format_validation_errors(exc: ValidationError) -> str:
    lines = []
    for error in exc.errors()[:20]:
        location = ".".join(str(part) for part in error["loc"])
        lines.append(f"{location}: {error['msg']}")
    return "\n".join(lines)


def _post_process(
    ues: dict[str, Any],
    sections: list,
    page_map: dict[int, str],
    document_name: str,
    analysis_report: dict[str, Any] | None,
) -> dict[str, Any]:
    """确定性后处理：证据溯源、AI 假设标注、引用修复。"""
    ues["version"] = UES_VERSION

    # evidence 逐字溯源过滤
    evidence: list[dict] = []
    for raw in ues.get("evidence") or []:
        if not isinstance(raw, dict):
            continue
        quote = str(raw.get("quote") or "").strip()[:1000]
        located = locate_quote(quote, sections, page_map) if quote else None
        if located is None:
            continue
        verbatim, page, section_id = located
        source = next((s.title for s in sections if s.id == section_id), None)
        evidence.append(
            {"quote": verbatim, "page_num": page or 1, "source": source or str(raw.get("source") or "") or None}
        )
    if not evidence:
        raise ExtractionError("AI 提供的证据均无法在原文中溯源")
    ues["evidence"] = evidence

    # metadata 补全来源论文（上传的文档）
    metadata = ues.get("metadata") or {}
    papers = metadata.get("source_papers") or []
    if not papers:
        papers.append({"title": document_name})
    metadata["source_papers"] = papers
    metadata["tags"] = metadata.get("tags") or []
    ues["metadata"] = metadata

    # 简化实验标注（AI 假设）
    if analysis_report and analysis_report.get("simplified"):
        note = analysis_report.get("simplification_note") or "条件不完整，简化为原理实验"
        assumptions = ues.get("assumptions") or []
        assumptions.insert(
            0, {"statement": f"AI假设：本实验为简化原理实验（{note}）", "impact": None}
        )
        ues["assumptions"] = assumptions

    # interactions 目标引用修复：删除引用未定义变量的交互
    known = (
        {p.get("name") for p in ues.get("parameters", [])}
        | {i.get("name") for i in ues.get("inputs", [])}
        | {s.get("name") for s in ues.get("state", [])}
    )
    ues["interactions"] = [
        i for i in ues.get("interactions", [])
        if isinstance(i, dict) and i.get("target") in known
    ]

    # visualization 绑定修复：剔除引用未定义变量的绑定（可绑定域含步骤输出）
    bindable = known | {
        out
        for step in ues.get("computation", [])
        if isinstance(step, dict)
        for out in (step.get("outputs") or [])
    }
    for viz in ues.get("visualization", []):
        if isinstance(viz, dict) and isinstance(viz.get("bindings"), dict):
            viz["bindings"] = {
                role: var for role, var in viz["bindings"].items() if var in bindable
            }

    # 字段兜底（Schema 要求全部存在）
    for key in ("inputs", "parameters", "computation", "state", "visualization",
                "interactions", "outputs", "assumptions", "tests"):
        ues.setdefault(key, [])
    objective = ues.setdefault("objective", {})
    objective.setdefault("statement", "探索论文方法的交互式演示")
    objective.setdefault("hypotheses", [])
    objective.setdefault("success_criteria", [])
    return ues


def _validate_and_repair(
    ues: dict[str, Any],
    sections: list,
    page_map: dict[int, str],
    document_name: str,
    analysis_report: dict[str, Any] | None,
    design: dict[str, Any] | None,
) -> dict[str, Any]:
    """校验 UES；失败时携带错误信息重试一次（重新让 AI 修正）。

    两类可重试失败：Pydantic 校验错误、证据无法溯源（AI 引用漂移，
    常见于中文 PDF 的空格/全角标点差异）。
    """
    for attempt in range(2):
        try:
            processed = _post_process(ues, sections, page_map, document_name, analysis_report)
            validated = UESDocument.model_validate(processed)
            # 计算逻辑语法/白名单预检：不合格直接禁用该步骤（运行时正确性由验证中心兜底）
            for step in validated.computation:
                try:
                    validate_restricted(step.logic)
                except SandboxError:
                    step.logic = "pass"
                    step.description = (step.description or "") + "（原逻辑未通过沙箱校验，已禁用）"
            # 运行时冒烟测试：默认值跑一遍流水线，失败则进入重试修正
            smoke_error = _smoke_test_ues(validated.model_dump())
            if smoke_error:
                raise ExtractionError(f"UES 运行时冒烟测试失败（实验无法执行）：{smoke_error}")
            return validated.model_dump()
        except (ValidationError, ExtractionError) as exc:
            errors = (
                _format_validation_errors(exc)
                if isinstance(exc, ValidationError)
                else str(exc)
            )
            if attempt == 0:
                retry_prompt = (
                    "你上次输出的 UES 未通过校验，请修正后重新输出完整 JSON。\n"
                    f"校验错误：\n{errors}\n\n"
                    "特别注意：evidence 中的 quote 必须【逐字】复制自论文原文"
                    "（保持原文的空格与标点，禁止改写、翻译或增删文字），"
                    "且每一条都必须能在原文中找到；无法逐字引用的内容不要放进 evidence。\n\n"
                    f"原输出：\n{json.dumps(ues, ensure_ascii=False)[:8000]}"
                )
                raw = deepseek.chat_json(UES_SYSTEM_PROMPT, retry_prompt)
                ues = parse_ai_result(raw)
            else:
                raise ExtractionError(f"UES 校验失败（已重试一次）：{errors}") from exc
    raise ExtractionError("UES 校验失败")


def generate_ues(
    sections: list,
    page_map: dict[int, str],
    document_name: str,
    analysis_report: dict[str, Any] | None,
) -> tuple[str, str | None, dict[str, Any], dict[str, Any]]:
    """生成入口：返回 (method, note, design, ues)。"""
    try:
        input_text = build_marked_input(sections, page_map)
        analysis_json = json.dumps(analysis_report or {}, ensure_ascii=False)
        design_raw = deepseek.chat_json(
            DESIGN_SYSTEM_PROMPT, f"【可行性分析】\n{analysis_json}\n\n【论文原文】\n{input_text}"
        )
        design = parse_ai_result(design_raw)
        if not isinstance(design, dict):
            raise ExtractionError("AI 输出格式异常")

        ues_raw = deepseek.chat_json(
            UES_SYSTEM_PROMPT, json.dumps({"design": design}, ensure_ascii=False)
        )
        ues = parse_ai_result(ues_raw)
        if not isinstance(ues, dict):
            raise ExtractionError("AI 输出格式异常")

        ues = _validate_and_repair(ues, sections, page_map, document_name, analysis_report, design)
        return "deepseek", None, design, ues
    except Exception as exc:  # noqa: BLE001
        note = f"DeepSeek 生成失败，已降级为最小可运行实验：{exc}"
        return "fallback", note, {}, _fallback_ues(document_name, sections)


def _fallback_ues(document_name: str, sections: list) -> dict[str, Any]:
    """降级：最小可运行 UES（明确标注为 AI 推断）。

    evidence 从论文真实章节内容取首句（逐字），保证通过 Schema 校验。
    """
    evidence: list[dict] = []
    for section in sections or []:
        first_line = next(
            (line.strip() for line in section.content.splitlines() if line.strip()), ""
        )
        if first_line:
            evidence.append(
                {"quote": first_line[:300], "page_num": section.page_num, "source": section.title}
            )
            break
    if not evidence:
        # 极端兜底（章节无内容）：仍必须满足 evidence ≥ 1 的 Schema 约束
        evidence.append(
            {"quote": f"《{document_name}》上传文档（降级生成的占位依据）", "page_num": 1, "source": None}
        )
    return UESDocument.model_validate(
        {
            "version": UES_VERSION,
            "type": "experiment_plan",
            "metadata": {
                "name": f"{document_name}（降级生成）",
                "domain": "未识别",
                "description": "DeepSeek 不可用时由规则降级生成的最小可运行实验，仅演示引擎能力",
                "tags": ["fallback"],
                "source_papers": [{"title": document_name}],
            },
            "objective": {
                "statement": "演示实验引擎的基本执行流程",
                "hypotheses": [],
                "success_criteria": ["引擎能够完成单步与连续运行"],
            },
            "evidence": evidence,
            "inputs": [],
            "parameters": [
                {"name": "max_iterations", "param_type": "int", "default": 3, "min": 1, "max": 10, "step": 1,
                 "description": "最大执行轮数"},
            ],
            "computation": [
                {"id": "step_tick", "name": "迭代", "inputs": [], "outputs": ["iteration", "converged"],
                 "logic": "iteration = iteration + 1\nconverged = iteration >= max_iterations",
                 "description": "每轮迭代计数，达到上限收敛"},
            ],
            "state": [
                {"name": "iteration", "initial_value": 0, "description": "当前轮数"},
                {"name": "converged", "initial_value": False, "description": "是否完成"},
            ],
            "visualization": [
                {"id": "viz_iter", "chart_type": "line", "title": "迭代进度",
                 "bindings": {"x": "iteration", "y": "iteration"}, "options": {}},
            ],
            "interactions": [
                {"id": "int_step", "target": "iteration", "interaction_type": "stepper", "label": "单步执行"},
                {"id": "int_reset", "target": "converged", "interaction_type": "button", "label": "重置"},
            ],
            "outputs": [{"name": "iteration", "data_type": "scalar", "format": "value", "description": "当前轮数"}],
            "assumptions": [{"statement": "AI假设：降级生成的最小实验，未结合论文内容", "impact": "仅演示引擎流程"}],
            "tests": [
                {"id": "test_basic", "name": "基本执行", "parameters": {"max_iterations": 3},
                 "expected": {"converged": True, "iteration_eq": 3}, "description": "3 轮后收敛"},
            ],
        }
    ).model_dump()
