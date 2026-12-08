"""实验计算引擎 worker：在独立子进程中执行 UES 计算流水线。

统一返回结构（所有实验一致）：
{"status": "done|stepped|paused|error",
 "passes": 执行轮数, "converged": bool,
 "log": [文本日志], "state": {...},
 "error": 友好中文错误信息 | null,
 "error_type": "index_error|compute_error|sandbox_error|null",
 "error_step": 出错步骤 id | null}

父进程（engine.py）施加 10 秒超时；本 worker 负责：
- 逐步骤执行 + 异常分类翻译（下标越界/计算错误/沙箱语法）；
- NaN / Infinity 清洗（无法 JSON 序列化，直接输出会击穿整个 worker）。
"""

import json
import math
import os
import sys

from app.services.experiment_engine.sandbox import SandboxError, exec_restricted

# 沙箱语法类错误的特征词（不属于计算错误）
_SANDBOX_HINTS = ("语法错误", "禁止", "未定义", "不支持的语法", "只允许")


def _classify_error(text: str) -> str:
    """把沙箱异常文本归类为 error_type。"""
    if any(hint in text for hint in _SANDBOX_HINTS):
        return "sandbox_error"
    if "IndexError" in text or "KeyError" in text:
        return "index_error"
    return "compute_error"


def _friendly_message(step: dict, text: str, error_type: str) -> str:
    """把原始异常翻译成友好的前端提示。"""
    name = step.get("name") or step.get("id") or "未知步骤"
    if error_type == "index_error":
        return (
            f"计算步骤「{name}」发生下标/键越界：{text.strip()}。"
            "常见原因：数组为空或长度不足（参数被传成了空值或单值），"
            "请检查相关参数与状态变量后重试。"
        )
    if error_type == "sandbox_error":
        return (
            f"计算步骤「{name}」的逻辑未通过沙箱校验：{text.strip()}。"
            "受限语法要求：幂用 **、列表追加用 append(seq, item)、"
            "禁止属性访问/import/def/try。"
        )
    if "ZeroDivisionError" in text:
        return f"计算步骤「{name}」出现除数为零：{text.strip()}。请检查参数是否导致分母为 0。"
    if "NameError" in text:
        return (
            f"计算步骤「{name}」引用了未定义的变量：{text.strip()}。"
            "请确认该变量在参数/输入/状态/前序步骤输出中已定义。"
        )
    if "TypeError" in text or "ValueError" in text:
        return (
            f"计算步骤「{name}」类型或数值错误：{text.strip()}。"
            "常见原因：参数被传成字符串/空值，或数组长度不匹配。"
        )
    return f"计算步骤「{name}」执行失败：{text.strip()}"


def _sanitize(value, path: str, log: list):
    """递归清洗 NaN / Infinity（JSON 不支持），并记录清洗日志。"""
    if isinstance(value, float):
        if math.isnan(value) or math.isinf(value):
            log.append(f"变量 {path} 产生 NaN/Inf，已置空")
            return None
        return value
    if isinstance(value, dict):
        return {k: _sanitize(v, f"{path}.{k}", log) for k, v in value.items()}
    if isinstance(value, list):
        return [_sanitize(v, f"{path}[{i}]", log) for i, v in enumerate(value)]
    return value


def _describe_pass(state: dict, passes: int) -> str:
    if "loss" in state:
        return f"iter {state.get('iteration', passes)}: loss={state.get('loss')}"
    return f"pass {passes}: iteration={state.get('iteration', passes)}"


def main() -> None:
    # Windows 下子进程管道默认使用系统 GBK 编码：stdin 按 GBK 解码父进程的
    # UTF-8 JSON 会产出代理字符（surrogates），回传时 UTF-8 编码直接崩溃。
    # stdin / stdout 双向显式切换为 UTF-8，保证 JSON 往返一致。
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    request = json.loads(sys.stdin.read())
    steps = request.get("steps") or []
    state = request.get("state") or {}
    mode = request.get("mode", "run")
    max_passes = int(request.get("max_passes", 500))
    pause_flag = request.get("pause_flag")

    log: list[str] = []
    status = "done"
    error: str | None = None
    error_type: str | None = None
    error_step: str | None = None
    passes = 0

    while passes < max_passes:
        if pause_flag and os.path.exists(pause_flag):
            status = "paused"
            break

        failed = False
        for step in steps:
            try:
                exec_restricted(step.get("code", ""), state)
            except SandboxError as exc:
                text = str(exc)
                status = "error"
                error_type = _classify_error(text)
                error_step = step.get("id")
                error = _friendly_message(step, text, error_type)
                failed = True
                break
            except Exception as exc:  # noqa: BLE001 —— 兜底：任何异常都不能击穿 worker
                text = f"{type(exc).__name__}: {exc}"
                status = "error"
                error_type = "compute_error"
                error_step = step.get("id")
                error = _friendly_message(step, text, error_type)
                failed = True
                break

        if failed:
            break

        passes += 1
        log.append(_describe_pass(state, passes))

        if state.get("converged") is True:
            status = "done"
            break
        if mode == "step":
            status = "stepped"
            break

    if passes >= max_passes and status == "done" and not state.get("converged"):
        log.append(f"达到最大执行轮数 {max_passes}，未收敛")

    result = {
        "status": status,
        "passes": passes,
        "converged": bool(state.get("converged")),
        "log": log,
        "state": _sanitize(state, "state", log),
        "error": error,
        "error_type": error_type,
        "error_step": error_step,
    }
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
