"""DeepSeek API 客户端（OpenAI 兼容接口，基于标准库 urllib，无额外依赖）。"""

import json
import urllib.error
import urllib.request

from app.config.settings import settings


class DeepSeekError(Exception):
    """DeepSeek API 调用失败。"""


def chat_json(system_prompt: str, user_content: str, json_mode: bool = True) -> str:
    """调用 DeepSeek chat/completions，返回助手消息文本。

    json_mode=True 时开启 JSON 输出模式——注意 DeepSeek 要求此时 Prompt
    必须包含 "json" 字样；非 JSON 用途请传 json_mode=False。
    """
    if not settings.DEEPSEEK_API_KEY:
        raise DeepSeekError("未配置 DEEPSEEK_API_KEY")

    payload: dict = {
        "model": settings.DEEPSEEK_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ],
        "temperature": 0.2,
        "stream": False,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    url = f"{settings.DEEPSEEK_BASE_URL.rstrip('/')}/chat/completions"
    request = urllib.request.Request(
        url,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {settings.DEEPSEEK_API_KEY}",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            body = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise DeepSeekError(f"DeepSeek 接口返回 {exc.code}：{detail[:300]}") from exc
    except (urllib.error.URLError, TimeoutError) as exc:
        raise DeepSeekError(f"无法连接 DeepSeek 服务：{exc}") from exc
    except json.JSONDecodeError as exc:
        raise DeepSeekError("DeepSeek 返回内容不是合法 JSON") from exc

    try:
        return body["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise DeepSeekError("DeepSeek 响应结构异常") from exc
