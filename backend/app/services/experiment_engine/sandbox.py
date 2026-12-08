"""UES 计算逻辑沙箱：受限 Python 的 AST 校验与执行。

安全策略（三层）：
1. AST 白名单：仅允许算术/比较/布尔/赋值/if/while/for/下标/字面量/推导式；
   禁止属性访问（阻断 __class__ 等逃逸路径）、import、函数定义、lambda、异常等。
2. 内置函数白名单：__builtins__ 被显式替换为受限字典，文件读写与网络能力不存在。
3. 循环体注入步数预算检查（防死循环），配合 engine 的进程级 10 秒超时。

UES 规范约定：logic 字段使用本沙箱支持的受限 Python 语法，
详见 UES 文档与 app/schemas/ues.py 中的字段说明。
"""

import ast
import math
import random as _random
from typing import Any

# 步数预算：防止死循环的软性保护。
# 注意：合法的双重循环（如 21 关节 × 768 锚点 ≈ 1.6 万次迭代）很常见，
# 预算需足够宽松；真正的硬保护是 engine 的 10 秒进程超时。
MAX_BUDGET = 500000


class SandboxError(Exception):
    """沙箱拒绝执行（message 为面向用户的友好错误）。"""


_rng = _random.Random(42)

SAFE_BUILTINS: dict[str, Any] = {
    "abs": abs,
    "min": min,
    "max": max,
    "round": round,
    "pow": pow,
    "len": len,
    "range": range,
    "sum": sum,
    "enumerate": enumerate,
    "zip": zip,
    "int": int,
    "float": float,
    "str": str,
    "bool": bool,
    "list": list,
    "dict": dict,
    "tuple": tuple,
    "sorted": sorted,
}

SAFE_FUNCTIONS: dict[str, Any] = {
    "sqrt": math.sqrt,
    "exp": math.exp,
    "log": math.log,
    "log10": math.log10,
    "sin": math.sin,
    "cos": math.cos,
    "tan": math.tan,
    "floor": math.floor,
    "ceil": math.ceil,
    "pi": math.pi,
    "e": math.e,
    "mean": lambda seq: sum(seq) / len(seq) if seq else 0.0,
    "append": lambda seq, item: (seq.append(item), seq)[1],
    "linspace": lambda a, b, n: [
        a + (b - a) * i / (n - 1) for i in range(max(1, int(n)))
    ],
    "random": _rng.random,
    "uniform": _rng.uniform,
}

# 允许的 AST 节点白名单
_ALLOWED_NODES = (
    ast.Module, ast.Expr, ast.Pass,
    ast.Assign, ast.AugAssign, ast.AnnAssign,
    ast.If, ast.While, ast.For, ast.Break, ast.Continue,
    ast.BoolOp, ast.BinOp, ast.UnaryOp, ast.Compare, ast.IfExp,
    ast.Call, ast.Name, ast.Constant,
    ast.Subscript, ast.Slice,
    ast.List, ast.Tuple, ast.Dict, ast.ListComp,
    ast.comprehension,
    ast.Load, ast.Store,
    ast.And, ast.Or, ast.Add, ast.Sub, ast.Mult, ast.Div,
    ast.FloorDiv, ast.Mod, ast.Pow, ast.UAdd, ast.USub, ast.Not,
    ast.Eq, ast.NotEq, ast.Lt, ast.LtE, ast.Gt, ast.GtE, ast.In, ast.NotIn, ast.Is, ast.IsNot,
)


