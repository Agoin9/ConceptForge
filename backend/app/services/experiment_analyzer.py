"""实验类型识别与可生成性分析：DeepSeek 主路径 + 规则降级。

复用概念提取的输入构造与溯源校验（build_marked_input / locate_quote），
保证分析结论同样满足「所有 AI 内容必须标注来源段落」的要求。
"""

from typing import Any

from app.models.document_section import DocumentSection
from app.schemas.experiment_analysis import ExperimentAnalysisReport
from app.schemas.ues import ExperimentType
from app.services import deepseek
from app.services.concept_extractor import (
    build_marked_input,
    locate_quote,
    parse_ai_result,
)
from app.services.concept_extractor_fallback import (
    FORMULA_PATTERN,
    MATH_CHARS,
    MATHISH_LINE,
    PARAM_KEYWORDS,
    _find_page,
)


class AnalysisError(Exception):
    """分析失败（message 为面向用户的错误信息）。"""


SYSTEM_PROMPT = (
    "你是一名学术论文实验设计可行性分析专家。用户会提供论文的方法相关章节原文"
    "（带有【章节】【第N页】标记）。\n\n"
    "请判断：这篇论文能否被改造成 ConceptForge 平台上的交互式实验，"
    "并输出结构化 JSON 报告。\n\n"
    "字段说明：\n"
    "- experiment_type：实验类型五选一（UES 规范）：\n"
    "  algorithm_model（算法模型）/ math_simulation（数学模拟）/ data_analysis（数据分析）/ "
    "process_mechanism（流程机制）/ experiment_plan（实验方案）\n"
    "- feasibility_score：可行性评分 0-100。评分依据：有明确方法 +20，有可操作变量 +20，"
    "有可计算公式 +20，数据集已明确或不需要 +20，实验目标清晰 +20；"
    "存在阻断性缺失（如核心数据集完全未说明、公式缺失）适当扣分。\n"
    "- has_clear_method：论文是否有明确的方法描述\n"
    "- has_manipulable_variables：是否有可操作的变量（可调参数、可选输入等）\n"
    "- has_computable_formulas：是否有可直接计算的公式\n"
    "- requires_external_dataset：是否需要外部数据集\n"
    "- dataset_description：所需数据集的说明（不需要时输出空字符串 \"\"）\n"
    "- missing_parameters：缺失的关键参数列表（没有则为空数组）\n"
    "- core_formulas：论文中的可计算公式（原文形式，LaTeX 或原样文本）\n"
    "- manipulable_variables：可操作的变量名列表\n"
    "- simplified：是否建议生成「简化原理实验」（true/false）。当关键条件缺失"
    "（如缺数据集、缺参数取值）但方法原理清晰时置为 true，表示可先生成只演示原理的简化实验。\n"
    "- simplification_note：简化说明（simplified 为 true 时必填：说明缺失哪些条件、"
    "简化实验如何设计、与完整实验的差异；否则输出空字符串）\n"
    "- suggested_title：建议的实验标题\n"
    "- suggested_summary：建议实验的一句话概述\n"
    "- questions_for_user：需要用户补充的信息列表（如数据集名称、参数取值来源论文等；"
    "没有则为空数组）\n"
    "- evidence：支撑以上判断的原文证据列表，每项含 quote（逐字摘录原文）与 page_num（页码）\n\n"
    "要求：\n"
    "1. 严格输出 JSON 对象，不要包含任何解释性文字；\n"
    "2. evidence 中的 quote 必须逐字摘自用户提供的原文（含【第N页】标记），不得改写；\n"
    "3. 所有判断必须有原文依据，无法从原文确认的项按缺失处理；\n"
    "4. 输出使用中文或英文均可，术语优先使用原文语言。"
)


def _as_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        return value.strip().lower() in ("true", "1", "yes", "是")
    return bool(value)


def _as_str(value: Any, limit: int = 2000) -> str:
    return str(value or "").strip()[:limit]


def _str_list(value: Any, limit: int = 20, max_len: int = 200) -> list[str]:
    result: list[str] = []
    for item in value or []:
        if isinstance(item, str) and item.strip():
            result.append(item.strip()[:max_len])
            if len(result) >= limit:
                break
    return result


def _clamp_score(value: Any, default: int = 60) -> int:
    try:
        score = int(value)
    except (TypeError, ValueError):
        return default
    return max(0, min(100, score))


