"""校验 UES JSON 文件是否符合规范。

用法：cd backend && python scripts/validate_ues.py <ues.json>
退出码：0 通过；1 校验失败；2 用法错误。
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from pydantic import ValidationError

from app.schemas.ues import UESDocument


def main() -> int:
    if len(sys.argv) != 2:
        print("用法：python scripts/validate_ues.py <ues.json>", file=sys.stderr)
        return 2

    path = Path(sys.argv[1])
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"读取失败：{path} 不是合法 JSON（{exc}）", file=sys.stderr)
        return 1
    except OSError as exc:
        print(f"读取失败：{exc}", file=sys.stderr)
        return 1

    try:
        doc = UESDocument.model_validate(data)
    except ValidationError as exc:
        print(f"校验失败（共 {exc.error_count()} 个错误）：", file=sys.stderr)
        for error in exc.errors():
            location = ".".join(str(part) for part in error["loc"])
            print(f"  - {location}: {error['msg']}", file=sys.stderr)
        return 1

    print(
        f"校验通过：{doc.metadata.name}"
        f"（类型 {doc.type.value}，{len(doc.evidence)} 条原文依据，"
        f"{len(doc.parameters)} 个参数，{len(doc.computation)} 个计算步骤）"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
