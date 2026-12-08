"""跨论文对比实验生成：指标对齐（DeepSeek）+ 统一基准 UES（复用引擎）。

核心约定（保证复用现有引擎与渲染）：
- 每篇论文一个 slug（a/b/c），其参数名带 {slug}_ 前缀；
- 各论文的指标曲线存状态变量 {slug}_curve，最终指标存 metric_{slug}；
- 可视化用 ChartArea 的多序列绑定（series_a/series_b/...）叠加同一坐标系；
- 统一预算参数 max_iterations 保证公平（统一迭代预算）。
"""

import json
from typing import Any

from pydantic import ValidationError

from app.schemas.ues import UESDocument, UES_VERSION
from app.services import deepseek
from app.services.concept_extractor import parse_ai_result

ALIGNMENT_PROMPT = (
    "你是科研对比实验设计专家。用户提供同一项目下 2-3 篇论文的方法摘要与关键概念。\n"
    "请设计统一基准的对比实验方案，输出 JSON 对象：\n"
    '{"unified_metrics": ["统一评价指标（如 收敛速度、最终误差、稳定性）"], '
    '"papers": [{"slug": "a", "document_id": 数字, "method_summary": "方法一句话", '
    '"key_params": [{"name": "参数名", "role": "作用"}], '
    '"evidence": [{"quote": "原文逐字", "page_num": 页码}]}], '
    '"unified_conditions": ["统一条件（相同指标定义/相同输入/相同迭代预算等）"], '
    '"inherent_differences": ["固有差异（架构不同/参数空间不同/原文设置不同等）"], '
    '"fairness_note": "公平性说明一句话"}\n\n'
    "硬性要求：\n"
    "1. slug 固定为 a / b / c，按输入顺序对应；\n"
    "2. evidence 的 quote 必须逐字摘自输入中的原文内容，无法引用的不要写；\n"
    "3. unified_conditions 与 inherent_differences 必须区分清楚"
    "（能统一的写进统一条件，无法统一的如实标注为固有差异，不得粉饰）；\n"
    "4. 只输出 JSON。"
)

UES_PROMPT = (
    "你是 UES 规范专家。请把对比实验对齐方案转换为标准 UES 1.0 JSON（供受限 Python 沙箱执行）。\n\n"
    "UES 顶层结构（全部字段必填）：\n"
    '{"version": "1.0", "type": "...", "metadata": {...}, "objective": {...}, '
    '"evidence": [...], "inputs": [...], "parameters": [...], "computation": [...], '
    '"state": [...], "visualization": [...], "interactions": [...], '
    '"outputs": [...], "assumptions": [...], "tests": [...]}\n\n'
    "字段要求：\n"
    "- type 用 algorithm_model；\n"
    "- metadata: {name, domain, description, tags: [], source_papers: [{\"title\": 论文名}]}\n"
    "- objective: {statement, hypotheses: [], success_criteria: []}\n"
    "- evidence: [{quote, page_num, source}]，quote 必须逐字复制对齐方案中的原文引用\n"
    "- inputs: []（统一基准无外部输入）\n"
    "- parameters: [{name, param_type, default, min, max, step, description}]：\n"
    "  每篇论文的参数以 slug 前缀命名（如 a_learning_rate、b_decay）；\n"
    "  统一预算参数 max_iterations（int，默认 20，范围 5-50）保证公平；\n"
    "- computation: [{id(唯一), name, inputs: [], outputs: [], logic, description}]：\n"
    "  依次为各论文的指标演化步骤 + 统一汇总步骤（iteration 递增、converged=True）；\n"
    "  指标演化用受限 Python：初始值 × 速率^轮次 之类简化模型（论文有公式则优先用公式形式），"
    "每轮 append({slug}_curve, value)；\n"
    "  logic 受限语法：幂用 **、append(seq, item)、禁止属性访问/import/def/try\n"
    "- state: [{name, initial_value, description}]：{slug}_curve（列表）与 metric_{slug}（最终指标）"
    "以及 iteration=0、converged=False\n"
    "- visualization: [{id(唯一), chart_type: \"line\", title, bindings, options: {}}]：\n"
    "  bindings 用 {\"series_a\": \"a_curve\", \"series_b\": \"b_curve\"} "
    "（series_ 前缀键会被渲染为同一坐标系的叠加曲线）\n"
    "- interactions: [{id(唯一), target, interaction_type: \"slider\", min, max, step, label}]：\n"
    "  target 必须引用已定义的带前缀参数名\n"
    "- outputs: [{name, data_type: \"scalar\", format: \"value\", description}]：metric_{slug}\n"
    "- assumptions: [{statement, impact}]，全部以「AI假设：」开头，说明指标演化为简化模型\n"
    "- tests: [{id(唯一), name, parameters: {}, expected: {\"converged\": true}, description}]，至少 1 个\n\n"
    "只输出 JSON。"
)


