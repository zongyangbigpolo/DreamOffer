#!/usr/bin/env python3
"""AI resume optimization helpers for DreamOffer.

The module intentionally talks only to user-configured model endpoints. It does
not ship a default cloud key and does not upload anything unless the user
explicitly configures a provider in the desktop app.
"""

import json
import re
from typing import Any

try:
    import requests
except ImportError:  # desktop_api reports a clear dependency error before use
    requests = None


SYSTEM_PROMPT = """你是 DreamOffer 的本地化求职简历优化助手。

硬性规则：
1. 不得虚构用户没有提供的公司、项目、学历、证书、年限、数据结果。
2. 可以在不改变事实的前提下重写表达、突出关键词、调整顺序、增强量化意识。
3. 如果 JD 要求与简历缺口明显，必须在 warnings 里提示“需要用户补充真实经历”，不要编造。
4. 输出必须是严格 JSON，不要 Markdown，不要代码块。
"""


def build_user_prompt(resume: dict[str, Any], job: dict[str, Any], market_summary: str = "") -> str:
    return json.dumps(
        {
            "task": "根据目标岗位 JD 优化中文简历，并给出匹配分析。",
            "output_schema": {
                "profile": {
                    "name": "保持原姓名",
                    "role": "更贴合 JD 的目标岗位",
                    "phone": "保持原电话",
                    "email": "保持原邮箱",
                    "summary": "120-180 字中文个人简介",
                },
                "skills": ["技能关键词，8-16 个"],
                "experiences": [
                    {
                        "company": "保持原公司名",
                        "title": "保持或轻微优化职位名",
                        "period": "保持原时间",
                        "bullets": ["每段 2-5 条，强调 JD 匹配点，不虚构"],
                    }
                ],
                "projects": [
                    {
                        "name": "项目名",
                        "role": "角色",
                        "bullets": ["项目亮点，不虚构"],
                    }
                ],
                "matchReport": {
                    "score": "0-100 的整数",
                    "strengths": ["匹配优势"],
                    "gaps": ["缺口"],
                    "keywords": ["建议放入简历的 JD 关键词"],
                },
                "interviewPrep": ["面试准备建议"],
                "warnings": ["事实缺口或风险提示"],
            },
            "resume": resume,
            "target_job": job,
            "market_summary": market_summary,
        },
        ensure_ascii=False,
        indent=2,
    )


def _extract_json_object(text: str) -> dict[str, Any]:
    raw = text.strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", raw, flags=re.S)
        if not match:
            raise ValueError("AI response was not JSON") from None
        parsed = json.loads(match.group(0))
    if not isinstance(parsed, dict):
        raise ValueError("AI response JSON must be an object")
    return parsed


def _require_requests():
    if requests is None:
        raise RuntimeError("missing Python dependency: requests")


def call_openai_compatible(config: dict[str, Any], messages: list[dict[str, str]]) -> str:
    _require_requests()
    base_url = str(config.get("baseUrl") or "").strip().rstrip("/")
    api_key = str(config.get("apiKey") or "").strip()
    model = str(config.get("model") or "").strip()
    if not base_url:
        raise ValueError("AI baseUrl is required")
    if not model:
        raise ValueError("AI model is required")
    if not api_key:
        raise ValueError("AI apiKey is required for OpenAI-compatible providers")

    url = base_url if base_url.endswith("/chat/completions") else f"{base_url}/v1/chat/completions"
    response = requests.post(
        url,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "model": model,
            "messages": messages,
            "temperature": float(config.get("temperature", 0.2)),
            "response_format": {"type": "json_object"},
        },
        timeout=int(config.get("timeout", 120)),
    )
    if response.status_code >= 400:
        raise RuntimeError(f"AI provider returned HTTP {response.status_code}: {response.text[:500]}")
    payload = response.json()
    try:
        return payload["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError):
        raise RuntimeError("AI provider response did not include choices[0].message.content") from None


def call_ollama(config: dict[str, Any], messages: list[dict[str, str]]) -> str:
    _require_requests()
    base_url = str(config.get("baseUrl") or "http://127.0.0.1:11434").strip().rstrip("/")
    model = str(config.get("model") or "").strip()
    if not model:
        raise ValueError("Ollama model is required")

    response = requests.post(
        f"{base_url}/api/chat",
        json={
            "model": model,
            "messages": messages,
            "stream": False,
            "format": "json",
            "options": {"temperature": float(config.get("temperature", 0.2))},
        },
        timeout=int(config.get("timeout", 180)),
    )
    if response.status_code >= 400:
        raise RuntimeError(f"Ollama returned HTTP {response.status_code}: {response.text[:500]}")
    payload = response.json()
    try:
        return payload["message"]["content"]
    except (KeyError, TypeError):
        raise RuntimeError("Ollama response did not include message.content") from None


def optimize_resume(payload: dict[str, Any]) -> dict[str, Any]:
    resume = payload.get("resume")
    job = payload.get("job")
    if not isinstance(resume, dict):
        raise ValueError("resume must be an object")
    if not isinstance(job, dict):
        raise ValueError("job must be an object")

    config = payload.get("aiConfig") or {}
    if not isinstance(config, dict):
        raise ValueError("aiConfig must be an object")

    market_summary = str(payload.get("marketSummary") or "")
    user_prompt = build_user_prompt(resume, job, market_summary)
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]

    if bool(payload.get("dryRun")):
        return {
            "provider": config.get("provider") or "openai-compatible",
            "prompt": user_prompt,
            "messages": messages,
        }

    provider = str(config.get("provider") or "openai-compatible")
    if provider == "ollama":
        content = call_ollama(config, messages)
    elif provider == "openai-compatible":
        content = call_openai_compatible(config, messages)
    else:
        raise ValueError("provider must be openai-compatible or ollama")

    optimized = _extract_json_object(content)
    return {
        "provider": provider,
        "optimized": optimized,
        "raw": content,
    }
