"""Central Learnora AI gateway.

AI features select a named profile for response settings. Provider and model
routing are pinned to Learnora's approved free-only OpenRouter route.
Feature code must not hard-code an LLM model.
"""

import json
import os
import time
from typing import Any

import httpx

from routers.auth import supabase

DEFAULT_PROVIDER = "openrouter"
DEFAULT_MODEL = "openrouter/free"
DEFAULT_BASE_URL = "https://openrouter.ai/api/v1"

PROFILE_DEFAULTS = {
    "tutor": {"provider_key": "openrouter", "model": "openrouter/free", "temperature": 0.3, "max_output_tokens": 1200},
    "coach": {"provider_key": "openrouter", "model": "openrouter/free", "temperature": 0.3, "max_output_tokens": 1200},
    "practice": {"provider_key": "openrouter", "model": "openrouter/free", "temperature": 0.3, "max_output_tokens": 1200},
    "project": {"provider_key": "openrouter", "model": "openrouter/free", "temperature": 0.3, "max_output_tokens": 1400},
    "instructor": {"provider_key": "openrouter", "model": "openrouter/free", "temperature": 0.3, "max_output_tokens": 1400},
    "organisation": {"provider_key": "openrouter", "model": "openrouter/free", "temperature": 0.3, "max_output_tokens": 1400},
    "contract_drafting": {"provider_key": "openrouter", "model": "openrouter/free", "temperature": 0.1, "max_output_tokens": 8000},
    "content_generation": {"provider_key": "openrouter", "model": "openrouter/free", "temperature": 0.3, "max_output_tokens": 2000},
    "advanced_reasoning": {"provider_key": "openrouter", "model": "openrouter/free", "temperature": 0.2, "max_output_tokens": 2000},
}


def _profile(profile_key: str) -> dict[str, Any]:
    defaults = PROFILE_DEFAULTS.get(profile_key, PROFILE_DEFAULTS["tutor"]).copy()
    try:
        result = (
            supabase.table("learnora_ai_profiles")
            .select(
                "profile_key,provider_key,model,fallback_provider_key,"
                "fallback_model,temperature,max_output_tokens,enabled,config"
            )
            .eq("profile_key", profile_key)
            .limit(1)
            .execute()
        )
        if result.data:
            row = result.data[0]
            defaults.update({k: v for k, v in row.items() if v is not None})
    except Exception:
        pass
    return defaults


def resolve_profile(profile_key: str) -> dict[str, Any]:
    return _profile(profile_key)


def _provider(provider_key: str) -> dict[str, Any]:
    try:
        result = (
            supabase.table("learnora_ai_providers")
            .select(
                "provider_key,display_name,base_url,default_model,enabled,"
                "priority,config"
            )
            .eq("provider_key", provider_key)
            .limit(1)
            .execute()
        )
        if result.data:
            return result.data[0]
    except Exception:
        pass

    return {
        "provider_key": provider_key,
        "base_url": DEFAULT_BASE_URL,
        "default_model": DEFAULT_MODEL,
        "enabled": True,
        "config": {},
    }


def provider_configuration(profile_key: str) -> dict[str, Any]:
    profile = resolve_profile(profile_key)
    # Pheonix is intentionally restricted to the approved free OpenRouter route.
    # Database profile/provider settings cannot switch it to a paid model or endpoint.
    provider_key = DEFAULT_PROVIDER
    provider = _provider(DEFAULT_PROVIDER)

    return {
        "profile_key": profile_key,
        "provider_key": provider_key,
        "model": DEFAULT_MODEL,
        "fallback_provider_key": None,
        "fallback_model": None,
        "temperature": float(profile.get("temperature") or 0.3),
        "max_output_tokens": int(profile.get("max_output_tokens") or 1200),
        "enabled": bool(profile.get("enabled", True)) and bool(provider.get("enabled", True)),
        "base_url": DEFAULT_BASE_URL,
        "config": profile.get("config") or {},
    }


def _http_error_status(status_code: int) -> str:
    if status_code == 429:
        return "provider_rate_limited"
    if status_code in {401, 403}:
        return "provider_auth_error"
    if status_code in {408, 504}:
        return "timeout"
    if status_code >= 500:
        return "provider_unavailable"
    return "provider_error"


def _api_key(provider_key: str) -> str:
    if provider_key == "openrouter":
        return os.getenv("OPENROUTER_API_KEY", "").strip()
    return os.getenv(f"{provider_key.upper()}_API_KEY", "").strip()