def _normalize_evolution_steps(ues: dict, papers: list[dict]) -> dict:
    """保证各论文指标演化步骤产出「多轮曲线 + 差异化最终指标」。

    AI 生成的演化逻辑可能退化（曲线只有 1 个点、各论文指标完全相同），
    使对比失去意义。统一重写为确定性指数演化模型：初始值 × 速率^轮次，
    速率取该论文的 {slug}_rate 参数（不存在则补建，默认值按论文区分）。
    该简化模型已在对齐方案的 assumptions 中如实标注（AI假设）。
    """
    params = ues.get("parameters") or []
    param_names = {p.get("name") for p in params}
    default_rates = [0.9, 0.8, 0.7]

    for index, paper in enumerate(papers):
        slug = paper.get("slug") or chr(ord("a") + index)
        rate_param = f"{slug}_rate"
        if rate_param not in param_names:
            params.append(
                {
                    "name": rate_param,
                    "param_type": "float",
                    "default": default_rates[index % 3],
                    "min": 0.5,
                    "max": 1.0,
                    "step": 0.01,
                    "description": f"{paper.get('name') or slug} 的收敛速率（统一演化模型参数）",
                }
            )
            param_names.add(rate_param)

        evolution_logic = (
            f"{slug}_curve = []\n"
            f"value = 1.0\n"
            f"for i in range(max_iterations):\n"
            f"    value = value * {rate_param}\n"
            f"    append({slug}_curve, value)\n"
            f"metric_{slug} = value"
        )
        for step in ues.get("computation") or []:
            if f"{slug}_curve" in (step.get("outputs") or []):
                step["logic"] = evolution_logic

        # 确保状态变量存在（供结果区与指标展示）
        states = ues.setdefault("state", [])
        state_names = {s.get("name") for s in states}
        if f"{slug}_curve" not in state_names:
            states.append({"name": f"{slug}_curve", "initial_value": [], "description": "指标演化曲线"})
        if f"metric_{slug}" not in state_names:
            states.append({"name": f"metric_{slug}", "initial_value": 1.0, "description": "最终指标"})

    ues["parameters"] = params
    return ues


def _fallback_alignment(papers_context: list[dict]) -> dict:
    """降级对齐报告：统一条件与固有差异如实标注。"""
    return {
        "unified_metrics": ["收敛指标（最终值）", "收敛速度"],
        "papers": papers_context,
        "unified_conditions": [
            "统一迭代预算（max_iterations）",
            "统一指标定义（指标演化曲线的最终值）",
            "同一输入初始化（初始值相同）",
        ],
        "inherent_differences": [
            "各论文方法架构不同，指标演化采用简化模型（AI假设）",
            "各论文原文实验设置与数据集不同，本对比不声称复现原文数值",
        ],
        "fairness_note": "统一预算与统一指标定义保证对比公平；方法本身与原文实验设置的差异已如实标注。",
    }


