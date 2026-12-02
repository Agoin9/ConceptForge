"""从 Pydantic 模型生成 UES JSON Schema（backend/ues.schema.json）。

用法：cd backend && python scripts/generate_ues_schema.py
Pydantic 模型是单一事实来源，本脚本保证 Schema 文件与校验器永远一致。
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.schemas.ues import UES_VERSION, UESDocument  # noqa: E402

SCHEMA_ID = "https://conceptforge.dev/schemas/ues.schema.json"


def main() -> None:
    schema = UESDocument.model_json_schema()
    schema["$schema"] = "https://json-schema.org/draft/2020-12/schema"
    schema["$id"] = SCHEMA_ID
    schema["title"] = "UES (Universal Experiment Specification)"
    schema["description"] = (
        "ConceptForge 通用实验描述规范：用于完整描述一个交互式实验"
        f"（当前版本 {UES_VERSION}）。"
    )
    output = Path(__file__).resolve().parent.parent / "ues.schema.json"
    output.write_text(
        json.dumps(schema, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    required = schema.get("required", [])
    print(f"已生成：{output}")
    print(f"必需字段（{len(required)} 个）：{', '.join(required)}")


if __name__ == "__main__":
    main()