def normalize_report(data: dict, sections: list[DocumentSection], page_map: dict[int, str]) -> dict:
    """规范化 AI 报告：类型枚举、评分钳制、证据逐字溯源校验、低分强制简化标注。"""
    experiment_type = _as_str(data.get("experiment_type"), 50).lower()
    valid_types = {t.value for t in ExperimentType}
    if experiment_type not in valid_types:
        experiment_type = ExperimentType.EXPERIMENT_PLAN.value

    # 证据溯源：原文找不到依据的引用直接丢弃
    evidence: list[dict] = []
    for raw in data.get("evidence") or []:
        if not isinstance(raw, dict):
            continue
        quote = _as_str(raw.get("quote"), 1000)
        if not quote:
            continue
        located = locate_quote(quote, sections, page_map)
        if located is None:
            continue
        verbatim, page, section_id = located
        source = next((s.title for s in sections if s.id == section_id), None)
        evidence.append({"quote": verbatim, "page_num": page or 1, "source": source})
    if not evidence:
        raise AnalysisError("AI 报告没有提供可溯源的原文证据")

    simplified = _as_bool(data.get("simplified"))
    score = _clamp_score(data.get("feasibility_score"))

    report = {
        "summary": _as_str(data.get("summary"), 2000) or "（AI 未提供总体结论）",
        "experiment_type": experiment_type,
        "feasibility_score": score,
        "has_clear_method": _as_bool(data.get("has_clear_method")),
        "has_manipulable_variables": _as_bool(data.get("has_manipulable_variables")),
        "has_computable_formulas": _as_bool(data.get("has_computable_formulas")),
        "requires_external_dataset": _as_bool(data.get("requires_external_dataset")),
        "dataset_description": _as_str(data.get("dataset_description"), 1000) or None,
        "missing_parameters": _str_list(data.get("missing_parameters")),
        "core_formulas": _str_list(data.get("core_formulas"), max_len=500),
        "manipulable_variables": _str_list(data.get("manipulable_variables")),
        "simplified": simplified,
        "simplification_note": _as_str(data.get("simplification_note"), 2000) or None,
        "suggested_title": _as_str(data.get("suggested_title"), 200) or None,
        "suggested_summary": _as_str(data.get("suggested_summary"), 2000) or None,
        "questions_for_user": _str_list(data.get("questions_for_user")),
        "evidence": evidence,
    }

    # 一致性规则：评分过低或条件明显不足 → 强制标记为简化原理实验
    if not report["simplified"] and (
        score < 60 or not report["has_clear_method"] or not report["has_computable_formulas"]
    ):
        report["simplified"] = True
        note = f"可行性评分 {score} 分，条件不完整，建议先生成简化原理实验"
        report["simplification_note"] = note

    if report["simplified"] and not report["simplification_note"]:
        report["simplification_note"] = "缺少完整条件，建议生成简化原理实验"

    # Pydantic 二次校验，保证报告结构合法
    return ExperimentAnalysisReport.model_validate(report).model_dump()


def analyze_fallback(sections: list[DocumentSection], page_map: dict[int, str]) -> dict:
    """规则降级分析：基于章节结构、公式与参数线索的启发式评估。"""
    methods = [s for s in sections if s.section_type == "methods"]
    lines: list[str] = []
    for section in sections:
        lines.extend(
            line.strip() for line in section.content.splitlines() if line.strip()
        )

    formulas = [
        line for line in lines
        if len(line) <= 200
        and (FORMULA_PATTERN.search(line) or (MATHISH_LINE.match(line) and MATH_CHARS.search(line)))
    ][:10]
    params = [
        line for line in lines
        if len(line) <= 200 and "=" in line
        and any(keyword in line.lower() for keyword in PARAM_KEYWORDS)
    ][:10]
    dataset_keywords = (
        "dataset", "benchmark", "数据集", "语料", "corpus",
        "imagenet", "cifar", "mnist",
    )
    dataset_lines = [
        line for line in lines
        if any(keyword in line.lower() for keyword in dataset_keywords)
    ][:5]

    has_clear_method = bool(methods)
    has_formulas = bool(formulas)
    has_params = bool(params)
    requires_dataset = bool(dataset_lines)

    score = 35
    if has_clear_method:
        score += 15
    if has_formulas:
        score += 20
    if has_params:
        score += 10
    if requires_dataset:
        score -= 10
    score = max(10, min(100, score))

    if has_formulas:
        experiment_type = ExperimentType.ALGORITHM_MODEL.value
    elif has_clear_method:
        experiment_type = ExperimentType.MATH_SIMULATION.value
    else:
        experiment_type = ExperimentType.EXPERIMENT_PLAN.value

    evidence_sources = methods[:2] if methods else sections[:2]
    evidence: list[dict] = []
    for section in evidence_sources:
        section_lines = [l.strip() for l in section.content.splitlines() if l.strip()]
        if section_lines:
            first = section_lines[0][:300]
            evidence.append(
                {
                    "quote": first,
                    "page_num": _find_page(first, page_map) or section.page_num,
                    "source": section.title,
                }
            )

    report = {
        "summary": "规则降级分析：基于章节结构、公式与参数线索的启发式评估",
        "experiment_type": experiment_type,
        "feasibility_score": score,
        "has_clear_method": has_clear_method,
        "has_manipulable_variables": has_params,
        "has_computable_formulas": has_formulas,
        "requires_external_dataset": requires_dataset,
        "dataset_description": dataset_lines[0][:200] if dataset_lines else None,
        "missing_parameters": [],
        "core_formulas": formulas[:10],
        "manipulable_variables": [],
        "simplified": True,
        "simplification_note": None,
        "suggested_title": None,
        "suggested_summary": None,
        "questions_for_user": ["请确认实验所需的输入数据与关键参数取值来源"],
        "evidence": evidence,
    }
    return ExperimentAnalysisReport.model_validate(report).model_dump()


def extract_analysis(
    sections: list[DocumentSection], page_map: dict[int, str]
) -> tuple[str, str | None, dict]:
    """分析入口：优先 DeepSeek，失败时降级为规则分析。

    返回 (method, error_note, report_dict)。
    """
    try:
        input_text = build_marked_input(sections, page_map)
        raw = deepseek.chat_json(SYSTEM_PROMPT, input_text)
        report = normalize_report(parse_ai_result(raw), sections, page_map)
        return "deepseek", None, report
    except Exception as exc:  # noqa: BLE001
        note = f"DeepSeek 调用失败，已降级为规则分析：{exc}；建议生成简化原理实验"
        report = analyze_fallback(sections, page_map)
        report["simplification_note"] = note
        return "fallback", note, report
