"""统一响应格式：{code, message, data}。"""

from typing import Any, Generic, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class ApiResponse(BaseModel, Generic[T]):
    """统一响应包装模型（用于 /docs 展示响应结构）。"""

    code: int = 200
    message: str = "success"
    data: T | None = None


def success(data: Any = None, message: str = "success") -> dict[str, Any]:
    """构造成功响应（HTTP 200）。"""
    return {"code": 200, "message": message, "data": data}
