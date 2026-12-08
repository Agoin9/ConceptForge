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

from app.services.experiment_engine.params import (
    ParamError,
    coerce_input,
    coerce_param,
    coerce_state_value,
)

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
        # 参数/输入定义表（名称 → 规格），供参数解析层做类型与范围校验
        self.param_specs: dict[str, dict] = {
            p["name"]: p for p in ues.get("parameters", [])
        }
        self.input_specs: dict[str, dict] = {
            i["name"]: i for i in ues.get("inputs", [])
        }
        # 初始值同样走参数解析层：类型转换 + JSON 字符串数组自动解析 + 范围截断。
        # 非法默认值保留原样（由运行时错误分类机制给出友好提示，避免初始化即崩）。
        self.params: dict[str, Any] = {}
        for name, spec in self.param_specs.items():
            try:
                value, _warning = coerce_param(name, spec.get("default"), spec)
            except ParamError:
                value = spec.get("default")
            self.params[name] = value

        self.inputs: dict[str, Any] = {}
        for name, spec in self.input_specs.items():
            try:
                value, warning = coerce_input(name, spec.get("default"), spec)
            except ParamError:
                value = spec.get("default")
            self.inputs[name] = value

        self.initial_state: dict[str, Any] = {}
        for s in ues.get("state", []):
            name, current = s["name"], s.get("initial_value")
            value = current
            # 列表/字典型状态：JSON 字符串自动解析（AI 常把初始数组存成字符串）
            if isinstance(value, str):
                stripped = value.strip()
                if stripped.startswith(("[", "{")):
                    try:
                        value = json.loads(stripped)
                    except (json.JSONDecodeError, TypeError):
                        value = current
            self.initial_state[name] = value
        self.state_names = list(self.initial_state)
        self.vars: dict[str, Any] = {}
        self.status = "idle"
        self.iteration = 0
        self.converged = False
        self.log: list[str] = []
        self.error: str | None = None
        self.error_type: str | None = None
        self.error_step: str | None = None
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
        self.error_type = None
        self.error_step = None

    def update_params(self, values: dict[str, Any]) -> None:
        """更新参数/输入/状态初始值，然后重置并自动运行。

        所有值经 params.coerce_* 统一处理：类型转换、空值校验、范围校验；
        非法值抛 EngineError（友好中文提示），越界值截断并写入执行日志。
        """
        warnings: list[str] = []
        for name, value in values.items():
            if name in self.param_specs:
                try:
                    normalized, warning = coerce_param(name, value, self.param_specs[name])
                except ParamError as exc:
                    raise EngineError(f"参数非法：{exc}") from exc
                self.params[name] = normalized
                if warning:
                    warnings.append(warning)
            elif name in self.input_specs:
                try:
                    normalized, warning = coerce_input(name, value, self.input_specs[name])
                except ParamError as exc:
                    raise EngineError(f"参数非法：{exc}") from exc
                self.inputs[name] = normalized
                if warning:
                    warnings.append(warning)
            elif name in self.state_names:
                try:
                    normalized, warning = coerce_state_value(
                        name, value, self.initial_state[name]
                    )
                except ParamError as exc:
                    raise EngineError(f"参数非法：{exc}") from exc
                self.initial_state[name] = normalized
                if warning:
                    warnings.append(warning)
            else:
                raise EngineError(f"未定义的变量：{name}（只允许参数、输入或状态变量）")
        self.reset()
        if warnings:
            self.log.extend(warnings)
        self.execute("run")

    def set_paused(self) -> None:
        self._pause_flag.touch()
        if self.status == "running":
            self.status = "paused"

    # ---- 执行 ----

    def execute(self, mode: str) -> dict[str, Any]:
        steps = [
            {"id": s.get("id", ""), "name": s.get("name", ""), "code": s.get("logic", "")}
            for s in self.ues.get("computation", [])
        ]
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
            self.error_type = "timeout_error"
            self.error = (
                f"运行超过 {EXECUTION_TIMEOUT_SECONDS} 秒，已强制终止。"
                "可能原因：计算逻辑存在死循环，或迭代次数设置过大。"
            )
            return self._result()

        if completed.returncode != 0:
            stderr = completed.stderr.decode("utf-8", errors="replace").strip()
            self.status = "error"
            self.error_type = "engine_error"
            self.error = f"计算进程异常退出：{stderr[-300:] or '未知错误'}"
            return self._result()

        try:
            result = json.loads(completed.stdout.decode("utf-8"))
        except json.JSONDecodeError as exc:
            self.status = "error"
            self.error_type = "engine_error"
            self.error = f"计算进程返回了非法结果：{exc}"
            return self._result()

        self.vars = result.get("state") or self.vars
        self.log = result.get("log") or []
        self.converged = bool(result.get("converged"))
        self.iteration = int(self.vars.get("iteration", 0) or 0)
        self.error = result.get("error")
        self.error_type = result.get("error_type")
        self.error_step = result.get("error_step")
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
            "error_type": self.error_type,
            "error_step": self.error_step,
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
