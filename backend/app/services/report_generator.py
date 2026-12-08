"""科研报告生成：真实实验记录（确定性数据）+ DeepSeek 叙述（可降级）。

诚实约束：实验参数、运行结果、验证等级全部来自数据库真实记录；
AI 只负责摘要与结论的叙述，所有叙述必须引用真实数据，不得编造。
"""

import json
from typing import Any

from app.services import deepseek
from app.services.concept_extractor import parse_ai_result

SYSTEM_PROMPT = (
    "你是科研报告撰写专家。用户会提供一份项目的真实实验数据（实验名、"
    "参数配置、运行结果、验证等级、原文依据）。\n\n"
    "请基于这些真实数据撰写报告的两个叙述部分，输出 JSON 对象：\n"
    '{"summary": "研究摘要（3-5 句，概括实验设计与主要发现）", '
    '"conclusions": ["结论要点（每条一句话，必须由数据支撑）"], '
    '"limitations": ["局限性（优先引用假设列表，没有可写 无）"]}\n\n'
    "硬性要求：\n"
    "1. 只能引用输入中出现的真实数据（参数值、收敛轮数、等级等），严禁编造；\n"
    "2. 无法从数据确认的结论一律不写；\n"
    "3. 只输出 JSON，不要任何解释性文字。"
)


def build_report_data(
    project_name: str,
    experiments: list,
    records: list,
    evidence: list,
    assumptions: list,
) -> dict[str, Any]:
    """确定性部分：实验表、运行记录表、原文依据。"""
    experiment_rows = [
        {
            "id": e.id,
            "name": e.name,
            "type": e.type,
            "status": e.status,
        }
        for e in experiments
    ]
    record_rows = [
        {
            "id": r.id,
            "experiment_name": next((e.name for e in experiments if e.id == r.experiment_id), ""),
            "note": r.note,
            "params": r.params,
            "iteration": (r.result or {}).get("iteration"),
            "converged": (r.result or {}).get("converged"),
            "loss_exploded": (r.result or {}).get("loss_exploded"),
            "status": (r.result or {}).get("status"),
            "created_at": str(r.created_at),
        }
        for r in records
    ]
    evidence_rows = [
        {"quote": item.get("quote", ""), "page_num": item.get("page_num")}
        for item in evidence[:10]
    ]
    assumption_rows = [
        {"statement": item.get("statement", ""), "source_type": item.get("source_type", "ai")}
        for item in assumptions[:10]
    ]
    return {
        "title": f"{project_name} · 科研实验报告",
        "experiments": experiment_rows,
        "records": record_rows,
        "evidence": evidence_rows,
        "assumptions": assumption_rows,
    }


def generate_narrative(report_data: dict[str, Any]) -> tuple[str, dict]:
    """DeepSeek 叙述（摘要/结论/局限性），失败降级为模板。返回 (method, narrative)。"""
    records = report_data.get("records") or []
    try:
        raw = deepseek.chat_json(
            SYSTEM_PROMPT, json.dumps(report_data, ensure_ascii=False, default=str)
        )
        narrative = parse_ai_result(raw)
        if not isinstance(narrative, dict):
            raise ValueError("AI 输出格式异常")
        return "deepseek", {
            "summary": str(narrative.get("summary") or "")[:2000],
            "conclusions": [str(c)[:500] for c in (narrative.get("conclusions") or [])[:8]],
            "limitations": [str(l)[:500] for l in (narrative.get("limitations") or [])[:8]],
        }
    except Exception as exc:  # noqa: BLE001
        converged = sum(1 for r in records if r.get("converged"))
        template = {
            "summary": (
                f"本项目共记录 {len(records)} 次实验运行，其中 {converged} 次收敛。"
                "以下结论由真实运行数据归纳（模板降级生成）。"
            ),
            "conclusions": [
                f"共执行 {len(records)} 组实验，收敛 {converged} 组（{round(converged / len(records) * 100) if records else 0}%）",
            ],
            "limitations": [
                f"叙述生成降级为模板（DeepSeek 调用失败：{exc}），请配置 API Key 后重新生成"
            ],
        }
        return "fallback", template


def build_full_report(
    project_name: str,
    experiments: list,
    records: list,
    evidence: list,
    assumptions: list,
) -> tuple[str, dict]:
    """组装完整报告：确定性数据 + AI 叙述。返回 (method, report)。"""
    data = build_report_data(project_name, experiments, records, evidence, assumptions)
    method, narrative = generate_narrative(data)
    data["summary"] = narrative["summary"]
    data["conclusions"] = narrative["conclusions"]
    data["limitations"] = narrative["limitations"]
    return method, data


def report_to_markdown(report: dict[str, Any]) -> str:
    """报告导出为 Markdown。"""
    lines = [f"# {report.get('title', '科研报告')}", ""]
    lines += ["## 研究摘要", "", report.get("summary", ""), ""]
    if report.get("experiments"):
        lines += ["## 实验", "", "| 实验 | 类型 | 状态 |", "| --- | --- | --- |"]
        for e in report["experiments"]:
            lines.append(f"| {e.get('name', '')} | {e.get('type', '')} | {e.get('status', '')} |")
        lines.append("")
    if report.get("records"):
        lines += ["## 运行记录", "", "| 备注 | 实验 | 迭代 | 收敛 | 发散 |", "| --- | --- | --- | --- | --- |"]
        for r in report["records"]:
            lines.append(
                f"| {r.get('note', '')} | {r.get('experiment_name', '')} | {r.get('iteration', '')} "
                f"| {r.get('converged', '')} | {r.get('loss_exploded', '')} |"
            )
        lines.append("")
    lines += ["## 结论", ""]
    for c in report.get("conclusions") or []:
        lines.append(f"- {c}")
    lines += ["", "## 局限性", ""]
    for l in report.get("limitations") or []:
        lines.append(f"- {l}")
    lines += ["", "## 原文依据", ""]
    for e in report.get("evidence") or []:
        page = f"（第 {e.get('page_num')} 页）" if e.get("page_num") else ""
        lines.append(f"> {e.get('quote', '')} {page}")
        lines.append("")
    return "\n".join(lines)
