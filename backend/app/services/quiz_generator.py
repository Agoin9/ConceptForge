"""测验题目生成：DeepSeek 主路径 + 规则降级。"""

import json
from typing import Any

from app.services import deepseek
from app.services.concept_extractor import parse_ai_result

QUESTION_TYPES = ("single_choice", "multiple_choice", "true_false", "fill_blank", "param_prediction")

SYSTEM_PROMPT = (
    "你是学习评测设计专家。基于论文提取的知识概念与关联实验，为学习者生成测验题。\n\n"
    "输入包含：概念列表（name、concept_type、definition、source_quote、page_num）与"
    "实验列表（id、name、type、summary）。\n\n"
    "生成 5-10 道题，覆盖五种题型：\n"
    "- single_choice 单选题\n- multiple_choice 多选题\n- true_false 判断题\n"
    "- fill_blank 填空题\n- param_prediction 参数预测题（结合实验参数，答案是数值）\n\n"
    "输出 JSON 对象：\n"
    '{"questions": [{"question_type": "...", "content": "题干", '
    '"options": ["A. 选项1", "B. 选项2", ...], '
    '"answer": "标准答案", "explanation": "解析（说明为什么）", '
    '"concept_name": "对应概念名（必须来自概念列表）", '
    '"source_quote": "原文依据（逐字摘自概念来源，可为空字符串）", '
    '"page_num": 页码（可为 null）, "experiment_id": 关联实验 id（可为 null）}]}\n'
    "（注意：顶层必须是对象，题目数组放在 questions 键下）\n\n"
    "答案格式约定：\n"
    "- single_choice：选项字母，如 \"A\"\n"
    "- multiple_choice：字母数组，如 [\"A\", \"C\"]\n"
    "- true_false：\"正确\" 或 \"错误\"\n"
    "- fill_blank：文本（可接受同义答案）\n"
    "- param_prediction：数值字符串，如 \"0.1\"\n\n"
    "要求：题目必须基于概念列表的内容；single/multiple 必须提供 4 个选项；"
    "true_false 的 options 固定为 [\"正确\", \"错误\"]；"
    "每题必须有 explanation；只输出 JSON 数组，不要任何解释性文字。"
)


def _concept_context(concepts: list) -> str:
    return json.dumps(
        [
            {
                "name": c.name,
                "concept_type": c.concept_type,
                "definition": (c.definition or "")[:200],
                "source_quote": (c.source_quote or "")[:300],
                "page_num": c.page_num,
            }
            for c in concepts[:30]
        ],
        ensure_ascii=False,
    )


def _experiment_context(experiments: list) -> str:
    return json.dumps(
        [{"id": e.id, "name": e.name, "type": e.type} for e in experiments[:10]],
        ensure_ascii=False,
    )


def generate_questions(concepts: list, experiments: list) -> tuple[str, str | None, list[dict]]:
    """生成题目：优先 DeepSeek，失败降级。返回 (method, note, questions)。"""
    try:
        raw = deepseek.chat_json(
            SYSTEM_PROMPT,
            f"【概念列表】\n{_concept_context(concepts)}\n\n【实验列表】\n{_experiment_context(experiments)}",
        )
        data = parse_ai_result(raw)
        # 兼容两种情况：{"questions": [...]} 或直接的数组
        items = data.get("questions") if isinstance(data, dict) else data
        if not isinstance(items, list):
            raise ValueError("AI 输出缺少 questions 数组")
        questions = _normalize_questions(items, concepts, experiments)
        if not questions:
            raise ValueError("AI 未生成有效题目")
        return "deepseek", None, questions
    except Exception as exc:  # noqa: BLE001
        note = f"DeepSeek 生成失败，已降级为规则出题：{exc}"
        return "fallback", note, _fallback_questions(concepts, experiments)


def _normalize_questions(raw_items: list, concepts: list, experiments: list) -> list[dict]:
    concept_map = {c.name: c for c in concepts}
    experiment_ids = {e.id for e in experiments}
    questions: list[dict] = []
    for raw in raw_items[:12]:
        if not isinstance(raw, dict):
            continue
        question_type = str(raw.get("question_type") or "").strip()
        if question_type not in QUESTION_TYPES:
            continue
        content = str(raw.get("content") or "").strip()[:2000]
        answer = raw.get("answer")
        if not content or answer is None:
            continue
        # 规范化答案
        if question_type == "multiple_choice":
            if isinstance(answer, list):
                answer = json.dumps([str(a) for a in answer])
            else:
                answer = str(answer)
        elif isinstance(answer, (list, dict)):
            continue
        else:
            answer = str(answer).strip()
        concept_name = str(raw.get("concept_name") or "").strip()
        concept = concept_map.get(concept_name)
        experiment_id = raw.get("experiment_id")
        if experiment_id not in experiment_ids:
            experiment_id = None
        options = raw.get("options")
        if question_type in ("single_choice", "multiple_choice") and not (
            isinstance(options, list) and len(options) >= 2
        ):
            continue
        if question_type == "true_false":
            options = ["正确", "错误"]
        questions.append(
            {
                "question_type": question_type,
                "content": content,
                "options": [str(o) for o in options] if isinstance(options, list) else None,
                "answer": answer,
                "explanation": str(raw.get("explanation") or "").strip()[:2000] or None,
                "concept_id": concept.id if concept else None,
                "experiment_id": experiment_id,
                "source_quote": str(raw.get("source_quote") or "").strip()[:1000] or None,
                "page_num": raw.get("page_num") if isinstance(raw.get("page_num"), int) else None,
            }
        )
    return questions


def _fallback_questions(concepts: list, experiments: list) -> list[dict]:
    """规则降级：基于概念定义生成单选题与判断题。"""
    questions: list[dict] = []
    others = [c for c in concepts if c.definition]
    for concept in concepts[:8]:
        definition = concept.definition or f"与「{concept.name}」相关的知识概念"
        # 单选题：正确项 + 两个其他概念定义作为干扰项
        if len(others) >= 3:
            wrongs = [c.definition for c in others if c.id != concept.id][:3]
            if len(wrongs) >= 2:
                options = [definition] + wrongs[:3]
                import random
                random.shuffle(options)
                letter = "ABCD"[options.index(definition)]
                questions.append(
                    {
                        "question_type": "single_choice",
                        "content": f"下列关于「{concept.name}」的描述，正确的是？",
                        "options": [f"{letter}. {text[:60]}" for letter, text in zip("ABCD", options)],
                        "answer": letter,
                        "explanation": f"「{concept.name}」的定义：{definition}",
                        "concept_id": concept.id,
                        "experiment_id": experiments[0].id if experiments else None,
                        "source_quote": (concept.source_quote or "")[:300] or None,
                        "page_num": concept.page_num,
                    }
                )
                continue
        # 判断题（概念是否属于其类别）
        statements = {
            "problem": "该概念描述的是论文要解决的核心问题",
            "formula": "该概念是一个数学公式",
            "algorithm": "该概念描述的是算法步骤",
            "parameter": "该概念是一个关键参数",
        }
        if concept.concept_type in statements:
            questions.append(
                {
                    "question_type": "true_false",
                    "content": f"判断：「{concept.name}」{statements[concept.concept_type]}。",
                    "options": ["正确", "错误"],
                    "answer": "正确",
                    "explanation": f"概念类别为 {concept.concept_type}，该说法正确",
                    "concept_id": concept.id,
                    "experiment_id": experiments[0].id if experiments else None,
                    "source_quote": (concept.source_quote or "")[:300] or None,
                    "page_num": concept.page_num,
                }
            )
    return questions
