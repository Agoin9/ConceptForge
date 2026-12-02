"""组会讲解脚本生成：DeepSeek 主路径 + 模板降级。"""

import json
from typing import Any

from app.services import deepseek
from app.services.concept_extractor import parse_ai_result

SECTION_TITLES = [
    "研究背景",
    "核心问题",
    "方法原理",
    "关键公式",
    "算法步骤",
    "交互实验",
    "实验现象",
    "总结结论",
]

SYSTEM_PROMPT = (
    "你是学术组会讲解专家。基于项目资料（论文章节、知识概念、关联实验），"
    "生成一份用于组会演示的讲解脚本。\n\n"
    "输入包含：章节列表（title、摘要内容）、概念列表（name、definition）、"
    "实验列表（id、name、type、summary）。\n\n"
    "输出 JSON：\n"
    '{"title": "讲解标题", "sections": [{"id": "s1", "title": "章节标题（八选一）", '
    '"content": "讲解内容（Markdown 风格，2-4 段）", '
    '"evidence": [{"quote": "原文逐字摘录", "page_num": 页码, "source": "出处"}], '
    '"experiment_id": 关联实验 id 或 null}], '
    '"discussion": [{"question": "讨论问题", '
    '"category": "方法合理性|参数影响|局限性|改进方向|其他"}]}\n\n'
    "要求：\n"
    "1. sections 依次覆盖八个主题：" + "、".join(SECTION_TITLES) + "，按顺序排列；\n"
    "2. content 面向口头讲解（口语化、有逻辑递进、可分段），关键公式用 Markdown 行内代码；\n"
    "3. evidence 的 quote 必须逐字摘自输入资料，找不到依据的章节可以不带 evidence；\n"
    "4. 「交互实验」章节必须关联一个实验（experiment_id 来自实验列表），"
    "content 说明演示操作步骤；\n"
    "5. discussion 生成 4-6 个讨论问题，覆盖方法合理性、参数影响、局限性、改进方向；\n"
    "6. 只输出 JSON，不要任何解释性文字。"
)


def generate_script(
    sections: list, concepts: list, experiments: list, project_name: str
) -> tuple[str, dict]:
    """生成讲解脚本：优先 DeepSeek，失败降级为模板。返回 (method, script)。"""
    try:
        section_context = json.dumps(
            [{"title": s.title, "type": s.section_type, "content": s.content[:600]} for s in sections[:12]],
            ensure_ascii=False,
        )
        concept_context = json.dumps(
            [{"name": c.name, "definition": (c.definition or "")[:150]} for c in concepts[:30]],
            ensure_ascii=False,
        )
        experiment_context = json.dumps(
            [{"id": e.id, "name": e.name, "type": e.type} for e in experiments[:10]],
            ensure_ascii=False,
        )
        raw = deepseek.chat_json(
            SYSTEM_PROMPT,
            f"【项目】{project_name}\n【章节】\n{section_context}\n【概念】\n{concept_context}\n【实验】\n{experiment_context}",
        )
        script = parse_ai_result(raw)
        if not isinstance(script, dict) or not script.get("sections"):
            raise ValueError("AI 输出缺少 sections")
        return "deepseek", _normalize_script(script, experiments)
    except Exception:  # noqa: BLE001
        return "fallback", _fallback_script(sections, concepts, experiments, project_name)


