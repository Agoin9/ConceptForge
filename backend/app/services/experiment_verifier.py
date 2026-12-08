"""实验验证中心：配置 / 计算 / 交互 / 溯源四类检查 + 真实性等级评定。

真实性等级（按实际执行结果判定）：
- L1 原理可视化：能渲染、能跑通基础流程，但验证未通过或无可溯源方法
- L2 可执行模拟：全部内置测试用例实际执行通过
- L3 方法实现验证：L2 且计算逻辑能在原文证据中找到依据（方法落地）
- L4 论文结果复现：L3 且存在测试期望值直接出自原文证据
"""

from typing import Any

from app.services.experiment_engine.engine import (
    EngineError,
    _Session,
    drop_session,
)
from app.services.experiment_engine.sandbox import SandboxError, validate_restricted


def _normalize(text: str) -> str:
    import re
    return re.sub(r"\s+", "", text)


def _known_names(ues: dict[str, Any]) -> set[str]:
    """全部可绑定的变量名：参数 + 输入 + 状态 + 计算步骤输出。"""
    names = {p.get("name") for p in ues.get("parameters", [])}
    names |= {i.get("name") for i in ues.get("inputs", [])}
    names |= {s.get("name") for s in ues.get("state", [])}
    for step in ues.get("computation", []):
        names |= set(step.get("outputs") or [])
    return {n for n in names if n}


def check_config(ues: dict[str, Any]) -> dict[str, Any]:
    """配置校验：绑定引用、参数一致性、组件兼容性。"""
    issues: list[str] = []
    known = _known_names(ues)

    for viz in ues.get("visualization", []):
        for role, var in (viz.get("bindings") or {}).items():
            if var not in known:
                issues.append(f"可视化 {viz.get('id')} 的绑定 {role}->'{var}' 引用了未定义的变量")
        if not (viz.get("bindings") or {}):
            issues.append(f"可视化 {viz.get('id')} 没有配置数据绑定")

    for test in ues.get("tests", []):
        for param in (test.get("parameters") or {}):
            param_names = {p.get("name") for p in ues.get("parameters", [])}
            state_names = {s.get("name") for s in ues.get("state", [])}
            if param not in param_names and param not in state_names:
                issues.append(f"测试 {test.get('id')} 的参数 '{param}' 未定义")

    # 语法与白名单校验（不执行，避免占位值干扰；运行时正确性由计算验证覆盖）
    for step in ues.get("computation", []):
        logic = step.get("logic") or ""
        try:
            validate_restricted(logic)
        except SandboxError as exc:
            issues.append(f"计算步骤 {step.get('id')} 的 logic 未通过沙箱校验：{exc}")

    return {"passed": not issues, "issues": issues}


def _compare(operator: str, actual: Any, expected: Any) -> bool:
    if operator == "eq":
        return actual == expected
    try:
        actual_f, expected_f = float(actual), float(expected)
    except (TypeError, ValueError):
        return False
    if operator == "lt":
        return actual_f < expected_f
    if operator == "gt":
        return actual_f > expected_f
    if operator == "lte":
        return actual_f <= expected_f
    if operator == "gte":
        return actual_f >= expected_f
    if operator == "approx":
        return abs(actual_f - expected_f) <= 1e-3 * max(1.0, abs(expected_f))
    return False


def check_expectations(vars_dict: dict[str, Any], expected: dict[str, Any]) -> list[str]:
    """按「变量名[_lt/_gt/_lte/_gte/_eq/_approx]」规则检查期望值。"""
    failures: list[str] = []
    for key, want in expected.items():
        actual_key, operator = key, "eq"
        for suffix, op in (("_lte", "lte"), ("_gte", "gte"), ("_lt", "lt"),
                           ("_gt", "gt"), ("_approx", "approx"), ("_eq", "eq")):
            if key.endswith(suffix):
                actual_key, operator = key[: -len(suffix)], op
                break
        if actual_key not in vars_dict:
            failures.append(f"{key}: 变量 {actual_key} 不存在")
            continue
        if not _compare(operator, vars_dict[actual_key], want):
            failures.append(f"{key}: 期望 {want}，实际 {vars_dict[actual_key]}")
    return failures


def run_test_case(ues: dict[str, Any], test: dict[str, Any]) -> dict[str, Any]:
    """在独立会话中执行一个测试用例。"""
    session = _Session(-1, ues)
    for name, value in (test.get("parameters") or {}).items():
        if name in session.params:
            session.params[name] = value
        elif name in session.initial_state:
            session.initial_state[name] = value
    session.reset()
    try:
        result = session.execute("run")
    except EngineError as exc:
        return {"id": test.get("id"), "passed": False, "error": str(exc), "failures": []}
    finally:
        drop_session(-1)
    matcher_vars = dict(result["vars"])
    matcher_vars["loss_exploded"] = result.get("loss_exploded", False)
    failures = check_expectations(matcher_vars, test.get("expected") or {})
    return {
        "id": test.get("id"),
        "name": test.get("name"),
        "passed": not failures and result["status"] in ("done", "paused"),
        "status": result["status"],
        "iterations": result["iteration"],
        "failures": failures,
    }


def check_calculation(ues: dict[str, Any]) -> dict[str, Any]:
    """计算验证：实际运行内置测试用例。"""
    tests = ues.get("tests") or []
    details = [run_test_case(ues, t) for t in tests]
    passed = [d for d in details if d["passed"]]
    return {
        "passed": bool(details) and len(passed) == len(details),
        "tests_run": len(details),
        "tests_passed": len(passed),
        "details": details,
    }