async def _attempt(
    provider_key: str,
    model: str,
    messages: list[dict[str, str]],
    *,
    max_tokens: int,
    temperature: float,
    referer: str,
    title: str,
    timeout: float,
    on_token=None,
) -> dict[str, Any]:
    started = time.perf_counter()
    provider = _provider(provider_key)
    if not provider.get("enabled", True):
        return {"status": "provider_disabled", "provider": provider_key, "model": model}

    api_key = _api_key(provider_key)
    if not api_key:
        return {"status": "not_configured", "provider": provider_key, "model": model}

    if provider_key != "openrouter":
        return {"status": "unsupported_provider", "provider": provider_key, "model": model}

    base_url = DEFAULT_BASE_URL
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "HTTP-Referer": os.getenv("LEARNORA_AI_REFERER", referer),
        "X-Title": title,
    }
    payload = {
        "model": model,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
    }

    try:
        if on_token is not None:
            payload["stream"] = True
            payload["stream_options"] = {"include_usage": True}
            content_parts: list[str] = []
            usage: dict[str, Any] = {}
            stream_completed = False
            async with httpx.AsyncClient(timeout=timeout) as client:
                async with client.stream(
                    "POST",
                    base_url + "/chat/completions",
                    headers=headers,
                    json=payload,
                ) as response:
                    if response.status_code >= 400:
                        error_body = (await response.aread()).decode("utf-8", errors="replace")
                        return {
                            "status": _http_error_status(response.status_code),
                            "provider": provider_key,
                            "model": model,
                            "http_status": response.status_code,
                            "error": f"{provider_key} returned HTTP {response.status_code}: {error_body[:300]}",
                            "latency_ms": int((time.perf_counter() - started) * 1000),
                        }
                    async for line in response.aiter_lines():
                        if not line or not line.startswith("data:"):
                            continue
                        data = line[5:].strip()
                        if data == "[DONE]":
                            stream_completed = True
                            break
                        try:
                            chunk = json.loads(data)
                        except (TypeError, ValueError):
                            continue
                        if isinstance(chunk.get("usage"), dict):
                            usage = chunk["usage"]
                        choices = chunk.get("choices") or []
                        if not choices:
                            continue
                        delta = choices[0].get("delta") or {}
                        token = delta.get("content")
                        if isinstance(token, str) and token:
                            content_parts.append(token)
                            await on_token(token)
            content = "".join(content_parts)
            if not stream_completed:
                return {
                    "status": "incomplete_stream",
                    "provider": provider_key,
                    "model": model,
                    "error": "AI provider stream closed before its completion marker.",
                    "partial_content": content,
                    "latency_ms": int((time.perf_counter() - started) * 1000),
                }
            if not content:
                return {
                    "status": "empty_response",
                    "provider": provider_key,
                    "model": model,
                    "error": "AI provider returned no content.",
                    "latency_ms": int((time.perf_counter() - started) * 1000),
                }
            return {
                "status": "success",
                "content": content,
                "provider": provider_key,
                "model": model,
                "latency_ms": int((time.perf_counter() - started) * 1000),
                "usage": usage,
            }

        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(
                base_url + "/chat/completions",
                headers=headers,
                json=payload,
            )
        if response.status_code >= 400:
            return {
                "status": _http_error_status(response.status_code),
                "provider": provider_key,
                "model": model,
                "http_status": response.status_code,
                "error": f"{provider_key} returned HTTP {response.status_code}",
                "latency_ms": int((time.perf_counter() - started) * 1000),
            }

        data = response.json()
        content = ((data.get("choices") or [{}])[0].get("message") or {}).get("content")
        if not content:
            return {
                "status": "empty_response",
                "provider": provider_key,
                "model": model,
                "error": "AI provider returned no content.",
                "latency_ms": int((time.perf_counter() - started) * 1000),
            }

        return {
            "status": "success",
            "content": content,
            "provider": provider_key,
            "model": model,
            "latency_ms": int((time.perf_counter() - started) * 1000),
            "usage": data.get("usage") or {},
        }
    except httpx.TimeoutException as exc:
        return {
            "status": "timeout",
            "provider": provider_key,
            "model": model,
            "error": str(exc)[:500] or "AI provider request timed out.",
            "latency_ms": int((time.perf_counter() - started) * 1000),
        }
    except httpx.RequestError as exc:
        return {
            "status": "network_error",
            "provider": provider_key,
            "model": model,
            "error": str(exc)[:500] or "Unable to reach the AI provider.",
            "latency_ms": int((time.perf_counter() - started) * 1000),
        }
    except Exception as exc:
        return {
            "status": "error",
            "provider": provider_key,
            "model": model,
            "error": str(exc)[:500],
            "latency_ms": int((time.perf_counter() - started) * 1000),
        }


async def generate(
    profile_key: str,
    messages: list[dict[str, str]],
    *,
    max_output_tokens: int | None = None,
    temperature: float | None = None,
    referer: str = "https://learnora-me.vercel.app",
    title: str = "Learnora ME",
    timeout: float = 60,
    on_token=None,
) -> dict[str, Any]:
    config = provider_configuration(profile_key)

    if not config["enabled"]:
        return {
            "status": "disabled",
            "provider": config["provider_key"],
            "model": config["model"],
        }

    max_tokens = max_output_tokens or config["max_output_tokens"]
    temp = temperature if temperature is not None else config["temperature"]

    result = await _attempt(
        config["provider_key"],
        config["model"],
        messages,
        max_tokens=max_tokens,
        temperature=temp,
        referer=referer,
        title=title,
        timeout=timeout,
        on_token=on_token,
    )
    if result["status"] == "success":
        result["attempts"] = [{"status": "success", "attempt_type": "primary"}]
        result["fallback_used"] = False
        result["fallback_attempted"] = False
        return result

    result["attempts"] = [{
        "provider": result.get("provider"),
        "model": result.get("model"),
        "status": result.get("status"),
        "error": result.get("error"),
        "http_status": result.get("http_status"),
        "latency_ms": result.get("latency_ms"),
        "attempt_type": "primary",
    }]
    result["fallback_used"] = False
    result["fallback_attempted"] = False
    return result
