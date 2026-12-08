"""参数解析与校验公共工具 —— 实验执行链路的统一参数入口。

解决三类常见运行故障（所有实验通用）：
1. 前端传来的值是字符串 / 空字符串 / NaN / 无穷大（如 "0.1"、"abc"、""），
   未经转换直接进入计算逻辑，导致下标越界（IndexError）等连锁错误；
2. 数值超出参数定义的范围（min/max）；
3. 输入向量为空或类型不符（逻辑里 x[0] 直接崩）。
"""

import json as _json
import math
from typing import Any


class ParamError(Exception):
    """参数非法（message 为面向用户的友好中文提示）。"""


def _as_number(value: Any, name: str) -> float:
    """把任意输入安全转换为数字；空串 / 非数字 / NaN / Inf 一律报 ParamError。"""
    if isinstance(value, bool):
        raise ParamError(f"参数「{name}」的值不能是布尔值")
    if isinstance(value, (int, float)):
        result = float(value)
    elif isinstance(value, str):
        text = value.strip()
        if text == "":
            raise ParamError(f"参数「{name}」为空字符串，请输入数值")
        try:
            result = float(text)
        except ValueError:
            raise ParamError(f"参数「{name}」的值「{value}」不是合法数字") from None
    else:
        raise ParamError(f"参数「{name}」的值类型不支持（{type(value).__name__}）")
    if math.isnan(result) or math.isinf(result):
        raise ParamError(f"参数「{name}」的值不能是 NaN 或无穷大")
    return result


def _clamp(value: float, low: Any, high: Any, name: str) -> tuple[float, str | None]:
    """范围校验：越界时截断到边界并返回警告文案（保证实验继续运行而非报错）。"""
    if low is not None and value < float(low):
        return float(low), f"参数「{name}」超出下限 {low}，已自动截断为 {low}"
    if high is not None and value > float(high):
        return float(high), f"参数「{name}」超出上限 {high}，已自动截断为 {high}"
    return value, None


def coerce_param(name: str, value: Any, spec: dict[str, Any]) -> tuple[Any, str | None]:
    """规范化单个参数。

    返回 (规范化后的值, 警告信息或 None)；非法时抛出 ParamError。
    支持 float / int / bool / string / enum 五种参数类型。
    """
    ptype = spec.get("param_type", "float")

    if ptype == "float":
        number = _as_number(value, name)
        result, warning = _clamp(number, spec.get("min"), spec.get("max"), name)
        return float(result), warning

    if ptype == "int":
        number = _as_number(value, name)
        result, warning = _clamp(round(number), spec.get("min"), spec.get("max"), name)
        return int(result), warning

    if ptype == "bool":
        if isinstance(value, bool):
            return value, None
        if isinstance(value, str):
            text = value.strip().lower()
            if text in ("true", "1", "yes", "是", "开"):
                return True, None
            if text in ("false", "0", "no", "否", "关"):
                return False, None
        if isinstance(value, (int, float)) and value in (0, 1):
            return bool(value), None
        raise ParamError(f"参数「{name}」的值「{value}」不是合法布尔值")

    if ptype == "enum":
        options = spec.get("options") or []
        text = str(value).strip()
        if text not in options:
            raise ParamError(f"参数「{name}」的值「{value}」不在可选项中：{' / '.join(options)}")
        return text, None

    if ptype == "string":
        if value is None or str(value).strip() == "":
            raise ParamError(f"参数「{name}」不能为空字符串")
        return str(value), None

    # 未知类型：原样返回（不破坏旧实验）
    return value, None


def _parse_json_array(value: Any, name: str) -> tuple[Any, str | None]:
    """把 JSON 字符串形式的数组解析为 list（AI 生成 UES 时的常见错误：
    数组默认值被存成 "[...]" 字符串，逻辑按数组索引时发生越界）。"""
    if isinstance(value, list):
        return value, None
    if isinstance(value, str):
        text = value.strip()
        if text == "":
            raise ParamError(
                f"输入「{name}」为空字符串——数组为空时后续逻辑常发生下标越界"
            )
        try:
            parsed = _json.loads(text)
        except _json.JSONDecodeError:
            raise ParamError(
                f"输入「{name}」的值不是合法 JSON 数组（前 60 字符：{text[:60]}）"
            ) from None
        if not isinstance(parsed, list) or len(parsed) == 0:
            raise ParamError(f"输入「{name}」解析结果不是非空数组")
        return parsed, f"输入「{name}」的默认值是 JSON 字符串，已自动解析为数组"
    raise ParamError(
        f"输入「{name}」必须是数组（当前类型：{type(value).__name__}）"
    )


def coerce_input(name: str, value: Any, spec: dict[str, Any]) -> tuple[Any, str | None]:
    """规范化输入数据（vector/matrix 必须为非空数组，scalar 走数值校验）。"""
    dtype = spec.get("data_type", "other")

    if dtype == "scalar":
        return coerce_param(name, value, {"param_type": "float"})

    if dtype in ("vector", "matrix", "dataset"):
        return _parse_json_array(value, name)

    if dtype == "text":
        if value is None or str(value).strip() == "":
            raise ParamError(f"输入「{name}」不能为空字符串")
        return str(value), None

    return value, None


def coerce_state_value(name: str, value: Any, current: Any) -> tuple[Any, str | None]:
    """按状态变量当前类型做安全转换（数值状态只接受数值，其余原样接受）。"""
    if isinstance(current, bool):
        if isinstance(value, bool):
            return value, None
        raise ParamError(f"状态变量「{name}」需要布尔值")
    if isinstance(current, int) and not isinstance(current, bool):
        return coerce_param(name, value, {"param_type": "int"})
    if isinstance(current, float):
        return coerce_param(name, value, {"param_type": "float"})
    # 列表 / 字典 / 字符串等原样接受
    return value, None
