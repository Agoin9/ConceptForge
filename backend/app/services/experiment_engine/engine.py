"""UES 实验执行引擎：会话管理 + 子进程调度。

- 每个实验一个内存会话（vars = 参数 ∪ 输入 ∪ 状态变量）
- 命令：step（单步）/ run（连续）/ pause（暂停，哨兵文件）/ reset（重置）/
  update_params（更新参数并自动重跑）
- 每次执行通过 subprocess 启动 worker，施加 10 秒超时（安全限制之一）；
  worker 内为 AST 白名单沙箱（禁止文件读写、网络、属性访问）。
- 约定：state 中 converged=True 表示收敛；run 循环上限取参数 max_iterations
  （缺省 500）。派生指标 loss_exploded = |loss| > 1e6。
"""

import json
import subprocess
import sys
import tempfile
import threading
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parents[3]
EXECUTION_TIMEOUT_SECONDS = 10
DEFAULT_MAX_PASSES = 500

_sessions: dict[int, "_Session"] = {}
_lock = threading.Lock()


class EngineError(Exception):
    """引擎错误（message 为面向用户的友好错误）。"""


class _Session:
    def __init__(self, experiment_id: int, ues: dict[str, Any]):
        self.experiment_id = experiment_id
        self.ues = ues
        self.params: dict[str, Any] = {
            p["name"]: p.get("default") for p in ues.get("parameters", [])
        }
        self.inputs: dict[str, Any] = {
            i["name"]: i.get("default") for i in ues.get("inputs", [])
        }
        self.initial_state: dict[str, Any] = {
            s["name"]: s.get("initial_value") for s in ues.get("state", [])
        }
        self.state_names = list(self.initial_state)
        self.vars: dict[str, Any] = {}
        self.status = "idle"
        self.iteration = 0
        self.converged = False
        self.log: list[str] = []
        self.error: str | None = None
        self._pause_flag = Path(tempfile.gettempdir()) / f"cf_exp_{experiment_id}.pause"
        self.reset()

    # ---- 基础操作 ----

    def reset(self) -> None:
        self._clear_pause()
        self.vars = {**self.params, **self.inputs, **self.initial_state}
        self.status = "idle"
        self.iteration = 0
        self.converged = False
        self.log = []
        self.error = None

    def update_params(self, values: dict[str, Any]) -> None:
        """更新参数/输入/状态初始值，然后重置并自动运行。"""
        param_names = {p["name"] for p in self.ues.get("parameters", [])}
        input_names = {i["name"] for i in self.ues.get("inputs", [])}
        for name, value in values.items():
            if name in param_names:
                self.params[name] = value
            elif name in input_names:
                self.inputs[name] = value
            elif name in self.state_names:
                self.initial_state[name] = value
            else:
                raise EngineError(f"未定义的变量：{name}（只允许参数、输入或状态变量）")
        self.reset()
        self.execute("run")

    def set_paused(self) -> None:
        self._pause_flag.touch()
        if self.status == "running":
            self.status = "paused"

    # ---- 执行 ----

    def execute(self, mode: str) -> dict[str, Any]:
        steps = [{"code": s.get("logic", "")} for s in self.ues.get("computation", [])]
        if not steps:
            raise EngineError("UES 中没有定义 computation 计算步骤")

        self._clear_pause()
        max_passes = self._max_passes()
        self.status = "running"
        request = {
            "steps": steps,
            "state": self.vars,
            "mode": mode,
            "max_passes": max_passes,
            "pause_flag": str(self._pause_flag),
        }
        payload = json.dumps(request, ensure_ascii=False).encode("utf-8")
        try:
            completed = subprocess.run(
                [sys.executable, "-m", "app.services.experiment_engine.worker"],
                input=payload,
                capture_output=True,
                timeout=EXECUTION_TIMEOUT_SECONDS,
                cwd=str(BACKEND_DIR),
            )
        except subprocess.TimeoutExpired:
            self.status = "error"
            self.error = f"运行超过 {EXECUTION_TIMEOUT_SECONDS} 秒，已强制终止"
            return self._result()

        if completed.returncode != 0:
            stderr = completed.stderr.decode("utf-8", errors="replace").strip()
            self.status = "error"
            self.error = f"计算进程异常退出：{stderr[-300:] or '未知错误'}"
            return self._result()

        try:
            result = json.loads(completed.stdout.decode("utf-8"))
        except json.JSONDecodeError as exc:
            self.status = "error"
            self.error = f"计算进程返回了非法结果：{exc}"
            return self._result()

        self.vars = result.get("state") or self.vars
        self.log = result.get("log") or []
        self.converged = bool(result.get("converged"))
        self.iteration = int(self.vars.get("iteration", 0) or 0)
        self.error = result.get("error")
        worker_status = result.get("status", "done")
        self.status = {
            "done": "done",
            "stepped": "done",
            "paused": "paused",
            "error": "error",
        }.get(worker_status, "done")
        return self._result()

    # ---- 内部 ----

    def _max_passes(self) -> int:
        value = self.params.get("max_iterations")
        try:
            value = int(value)
        except (TypeError, ValueError):
            return DEFAULT_MAX_PASSES
        return max(1, min(value, DEFAULT_MAX_PASSES))

    def _clear_pause(self) -> None:
        self._pause_flag.unlink(missing_ok=True)

    def _result(self) -> dict[str, Any]:
        state_vars = {name: self.vars.get(name) for name in self.state_names}
        return {
            "status": self.status,
            "iteration": self.iteration,
            "converged": self.converged,
            "params": dict(self.params),
            "state": state_vars,
            "vars": dict(self.vars),
            "log": self.log,
            "loss_exploded": abs(float(self.vars.get("loss", 0) or 0)) > 1e6,
            "error": self.error,
        }


def get_session(experiment_id: int, ues: dict[str, Any]) -> _Session:
    with _lock:
        session = _sessions.get(experiment_id)
        if session is None:
            session = _Session(experiment_id, ues)
            _sessions[experiment_id] = session
        else:
            session.ues = ues
        return session


def drop_session(experiment_id: int) -> None:
    with _lock:
        session = _sessions.pop(experiment_id, None)
        if session is not None:
            session._clear_pause()
