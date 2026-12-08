"""概念与关系提取：DeepSeek 主路径 + 规则降级。

核心保证：所有入库的提取内容必须能在原文中找到依据（逐字校验），
找不到原文依据的 AI 结果会被丢弃。
"""

import json
import re
from typing import Any

from app.models.document_section import DocumentSection
from app.services import deepseek
from app.services.concept_extractor_fallback import extract_fallback


class ExtractionError(Exception):
    """提取失败（message 为面向用户的错误信息）。"""


CATEGORIES = {"problem", "concept", "formula", "algorithm", "parameter", "io"}
RELATION_TYPES = {"prerequisite", "composition", "step", "related"}
MAX_CONCEPTS = 40
MAX_RELATIONS = 60
MAX_INPUT_CHARS = 12000
MIN_QUOTE_LEN = 10

SYSTEM_PROMPT = (
    "你是一名学术论文知识提取专家。用户会提供论文章节的原文（带有【章节】【第N页】标记）。\n"
    "请提取以下六类知识要素：\n"
    "- problem：论文要解决的核心问题\n"
    "- concept：关键概念与术语\n"
    "- formula：数学公式\n"
    "- algorithm：算法步骤\n"
    "- parameter：关键参数\n"
    "- io：输入输出\n\n"
    "关系类型（relation_type）取值：\n"
    "- prerequisite：前置知识（A 是理解 B 的前提）\n"
    "- composition：组成关系（A 是 B 的组成部分）\n"
    "- step：步骤关系（A 之后执行 B）\n"
    "- related：相关关系\n\n"
    "要求：\n"
    "1. 严格输出 JSON 对象，格式为：\n"
    '{"concepts": [{"name": "概念名", "category": "problem|concept|formula|algorithm|parameter|io", '
    '"definition": "一句话解释", "source_quote": "原文逐字摘录"}], '
    '"relations": [{"source": "概念名", "target": "概念名", '
    '"relation_type": "prerequisite|composition|step|related"}]}\n'
    "2. source_quote 必须逐字摘自用户提供的原文，不要改写、不要翻译；\n"
    "3. 概念名称使用论文原文术语（中文论文用中文、英文论文用英文），数学公式使用原文形式；\n"
    "4. 概念不超过 40 个、关系不超过 60 条，只提取与论文方法相关的高质量内容；\n"
    "5. 只输出 JSON，不要包含任何解释性文字。"
)


def normalize_text(text: str) -> str:
    """把连续空白折叠为单个空格（用于展示的原文片段）。"""
    return re.sub(r"\s+", " ", text).strip()


# 全角 → 半角映射：中文 PDF 提取与 AI 引用常在全角标点上不一致
_FULLWIDTH_MAP = str.maketrans(
    {
        "（": "(", "）": ")", "：": ":", "，": ",", "。": ".", "；": ";",
        "！": "!", "？": "?", "“": '"', "”": '"', "‘": "'", "’": "'",
        "－": "-", "．": ".", "、": ",", "％": "%", "＝": "=",
    }
)


def normalize_strict(text: str) -> str:
    """严格归一化用于匹配：去全部空白 + 全角转半角 + 忽略大小写。"""
    return re.sub(r"\s+", "", text).translate(_FULLWIDTH_MAP).lower()


def select_sections(sections: list[DocumentSection]) -> list[DocumentSection]:
    """优先方法章节，其次实验/结果等非参考文献章节；控制输入总长度。"""
    methods = [s for s in sections if s.section_type == "methods"]
    others = [s for s in sections if s.section_type not in ("methods", "references")]
    selected: list[DocumentSection] = []
    total = 0
    for section in methods + others:
        if selected and total + len(section.content) > MAX_INPUT_CHARS:
            break
        selected.append(section)
        total += len(section.content)
    return selected or sections


def build_marked_input(sections: list[DocumentSection], page_map: dict[int, str]) -> str:
    """构造带页码标记的输入文本（每个章节标注页码范围）。"""
    ordered = sorted(sections, key=lambda s: (s.page_num, s.id))
    last_page = max(page_map) if page_map else 0
    parts: list[str] = []
    for index, section in enumerate(ordered):
        start = section.page_num
        end = ordered[index + 1].page_num - 1 if index + 1 < len(ordered) else last_page
        pages = [page for page in sorted(page_map) if start <= page <= end]
        parts.append(f"【章节：{section.title}｜起始页 {start}】")
        for page in pages:
            text = page_map[page].strip()
            if text:
                parts.append(f"【第{page}页】\n{text}")
    return "\n\n".join(parts)


def parse_ai_result(raw: str) -> dict[str, Any]:
    """解析 AI 返回的 JSON（兼容 ```json 代码块包裹）。"""
    text = raw.strip()
    fence = re.search(r"```(?:json)?\s*(.*?)\s*```", text, re.DOTALL)
    if fence:
        text = fence.group(1).strip()
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ExtractionError(f"AI 返回内容不是合法 JSON：{exc}") from exc
    if not isinstance(data, dict):
        raise ExtractionError("AI 返回格式异常：应为 JSON 对象")
    return data