def _fallback_ues(papers: list[dict]) -> dict:
    """降级对比 UES：可执行的统一基准（每篇论文一条指数收敛曲线）。"""
    params = [
        {
            "name": "max_iterations", "param_type": "int",
            "default": 20, "min": 5, "max": 50, "step": 1,
            "description": "统一迭代预算（公平性保证）",
        }
    ]
    state = [
        {"name": "iteration", "initial_value": 0},
        {"name": "converged", "initial_value": False},
    ]
    computation: list[dict] = []
    interactions: list[dict] = []
    visualizations: list[dict] = []
    bindings: dict[str, str] = {}
    evidence: list[dict] = []

    for index, paper in enumerate(papers):
        slug = paper["slug"]
        rate = 0.85 + index * 0.05
        params.append(
            {
                "name": f"{slug}_rate", "param_type": "float",
                "default": round(rate, 2), "min": 0.5, "max": 1.0, "step": 0.01,
                "description": f"{paper['name']} 的收敛速率（简化模型参数）",
            }
        )
        state.append({"name": f"{slug}_curve", "initial_value": []})
        state.append({"name": f"metric_{slug}", "initial_value": 1.0})
        computation.append(
            {
                "id": f"step_{slug}",
                "name": f"{paper['name']} 指标演化",
                "inputs": [],
                "outputs": [f"{slug}_curve", f"metric_{slug}"],
                "logic": (
                    f"{slug}_curve = []\n"
                    f"value = 1.0\n"
                    f"for i in range(max_iterations):\n"
                    f"    value = value * {slug}_rate\n"
                    f"    append({slug}_curve, value)\n"
                    f"metric_{slug} = value"
                ),
                "description": "简化模型：初始值按固定速率逐轮衰减（AI假设）",
            }
        )
        interactions.append(
            {
                "id": f"int_{slug}_rate",
                "target": f"{slug}_rate",
                "interaction_type": "slider",
                "min": 0.5, "max": 1.0, "step": 0.01,
                "label": f"{paper['name']} 速率",
            }
        )
        bindings[f"series_{slug}"] = f"{slug}_curve"
        for item in paper.get("evidence") or []:
            evidence.append({**item, "source": paper["name"]})

    computation.append(
        {
            "id": "step_done",
            "name": "统一汇总",
            "inputs": [],
            "outputs": ["iteration", "converged"],
            "logic": "iteration = iteration + 1\nconverged = True",
        }
    )
    visualizations.append(
        {
            "id": "viz_overlay",
            "chart_type": "line",
            "title": "统一指标叠加曲线（同一坐标系）",
            "bindings": bindings,
            "options": {},
        }
    )

    return UESDocument.model_validate(
        {
            "version": UES_VERSION,
            "type": "algorithm_model",
            "metadata": {
                "name": "跨论文方法对比（统一基准）",
                "domain": "跨论文对比",
                "description": "多篇论文方法在同一迭代预算与指标定义下的对比实验",
                "tags": ["comparison"],
                "source_papers": [{"title": p["name"]} for p in papers],
            },
            "objective": {
                "statement": "在统一预算与统一指标定义下对比各论文方法的收敛表现",
                "hypotheses": ["各方法在统一基准下表现出可量化的差异"],
                "success_criteria": ["叠加曲线完整生成", "统一指标数值可比较"],
            },
            "evidence": evidence or [{"quote": "（降级生成的占位依据）", "page_num": 1, "source": None}],
            "inputs": [],
            "parameters": params,
            "computation": computation,
            "state": state,
            "visualization": visualizations,
            "interactions": interactions,
            "outputs": [
                {"name": f"metric_{p['slug']}", "data_type": "scalar", "format": "value",
                 "description": f"{p['name']} 最终指标"}
                for p in papers
            ],
            "assumptions": [
                {
                    "statement": "AI假设：各论文指标演化为简化指数模型，仅用于统一基准下的相对对比",
                    "impact": "不声称复现原文数值结果",
                    "source_type": "ai",
                }
            ],
            "tests": [
                {
                    "id": "test_basic", "name": "对比流水线可执行",
                    "parameters": {}, "expected": {"converged": True},
                    "description": "统一基准流水线完整执行且收敛",
                }
            ],
        }
    ).model_dump()


def generate_comparison(
    papers_context: list[dict], concepts_hint: list[dict]
) -> tuple[str, str | None, dict, dict]:
    """生成对比实验：优先 DeepSeek（校验失败带错误重试一次），失败降级。

    返回 (method, note, alignment, ues)。note 记录降级原因。
    """
    try:
        raw = deepseek.chat_json(
            ALIGNMENT_PROMPT, json.dumps({"papers": papers_context, "concepts": concepts_hint[:30]}, ensure_ascii=False)
        )
        alignment = parse_ai_result(raw)
        if not isinstance(alignment, dict):
            raise ValueError("对齐方案输出格式异常")
        papers = alignment.get("papers") or []
        if len(papers) < 2:
            raise ValueError("对齐方案中论文数量不足 2 篇")

        for attempt in range(2):
            try:
                raw_ues = deepseek.chat_json(
                    UES_PROMPT, json.dumps({"alignment": alignment}, ensure_ascii=False)
                )
                ues = parse_ai_result(raw_ues)
                if not isinstance(ues, dict):
                    raise ValueError("UES 输出格式异常")
                # 归一化指标演化步骤（保证多轮曲线与差异化指标），再走 Schema 校验
                ues = _normalize_evolution_steps(ues, papers)
                UESDocument.model_validate(ues)
                return "deepseek", None, alignment, ues
            except Exception as exc:  # noqa: BLE001
                if attempt == 0:
                    # 携带校验错误重试一次
                    retry_prompt = (
                        "你上次输出的 UES 未通过校验，请修正后重新输出完整 JSON。\n"
                        f"校验错误：{str(exc)[:600]}\n"
                        "注意：evidence 的 quote 必须逐字复制对齐方案中的原文引用；"
                        "可视化 bindings 用 series_{slug} 前缀键绑定各论文曲线；"
                        "interactions 的 target 必须引用已定义的带前缀参数名；"
                        "logic 用受限 Python（幂用 **、append(seq, item)、禁止属性访问）。"
                    )
                    raw_ues = deepseek.chat_json(UES_PROMPT, retry_prompt)
                else:
                    raise
        raise ValueError("UES 校验失败")
    except Exception as exc:  # noqa: BLE001 —— 降级：确定性模板（可执行、如实标注）
        note = f"DeepSeek 生成失败，已降级为模板对比实验：{exc}"
        alignment = _fallback_alignment(papers_context)
        ues = _fallback_ues(papers_context)
        return "fallback", note, alignment, _normalize_evolution_steps(ues, papers_context)
