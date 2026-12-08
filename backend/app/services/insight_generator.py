"""AI 创新点探索：基于真实概念/证据/实验生成局限性、改进假设与建议实验。

诚实约束：局限性必须能在概念或假设中找到依据；改进假设标注 AI 推断；
建议实验只引用已存在的实验参数名，不编造论文数据。
"""

import json
from typing import Any

from app.services import deepseek
from app.services.concept_extractor import parse_ai_result

SYSTEM_PROMPT = (
    "你是科研创新分析专家。用户会提供项目的真实数据：概念列表（含类别与定义）、"
    "实验假设列表、实验列表（名称/类型/验证等级）与参数。\n\n"
    "请输出 JSON 对象：\n"
    '{"limitations": [{"statement": "局限性描述", "basis": "依据（引用概念名或假设原文）"}], '
    '"hypotheses": [{"statement": "改进假设（可验证）", "rationale": "提出理由", '
    '"expected_effect": "预期效果"}], '
    '"suggested_experiments": [{"title": "建议实验名", "description": "实验设计", '
    '"param_changes": {"参数名": "建议值"}, "based_on_experiment": "参考实验名"}]}\n\n'
    "硬性要求：\n"
    "1. limitations 的 basis 必须引用输入中真实存在的概念名或假设原文，不得编造；\n"
    "2. hypotheses 全部标注为 AI 推断性质（在 statement 开头写「AI假设：」）；\n"
    "3. suggested_experiments 的 param_changes 只允许使用输入实验中出现过的参数名；\n"
    "4. 只输出 JSON，不要任何解释性文字。"
)


def generate_insights(
    concepts: list, assumptions: list, experiments: list, ues_list: list
) -> tuple[str, dict]:
    """生成创新点探索结果。返回 (method, result)。"""
    concept_context = [
        {"name": c.name, "concept_type": c.concept_type, "definition": (c.definition or "")[:150]}
        for c in concepts[:30]
    ]
    assumption_context = [a.get("statement", "")[:200] for a in assumptions[:10]]
    experiment_context = [
        {"name": e.name, "type": e.type, "status": e.status} for e in experiments[:10]
    ]
    param_names = sorted(
        {p["name"] for ues in ues_list for p in ues.get("parameters", []) if ues}
    )
    context = {
        "concepts": concept_context,
        "assumptions": assumption_context,
        "experiments": experiment_context,
        "available_params": param_names,
    }
    try:
        raw = deepseek.chat_json(SYSTEM_PROMPT, json.dumps(context, ensure_ascii=False))
        result = parse_ai_result(raw)
        if not isinstance(result, dict):
            raise ValueError("AI 输出格式异常")
        # 过滤 param_changes 中的未知名参数
        for item in result.get("suggested_experiments") or []:
            if isinstance(item, dict) and isinstance(item.get("param_changes"), dict):
                item["param_changes"] = {
                    k: v for k, v in item["param_changes"].items() if k in param_names
                }
        return "deepseek", {
            "limitations": [l for l in (result.get("limitations") or []) if isinstance(l, dict)][:6],
            "hypotheses": [h for h in (result.get("hypotheses") or []) if isinstance(h, dict)][:6],
            "suggested_experiments": [
                s for s in (result.get("suggested_experiments") or []) if isinstance(s, dict)
            ][:6],
        }
    except Exception as exc:  # noqa: BLE001
        template = {
            "limitations": [
                {"statement": a.get("statement", "")[:300], "basis": "实验假设（AI推断）"}
                for a in assumptions[:4]
            ],
            "hypotheses": [
                {
                    "statement": f"AI假设：调整「{c.name}」相关参数并观察结果变化",
                    "rationale": f"围绕概念「{c.name}」（{c.concept_type}）提出参数敏感性假设",
                    "expected_effect": "预期结果随参数变化呈可观测趋势",
                }
                for c in concepts[:3]
            ],
            "suggested_experiments": [
                {
                    "title": "参数敏感性对比实验",
                    "description": "改变关键参数取值，保存多组运行记录并对比（模板降级生成）",
                    "param_changes": {},
                    "based_on_experiment": experiments[0].name if experiments else None,
                }
            ],
        }
        note = f"DeepSeek 调用失败，已降级为模板：{exc}"
        template["_note"] = note
        return "fallback", template