class _Validator(ast.NodeVisitor):
    """校验 AST 是否满足沙箱约束。"""

    def _check_node(self, node: ast.AST) -> None:
        if not isinstance(node, _ALLOWED_NODES):
            raise SandboxError(f"不支持的语法：{type(node).__name__}（仅允许受限 Python 语法）")

    def generic_visit(self, node: ast.AST) -> None:
        self._check_node(node)
        super().generic_visit(node)

    def visit_Attribute(self, node: ast.Attribute) -> None:
        raise SandboxError("禁止属性访问（如 obj.method、module.name）")

    def visit_Name(self, node: ast.Name) -> None:
        if node.id.startswith("__") or node.id.startswith("_"):
            raise SandboxError(f"禁止访问名称：{node.id}")
        if node.id in ("open", "exec", "eval", "input", "compile", "globals", "locals",
                       "vars", "getattr", "setattr", "delattr", "dir", "type"):
            raise SandboxError(f"禁止使用名称：{node.id}")

    def visit_Call(self, node: ast.Call) -> None:
        if not isinstance(node.func, ast.Name):
            raise SandboxError("只允许调用白名单函数（如 sqrt、linspace、append）")
        if node.func.id not in SAFE_BUILTINS and node.func.id not in SAFE_FUNCTIONS:
            raise SandboxError(f"未定义的函数：{node.func.id}（仅允许白名单函数）")
        self.generic_visit(node)

    def visit_Import(self, node: ast.Import) -> None:
        raise SandboxError("禁止 import")

    def visit_ImportFrom(self, node: ast.ImportFrom) -> None:
        raise SandboxError("禁止 import")

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        raise SandboxError("禁止定义函数")

    def visit_Lambda(self, node: ast.Lambda) -> None:
        raise SandboxError("禁止 lambda 表达式")

    def visit_ClassDef(self, node: ast.ClassDef) -> None:
        raise SandboxError("禁止定义类")

    def visit_Global(self, node: ast.Global) -> None:
        raise SandboxError("禁止 global 声明")

    def visit_Nonlocal(self, node: ast.Nonlocal) -> None:
        raise SandboxError("禁止 nonlocal 声明")

    def visit_Try(self, node: ast.Try) -> None:
        raise SandboxError("禁止 try/except 语句")

    def visit_With(self, node: ast.With) -> None:
        raise SandboxError("禁止 with 语句")

    def visit_Raise(self, node: ast.Raise) -> None:
        raise SandboxError("禁止 raise 语句")

    def visit_Await(self, node: ast.Await) -> None:
        raise SandboxError("禁止 await")

    def visit_Yield(self, node: ast.Yield) -> None:
        raise SandboxError("禁止 yield")

    def visit_NamedExpr(self, node: ast.NamedExpr) -> None:
        raise SandboxError("禁止海象运算符")

    def visit_Delete(self, node: ast.Delete) -> None:
        raise SandboxError("禁止 del 语句")

    def visit_Starred(self, node: ast.Starred) -> None:
        raise SandboxError("禁止 * 展开语法")

    def visit_BinOp(self, node: ast.BinOp) -> None:
        if isinstance(node.op, (ast.BitAnd, ast.BitOr, ast.BitXor, ast.LShift, ast.RShift)):
            raise SandboxError("禁止位运算（幂运算请使用 **，不要使用 ^）")
        self.generic_visit(node)

    def visit_AugAssign(self, node: ast.AugAssign) -> None:
        if not isinstance(node.target, ast.Name):
            raise SandboxError("增强赋值目标必须是变量名")
        if not isinstance(node.op, (ast.Add, ast.Sub, ast.Mult, ast.Div, ast.FloorDiv, ast.Mod, ast.Pow)):
            raise SandboxError("不支持的增强赋值运算符")
        self.generic_visit(node)

    def visit_Assign(self, node: ast.Assign) -> None:
        for target in node.targets:
            if not isinstance(target, (ast.Name, ast.Subscript)):
                raise SandboxError("赋值目标必须是变量名或下标")
        self.generic_visit(node)


class _BudgetInjector(ast.NodeTransformer):
    """在循环体开头注入步数预算检查，防止死循环。"""

    def _budget_stmt(self) -> ast.Expr:
        return ast.Expr(
            value=ast.Call(func=ast.Name(id="__budget_check", ctx=ast.Load()), args=[], keywords=[])
        )

    def visit_While(self, node: ast.While) -> ast.AST:
        node.body = [self._budget_stmt(), *node.body]
        return self.generic_visit(node)

    def visit_For(self, node: ast.For) -> ast.AST:
        node.body = [self._budget_stmt(), *node.body]
        return self.generic_visit(node)


def _make_budget_checker() -> Any:
    counter = {"value": 0}

    def check() -> None:
        counter["value"] += 1
        if counter["value"] > MAX_BUDGET:
            raise SandboxError(f"执行步数超过上限（{MAX_BUDGET}），疑似死循环，已终止")

    return check


def validate_restricted(code: str) -> None:
    """仅做语法与 AST 白名单校验，不执行代码（用于配置检查等场景）。"""
    try:
        tree = ast.parse(code, mode="exec")
    except SyntaxError as exc:
        raise SandboxError(f"语法错误：{exc.msg}（第 {exc.lineno} 行）") from exc
    _Validator().visit(tree)


def exec_restricted(code: str, namespace: dict[str, Any]) -> None:
    """在受限沙箱中执行一段 logic 代码，结果写回 namespace。"""
    try:
        tree = ast.parse(code, mode="exec")
    except SyntaxError as exc:
        raise SandboxError(f"语法错误：{exc.msg}（第 {exc.lineno} 行）") from exc

    _Validator().visit(tree)
    tree = _BudgetInjector().visit(tree)
    ast.fix_missing_locations(tree)

    namespace["__budget_check"] = _make_budget_checker()
    namespace["__builtins__"] = SAFE_BUILTINS
    namespace.update(SAFE_FUNCTIONS)
    try:
        exec(compile(tree, "<logic>", "exec"), namespace)
    except SandboxError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise SandboxError(f"执行失败：{type(exc).__name__}: {exc}") from exc
    finally:
        # 清理注入的运行时键（函数对象不可 JSON 序列化，也不能泄漏给状态）
        for key in list(SAFE_FUNCTIONS) + ["__budget_check", "__builtins__"]:
            namespace.pop(key, None)
