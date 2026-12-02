"""PDF 文本提取与章节拆分（基于标题层级的启发式解析）。

仅支持含文本层的 PDF（文本版 PDF）；扫描件 / 图片型 PDF 提取不到文本，
会抛出 ParseError 并给出提示。
"""

import re
from pathlib import Path
from typing import TypedDict

from PyPDF2 import PdfReader


class ParseError(Exception):
    """解析失败（message 为面向用户的错误信息）。"""


class SectionData(TypedDict):
    title: str
    content: str
    page_num: int
    section_type: str


# 无编号章节标题（整行匹配，如 Abstract / 摘要 / 结论 / References）
UNNUMBERED_HEADING = re.compile(
    r"^\s*(abstract|摘要|introduction|引言|绪论|related\s*work|相关工作|相关研究|"
    r"method|methods|methodology|approach|研究方法|方法|experiments?|"
    r"experimental\s*(setup|design|results)?|实验(部分|设计|结果)?|results?|"
    r"结果(与分析|与讨论)?|discussion|讨论|conclusions?|结论|总结(与展望)?|"
    r"references|bibliography|参考文献)\s*[:：]?\s*$",
    re.IGNORECASE,
)

# 编号标题：1. / 1.2 / 1、 / 一、
NUMBERED_HEADING = re.compile(r"^\s*\d{1,2}(\.\d+)*[\s、.．]+(?P<title>.{1,80})$")
CN_NUMBERED_HEADING = re.compile(r"^\s*[一二三四五六七八九十]+[、.．]\s*(?P<title>.{1,50})$")

PAGE_NUMBER_LINE = re.compile(r"^\s*\d{1,4}\s*$")  # 页眉/页脚中的页码
TOC_DOT_LEADER = re.compile(r"\.{2,}\s*\d+\s*$")  # 目录页的点线页码（1 Introduction ..... 3）
SENTENCE_ENDING = re.compile(r"[.,;:。，；：]$")  # 句尾标点 → 更像正文而非标题

# 标题关键词 → 章节类型（按顺序匹配，更具体的词在前）
SECTION_KEYWORDS: list[tuple[str, list[str]]] = [
    ("abstract", ["abstract", "摘要"]),
    ("introduction", ["introduction", "引言", "绪论"]),
    ("related", ["related work", "相关工作", "相关研究"]),
    ("experiments", ["experiment", "实验"]),
    ("methods", ["method", "methodology", "approach", "研究方法", "方法"]),
    ("results", ["result", "结果"]),
    ("discussion", ["discussion", "讨论"]),
    ("conclusion", ["conclusion", "结论", "总结"]),
    ("references", ["references", "bibliography", "参考文献"]),
]


def classify_title(title: str) -> str:
    """根据标题关键词判断章节类型。"""
    lower = title.lower()
    for section_type, keywords in SECTION_KEYWORDS:
        if any(keyword in lower for keyword in keywords):
            return section_type
    return "other"


def extract_pages(file_path: str | Path) -> list[tuple[int, str]]:
    """逐页提取 PDF 文本，返回 [(页码, 文本), ...]。"""
    try:
        reader = PdfReader(str(file_path))
    except Exception as exc:  # noqa: BLE001
        raise ParseError(f"无法读取 PDF 文件：{exc}") from exc

    pages: list[tuple[int, str]] = []
    for index, page in enumerate(reader.pages):
        try:
            text = page.extract_text() or ""
        except Exception:  # noqa: BLE001
            text = ""
        pages.append((index + 1, text))

    if not any(text.strip() for _, text in pages):
        raise ParseError(
            "该 PDF 没有可提取的文本层（可能是扫描件或图片型 PDF），目前仅支持文本版 PDF"
        )
    return pages


def split_into_sections(pages: list[tuple[int, str]]) -> list[SectionData]:
    """按标题层级把逐页文本拆分为章节。"""
    lines: list[tuple[int, str]] = []
    for page_num, text in pages:
        for line in text.splitlines():
            stripped = line.strip()
            if stripped:
                lines.append((page_num, stripped))

    if not lines:
        raise ParseError("PDF 中没有任何可提取的文本")

    # 收集标题位置（行下标, 页码）
    heading_positions: list[tuple[int, int]] = []
    for index, (page_num, line) in enumerate(lines):
        if PAGE_NUMBER_LINE.match(line) or TOC_DOT_LEADER.search(line):
            continue
        if UNNUMBERED_HEADING.match(line):
            heading_positions.append((index, page_num))
            continue
        if NUMBERED_HEADING.match(line) or CN_NUMBERED_HEADING.match(line):
            if not SENTENCE_ENDING.search(line):
                heading_positions.append((index, page_num))

    sections: list[SectionData] = []

    if heading_positions:
        # 第一个标题之前的内容：论文标题 / 作者信息
        pre_text = "\n".join(line for _, line in lines[: heading_positions[0][0]]).strip()
        if pre_text:
            sections.append(
                SectionData(
                    title="文章信息",
                    content=pre_text,
                    page_num=lines[0][0],
                    section_type="other",
                )
            )

        for position, (start_index, start_page) in enumerate(heading_positions):
            end_index = (
                heading_positions[position + 1][0]
                if position + 1 < len(heading_positions)
                else len(lines)
            )
            content = "\n".join(
                line for _, line in lines[start_index + 1 : end_index]
            ).strip()
            if not content:
                continue  # 空章节（如目录页中的标题行）直接跳过
            title = lines[start_index][1]
            sections.append(
                SectionData(
                    title=title,
                    content=content,
                    page_num=start_page,
                    section_type=classify_title(title),
                )
            )
    else:
        # 没有任何标题：整篇作为一个章节
        sections.append(
            SectionData(
                title="全文",
                content="\n".join(line for _, line in lines).strip(),
                page_num=lines[0][0],
                section_type="text",
            )
        )

    if not sections:
        raise ParseError("未能从 PDF 中识别出章节内容")
    return sections