def locate_quote(
    quote: str, sections: list[DocumentSection], page_map: dict[int, str]
) -> tuple[str, int | None, int | None] | None:
    """在原文中定位引用，返回 (逐字片段, 页码, 章节 id)。找不到返回 None。

    匹配策略（对中文 PDF 与 AI 引用漂移鲁棒）：
    1. 严格归一化（去空白/全角转半角/忽略大小写）后整体包含匹配；
    2. 整体匹配失败时，尝试 quote 的 20 字符切片做部分匹配，
       返回原文中真实存在的片段（保证证据逐字可溯源）。
    """
    q = normalize_strict(quote)
    if len(q) < MIN_QUOTE_LEN:
        return None

    def _find_page(snippet_strict: str) -> int | None:
        return next(
            (p for p in sorted(page_map) if snippet_strict in normalize_strict(page_map[p])),
            None,
        )

    for section in sections:
        strict_content = normalize_strict(section.content)
        if q in strict_content:
            return normalize_text(quote), _find_page(q) or section.page_num, section.id

    # 部分匹配兜底：AI 可能在引用前后拼接了额外文字
    if len(q) >= 30:
        for start in range(0, len(q) - 19, 10):
            snippet = q[start : start + 20]
            for section in sections:
                if snippet in normalize_strict(section.content):
                    return snippet, _find_page(snippet) or section.page_num, section.id

    for page in sorted(page_map):
        if q in normalize_strict(page_map[page]):
            return normalize_text(quote), page, None
    return None


def normalize_items(
    raw_items: list[Any],
    sections: list[DocumentSection],
    page_map: dict[int, str],
) -> list[dict]:
    """校验并规范化概念：原文找不到依据的条目直接丢弃。"""
    seen: dict[str, dict] = {}
    for raw in raw_items[:MAX_CONCEPTS]:
        if not isinstance(raw, dict):
            continue
        name = str(raw.get("name") or "").strip()[:200]
        category = str(raw.get("category") or "").strip().lower()
        if category not in CATEGORIES:
            category = "concept"
        definition = str(raw.get("definition") or "").strip()[:500]
        quote = str(raw.get("source_quote") or "").strip()[:1000]
        if not name or not quote:
            continue
        located = locate_quote(quote, sections, page_map)
        if located is None:
            continue  # 原文找不到依据 → 丢弃，保证所有内容可溯源
        verbatim, page_num, section_id = located
        item = {
            "name": name,
            "category": category,
            "definition": definition or None,
            "source_quote": verbatim,
            "page_num": page_num,
            "source_section_id": section_id,
        }
        seen.setdefault(name.lower(), item)
    return list(seen.values())


def normalize_relations(raw_rels: list[Any], items: list[dict]) -> list[dict]:
    """校验关系：两端必须是已入库的概念名，未知类型归为 related。"""
    name_index = {item["name"].lower(): item["name"] for item in items}
    seen: set[tuple[str, str, str]] = set()
    result: list[dict] = []
    for raw in raw_rels[: MAX_RELATIONS * 2]:
        if not isinstance(raw, dict):
            continue
        source = name_index.get(str(raw.get("source") or "").strip().lower())
        target = name_index.get(str(raw.get("target") or "").strip().lower())
        relation_type = str(raw.get("relation_type") or "").strip().lower()
        if relation_type not in RELATION_TYPES:
            relation_type = "related"
        if not source or not target or source == target:
            continue
        key = (source, target, relation_type)
        if key in seen:
            continue
        seen.add(key)
        result.append({"source": source, "target": target, "relation_type": relation_type})
        if len(result) >= MAX_RELATIONS:
            break
    return result


def _extract_via_deepseek(
    sections: list[DocumentSection], page_map: dict[int, str]
) -> tuple[list[dict], list[dict]]:
    input_text = build_marked_input(sections, page_map)
    raw = deepseek.chat_json(SYSTEM_PROMPT, input_text)
    data = parse_ai_result(raw)
    items = normalize_items(data.get("concepts") or [], sections, page_map)
    relations = normalize_relations(data.get("relations") or [], items)
    return items, relations


def extract_concepts(
    sections: list[DocumentSection], page_map: dict[int, str]
) -> tuple[str, str | None, list[dict], list[dict]]:
    """提取入口：优先 DeepSeek，失败时降级为规则提取。

    返回 (method, error_note, concepts, relations)。
    """
    try:
        items, relations = _extract_via_deepseek(sections, page_map)
        if not items:
            raise ExtractionError("AI 未提取到任何有效概念")
        return "deepseek", None, items, relations
    except Exception as exc:  # noqa: BLE001
        note = f"DeepSeek 调用失败，已降级为规则提取：{exc}"
        items, relations = extract_fallback(sections, page_map)
        if not items:
            raise ExtractionError(note) from exc
        return "fallback", note, items, relations
