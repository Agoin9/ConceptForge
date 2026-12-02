"""Pydantic 请求/响应模型（对外 API 契约）。

UES 规范校验器见 app.schemas.ues（UESDocument / validate_ues）。
"""

from app.schemas.ues import UESDocument, validate_ues

__all__ = ["UESDocument", "validate_ues"]
