"""实验计算引擎 worker：在独立子进程中执行 UES 计算流水线。

父进程（engine.py）通过 subprocess 启动本模块，用 stdin 传入 JSON 请求、
stdout 返回 JSON 结果；父进程施加 10 秒超时。worker 支持：
- mode=step：执行一遍流水线
- mode=run ：循环执行流水线，直到 converged 为真 / 达到 max_passes /
  检测到暂停哨兵文件

请求格式：
{"steps": [{"code": "..."}], "state": {...}, "mode": "step|run",
 "max_passes": 500, "pause_flag": "/path/to/flag"}
"""

import json
import os
import sys

from app.services.experiment_engine.sandbox import SandboxError, exec_restricted


def _describe_pass(state: dict, passes: int) -> str:
    if "loss" in state:
        return f"iter {state.get('iteration', passes)}: loss={state.get('loss')}"
    return f"pass {passes}: iteration={state.get('iteration', passes)}"


def main() -> None:
    # Windows 下子进程 stdout 默认使用 GBK，显式切换为 UTF-8 保证 JSON 往返一致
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
    passes = 0

    while passes < max_passes:
        if pause_flag and os.path.exists(pause_flag):
            status = "paused"
            break

        try:
            for step in steps:
                exec_restricted(step.get("code", ""), state)
        except SandboxError as exc:
            status = "error"
            error = str(exc)
            break
        except Exception as exc:  # noqa: BLE001
            status = "error"
            error = f"流水线执行失败：{type(exc).__name__}: {exc}"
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
        "state": state,
        "error": error,
    }
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