def check_interaction(ues: dict[str, Any]) -> dict[str, Any]:
    """交互验证：参数更新、单步、重置。"""
    details: list[str] = []
    session = _Session(-1, ues)
    try:
        # 单步
        session.reset()
        step_result = session.execute("step")
        details.append("单步执行正常" if step_result["status"] == "done" else f"单步异常：{step_result.get('error')}")
        # 重置：应恢复到初始值（iteration=0 且历史为空）
        session.reset()
        reset_ok = session.vars.get("iteration", 0) == 0 and (
            not any(
                isinstance(session.vars.get(s.get("name")), list)
                and session.vars.get(s.get("name")) != s.get("initial_value")
                for s in ues.get("state", [])
            )
        )
        details.append("重置恢复初始状态" if reset_ok else "重置未恢复初始状态")
        # 参数更新（选一个数值参数改到中间值）
        updated = False
        for p in ues.get("parameters", []):
            if p.get("param_type") in ("float", "int") and p.get("min") is not None and p.get("max") is not None:
                mid = (p["min"] + p["max"]) / 2
                session.update_params({p["name"]: mid})
                details.append(f"参数更新正常（{p['name']}={mid}）")
                updated = True
                break
        if not updated:
            details.append("无可调数值参数，跳过参数更新验证")
    except EngineError as exc:
        details.append(f"交互验证异常：{exc}")
    finally:
        drop_session(-1)
    passed = all(not d.startswith(("单步异常", "重置未恢复", "交互验证异常")) for d in details)
    return {"passed": passed, "details": details}


def check_evidence(ues: dict[str, Any]) -> dict[str, Any]:
    """原文一致性检查：计算逻辑溯源 + AI 假设统计。"""
    evidence_texts = [_normalize(e.get("quote", "")) for e in ues.get("evidence", [])]
    grounded: list[str] = []
    ungrounded: list[str] = []
    for step in ues.get("computation", []):
        logic = _normalize(step.get("logic") or "")
        if not logic or logic == "pass":
            continue
        if any(len(t) >= 10 and t in logic for t in evidence_texts):
            grounded.append(step.get("id"))
        else:
            ungrounded.append(step.get("id"))
    assumptions = ues.get("assumptions") or []
    return {
        "grounded_steps": grounded,
        "ungrounded_steps": ungrounded,
        "evidence_count": len(evidence_texts),
        "assumption_count": len(assumptions),
        "ai_assumptions": [a.get("statement") for a in assumptions],
    }


def _determine_level(
    config: dict[str, Any],
    calc: dict[str, Any],
    evidence: dict[str, Any],
    ues: dict[str, Any],
) -> tuple[str, str]:
    """按实际执行结果评定真实性等级。"""
    if not config["passed"] or not calc["passed"]:
        return "L1", "配置或计算验证未通过：仅达到原理可视化级别"
    evidence_texts = [_normalize(e.get("quote", "")) for e in ues.get("evidence", [])]
    if not evidence["grounded_steps"]:
        return "L2", "全部测试用例执行通过：可执行模拟级别（计算逻辑暂未溯源到原文）"
    # 检查测试期望值是否出自原文证据
    for test in ues.get("tests", []):
        for value in (test.get("expected") or {}).values():
            if value is not None and any(_normalize(str(value)) in t for t in evidence_texts):
                return "L4", "存在测试期望值直接出自原文证据且执行通过：论文结果复现级别"
    return "L3", "计算逻辑可在原文中找到依据且测试通过：方法实现验证级别"


def verify_ues(ues: dict[str, Any]) -> dict[str, Any]:
    """完整验证：返回报告（等级、问题点、优化建议）。"""
    config = check_config(ues)
    calc = check_calculation(ues)
    interaction = check_interaction(ues)
    evidence = check_evidence(ues)

    level, reason = _determine_level(config, calc, evidence, ues)

    issues: list[str] = []
    issues.extend(config["issues"])
    for detail in calc["details"]:
        if not detail["passed"]:
            issues.append(f"测试 {detail['id']}（{detail.get('name')}）未通过：{'；'.join(detail['failures']) or detail.get('error')}")
    issues.extend(d for d in interaction["details"] if d.startswith(("单步异常", "重置未恢复", "交互验证异常")))

    suggestions: list[str] = []
    if config["issues"]:
        suggestions.append("修复可视化绑定与测试参数的变量引用错误")
    if not calc["passed"]:
        suggestions.append("根据测试失败信息修正 computation 计算逻辑")
    if evidence["ungrounded_steps"]:
        suggestions.append(f"为计算步骤 {evidence['ungrounded_steps']} 补充原文依据（evidence 引用）")
    if not evidence["grounded_steps"] and level == "L2":
        suggestions.append("在 evidence 中补充方法与公式的原文引用，可提升真实性等级至 L3")
    if level == "L3":
        suggestions.append("在 tests.expected 中引用原文报告的数值结果，可冲击 L4 论文结果复现")

    return {
        "authenticity_level": level,
        "level_reason": reason,
        "config_check": config,
        "calculation_check": calc,
        "interaction_check": interaction,
        "evidence_check": evidence,
        "issues": issues,
        "suggestions": suggestions,
    }
