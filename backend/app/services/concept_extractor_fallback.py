"""规则降级提取：DeepSeek 不可用时的启发式概念提取。

提取的引用均为原文逐字内容，满足「内容可溯源」要求。
"""

import re

FORMULA_PATTERN = re.compile(
    r"\$[^$]{2,}\$|\\frac|\\sum|\\int|\\sqrt|\\mathbb|\\alpha|\\beta|\\theta|\\lambda|\\mu|\\sigma"
)
MATHISH_LINE = re.compile(r"^[^。.]{0,150}[=≈≤≥≠][^。.]{0,150}$")
MATH_CHARS = re.compile(r"[\dαβγδεζηθλμπσφψω∑∏∫√∞≈≠≤≥±×÷→∇∂]")
STEP_LINE = re.compile(r"^\s*(?:\d{1,2}|[一二三四五六七八九十]{1,3})[\.、）\):：]\s*\S")
PARAM_KEYWORDS = (
    "参数", "超参", "学习率", "批次", "维度", "阈值", "权重", "温度", "epoch",
    "learning rate", "batch size", "hidden", "dimension", "threshold", "weight", "dropout",
)
IO_PATTERN = re.compile(r"输入|输出|input|output", re.IGNORECASE)

MAX_FORMULAS = 15
MAX_PARAMS = 10
MAX_IO = 8


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _find_page(quote: str, page_map: dict[int, str]) -> int | None:
    q = _normalize(quote)
    if not q:
        return None
    for page in sorted(page_map):
        if q in _normalize(page_map[page]):
            return page
    return None


def _clean_title(title: str) -> str:
    cleaned = re.sub(
        r"^\s*(?:\d{1,2}(?:\.\d+)*|[一二三四五六七八九十]{1,3})[\s、.．]+", "", title
    )
    return cleaned.strip()[:200]


def _dedupe(items: list[dict]) -> list[dict]:
    seen: set[tuple[str, str]] = set()
    result: list[dict] = []
    for item in items:
        key = (item["name"].lower(), item["category"])
        if key in seen:
            continue
        seen.add(key)
        result.append(item)
    return result


def extract_fallback(sections, page_map) -> tuple[list[dict], list[dict]]:
    """从章节文本做启发式提取。返回 (concepts, relations)。"""
    concepts: list[dict] = []
    relations: list[dict] = []
    section_concepts: list[dict] = []
    problem_added = False

    for section in sections:
        lines = [line.strip() for line in section.content.splitlines() if line.strip()]
        title = _clean_title(section.title)
        if not title or not lines:
            continue

        first_sentence = lines[0][:200]
        section_concept = {
            "name": title,
            "category": "concept",
            "definition": first_sentence[:120],
            "source_quote": first_sentence,
            "page_num": _find_page(first_sentence, page_map) or section.page_num,
            "source_section_id": section.id,
        }
        concepts.append(section_concept)
        section_concepts.append(section_concept)

        # 核心问题：第一个方法/引言章节的首句
        if not problem_added and section.section_type in ("methods", "introduction"):
            problem_added = True
            concepts.append(
                {
                    "name": "核心问题",
                    "category": "problem",
                    "definition": first_sentence[:120],
                    "source_quote": first_sentence,
                    "page_num": section_concept["page_num"],
                    "source_section_id": section.id,
                }
            )

        steps: list[str] = []
        formula_count = param_count = io_count = 0
        for line in lines:
            if len(line) > 200:
                continue
            if FORMULA_PATTERN.search(line) or (
                MATHISH_LINE.match(line) and MATH_CHARS.search(line)
            ):
                if formula_count < MAX_FORMULAS:
                    formula_count += 1
                    concepts.append(
                        {
                            "name": f"公式：{line[:40]}",
                            "category": "formula",
                            "definition": None,
                            "source_quote": line,
                            "page_num": _find_page(line, page_map) or section.page_num,
                            "source_section_id": section.id,
                        }
                    )
                continue
            if STEP_LINE.match(line):
                steps.append(line)
                continue
            if "=" in line and any(keyword in line.lower() for keyword in PARAM_KEYWORDS):
                if param_count < MAX_PARAMS:
                    param_count += 1
                    concepts.append(
                        {
                            "name": f"参数：{line[:40]}",
                            "category": "parameter",
                            "definition": None,
                            "source_quote": line,
                            "page_num": _find_page(line, page_map) or section.page_num,
                            "source_section_id": section.id,
                        }
                    )
                continue
            if IO_PATTERN.search(line):
                if io_count < MAX_IO:
                    io_count += 1
                    concepts.append(
                        {
                            "name": f"输入输出：{line[:40]}",
                            "category": "io",
                            "definition": None,
                            "source_quote": line,
                            "page_num": _find_page(line, page_map) or section.page_num,
                            "source_section_id": section.id,
                        }
                    )

        if len(steps) >= 2:
            quote = "\n".join(steps[:12])[:800]
            concepts.append(
                {
                    "name": f"算法步骤（{title}）",
                    "category": "algorithm",
                    "definition": f"共 {len(steps)} 个步骤，第一步：{steps[0][:60]}",
                    "source_quote": quote,
                    "page_num": _find_page(steps[0], page_map) or section.page_num,
                    "source_section_id": section.id,
                }
            )

    concepts = _dedupe(concepts)

    # 章节主概念按页码顺序构成步骤关系
    section_concepts.sort(key=lambda c: (c["page_num"], c["source_section_id"]))
    for index in range(len(section_concepts) - 1):
        relations.append(
            {
                "source": section_concepts[index]["name"],
                "target": section_concepts[index + 1]["name"],
                "relation_type": "step",
            }
        )

    # 其他概念挂到所在章节的主概念
    section_by_id = {sc["source_section_id"]: sc["name"] for sc in section_concepts}
    for concept in concepts:
        if concept["category"] == "concept":
            continue
        host = section_by_id.get(concept["source_section_id"])
        if host and host.lower() != concept["name"].lower():
            relation_type = (
                "related" if concept["category"] in ("problem", "io") else "composition"
            )
            relations.append(
                {
                    "source": concept["name"],
                    "target": host,
                    "relation_type": relation_type,
                }
            )

    # 关系去重与上限
    seen: set[tuple[str, str, str]] = set()
    unique_relations: list[dict] = []
    for rel in relations:
        key = (rel["source"].lower(), rel["target"].lower(), rel["relation_type"])
        if key in seen:
            continue
        seen.add(key)
        unique_relations.append(rel)
    return concepts, unique_relations[:100]