def _normalize_script(script: dict, experiments: list) -> dict:
    experiment_ids = {e.id for e in experiments}
    sections = []
    for raw in (script.get("sections") or [])[:12]:
        if not isinstance(raw, dict):
            continue
        experiment_id = raw.get("experiment_id")
        if experiment_id not in experiment_ids:
            experiment_id = None
        sections.append(
            {
                "id": str(raw.get("id") or f"s{len(sections) + 1}"),
                "title": str(raw.get("title") or "").strip()[:100],
                "content": str(raw.get("content") or "").strip()[:5000],
                "evidence": [
                    {
                        "quote": str(e.get("quote") or "")[:1000],
                        "page_num": e.get("page_num") if isinstance(e.get("page_num"), int) else None,
                        "source": str(e.get("source") or "")[:200] or None,
                    }
                    for e in (raw.get("evidence") or [])
                    if isinstance(e, dict) and e.get("quote")
                ][:5],
                "experiment_id": experiment_id,
            }
        )
    discussion = [
        {
            "question": str(d.get("question") or "").strip()[:500],
            "category": str(d.get("category") or "其他")[:50],
        }
        for d in (script.get("discussion") or [])
        if isinstance(d, dict) and d.get("question")
    ][:8]
    return {
        "title": str(script.get("title") or "组会讲解").strip()[:200],
        "sections": sections,
        "discussion": discussion,
    }


def _fallback_script(sections: list, concepts: list, experiments: list, project_name: str) -> dict:
    """模板降级：用章节与概念拼装八段式脚本（明确标注为模板生成）。"""

    def section_text(section_type: str, fallback: str) -> str:
        for section in sections:
            if section.section_type == section_type:
                return section.content[:600]
        return fallback

    background = section_text("introduction", "本文围绕相关研究问题展开。")
    abstract = section_text("abstract", "")
    methods = section_text("methods", "论文给出了方法描述。")
    experiments_text = section_text("experiments", "论文给出了实验设置。")
    conclusion = section_text("conclusion", "论文给出了总结。")
    formula_concepts = [c for c in concepts if c.concept_type == "formula"][:5]
    step_concepts = [c for c in concepts if c.concept_type == "algorithm"][:5]
    first_experiment = experiments[0] if experiments else None

    formula_text = "；".join(f"`{c.name}`" for c in formula_concepts) or "（未提取到公式）"
    steps_text = "；".join(f"`{c.name}`" for c in step_concepts) or "（未提取到算法步骤）"
    concept_names = "、".join(c.name for c in concepts[:12]) or "（尚未提取概念）"

    sections_out = [
        {"id": "s1", "title": "研究背景", "content": f"{background}\n\n{abstract}"[:3000], "evidence": [], "experiment_id": None},
        {"id": "s2", "title": "核心问题", "content": f"本文的核心问题围绕以下关键概念展开：{concept_names}。", "evidence": [], "experiment_id": None},
        {"id": "s3", "title": "方法原理", "content": methods[:3000] or "（模板生成：请补充方法原理）", "evidence": [], "experiment_id": None},
        {"id": "s4", "title": "关键公式", "content": f"关键公式：{formula_text}", "evidence": [], "experiment_id": None},
        {"id": "s5", "title": "算法步骤", "content": f"算法步骤：{steps_text}", "evidence": [], "experiment_id": None},
        {
            "id": "s6",
            "title": "交互实验",
            "content": f"建议在演示环节操作实验「{first_experiment.name}」：调整参数观察输出变化。"
            if first_experiment
            else "（尚无实验，先生成交互实验再演示）",
            "evidence": [],
            "experiment_id": first_experiment.id if first_experiment else None,
        },
        {"id": "s7", "title": "实验现象", "content": experiments_text[:2000] or "（模板生成：请运行实验后补充现象）", "evidence": [], "experiment_id": None},
        {"id": "s8", "title": "总结结论", "content": conclusion[:2000] or "（模板生成：请补充结论）", "evidence": [], "experiment_id": None},
    ]
    return {
        "title": f"{project_name} · 组会讲解（模板生成）",
        "sections": sections_out,
        "discussion": [
            {"question": "论文方法在什么条件下可能失效？", "category": "局限性"},
            {"question": "关键参数变化对结果的影响是什么？", "category": "参数影响"},
            {"question": "该方法有哪些可以改进的方向？", "category": "改进方向"},
            {"question": "方法的合理性依据是否充分？", "category": "方法合理性"},
        ],
    }
