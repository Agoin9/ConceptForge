"""组会讲解中心 Pydantic 模型。"""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class ScriptEvidence(BaseModel):
    """讲解脚本中的原文依据。"""

    quote: str
    page_num: int | None = None
    source: str | None = None


class ScriptSection(BaseModel):
    """讲解章节。"""

    id: str
    title: str
    content: str
    evidence: list[ScriptEvidence] = Field(default_factory=list)
    experiment_id: int | None = None


class DiscussionQuestion(BaseModel):
    """讨论问题。"""

    question: str
    category: str | None = None  # 方法合理性 / 参数影响 / 局限性 / 改进方向 / 其他


class PresentationScript(BaseModel):
    """讲解脚本：八段式 + 讨论问题。"""

    title: str
    sections: list[ScriptSection] = Field(default_factory=list)
    discussion: list[DiscussionQuestion] = Field(default_factory=list)


class PresentationRead(BaseModel):
    """讲解任务响应。"""

    id: int
    project_id: int
    status: str
    method: str
    script: PresentationScript | None = None
    error_message: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


def script_to_markdown(script: dict[str, Any]) -> str:
    """把讲解脚本导出为 Markdown。"""
    lines: list[str] = [f"# {script.get('title', '组会讲解')}", ""]
    for section in script.get("sections") or []:
        lines.append(f"## {section.get('title', '')}")
        lines.append("")
        lines.append(section.get("content", ""))
        lines.append("")
        for evidence in section.get("evidence") or []:
            page = f"（第 {evidence['page_num']} 页）" if evidence.get("page_num") else ""
            source = f" · {evidence['source']}" if evidence.get("source") else ""
            lines.append(f"> {evidence.get('quote', '')} {page}{source}")
            lines.append("")
    lines.append("## 讨论问题")
    lines.append("")
    for index, item in enumerate(script.get("discussion") or [], start=1):
        category = f"【{item['category']}】" if item.get("category") else ""
        lines.append(f"{index}. {category}{item.get('question', '')}")
    lines.append("")
    return "\n".join(lines)
