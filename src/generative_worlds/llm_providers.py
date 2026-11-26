"""Multi-provider LLM adapter for Gemini, Open-Source (Ollama/OpenAI-compatible), and Offline Mode."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Any


@dataclass
class ProviderResponse:
    """Normalized response returned by any LLM provider."""

    provider_used: str
    model_name: str
    raw_text: str
    is_live_llm: bool
    error: str | None = None


def get_available_providers() -> dict[str, Any]:
    """Report which live LLM providers are configured via environment variables."""
    gemini_key = bool(os.getenv("GEMINI_API_KEY"))
    openai_key = bool(os.getenv("OPENAI_API_KEY") or os.getenv("OPENROUTER_API_KEY"))
    ollama_url = os.getenv("OLLAMA_URL", "http://localhost:11434")
    ollama_alive = _check_ollama(ollama_url)
    return {
        "gemini": {"configured": gemini_key, "model": os.getenv("GEMINI_MODEL", "gemini-2.5-flash")},
        "ollama": {"configured": ollama_alive, "url": ollama_url, "model": os.getenv("OLLAMA_MODEL", "llama3.1")},
        "openai_compatible": {"configured": openai_key, "model": os.getenv("OPENAI_MODEL", "mistralai/mistral-7b-instruct")},
        "deterministic_compiler": {"configured": True, "model": "RAG-Spatial-Compiler-v2"},
    }


def _check_ollama(base_url: str) -> bool:
    try:
        req = urllib.request.Request(f"{base_url.rstrip('/')}/api/tags", method="GET")
        with urllib.request.urlopen(req, timeout=0.6) as resp:
            return resp.status == 200
    except Exception:
        return False


def call_llm(prompt: str, preferred_provider: str = "auto", json_mode: bool = True) -> ProviderResponse:
    """Invoke Gemini, Ollama/Open-Source, or signal fallback to the local deterministic compiler."""
    provider = preferred_provider.lower().strip()

    if provider in {"auto", "gemini"} and os.getenv("GEMINI_API_KEY"):
        res = _call_gemini(prompt, json_mode=json_mode)
        if not res.error:
            return res
        if provider == "gemini":
            return res

    if provider in {"auto", "ollama", "opensource"}:
        ollama_url = os.getenv("OLLAMA_URL", "http://localhost:11434")
        if _check_ollama(ollama_url):
            res = _call_ollama(prompt, base_url=ollama_url, json_mode=json_mode)
            if not res.error:
                return res
            if provider in {"ollama", "opensource"}:
                return res

    if provider in {"auto", "openai", "openrouter", "opensource"} and (
        os.getenv("OPENROUTER_API_KEY") or os.getenv("OPENAI_API_KEY")
    ):
        res = _call_openai_compatible(prompt, json_mode=json_mode)
        if not res.error:
            return res
        if provider in {"openai", "openrouter", "opensource"}:
            return res

    return ProviderResponse(
        provider_used="deterministic_compiler",
        model_name="RAG-Spatial-Compiler-v2",
        raw_text="",
        is_live_llm=False,
        error="No live API key/Ollama daemon active; using built-in deterministic RAG compiler.",
    )


def _call_gemini(prompt: str, json_mode: bool = True) -> ProviderResponse:
    api_key = os.getenv("GEMINI_API_KEY", "")
    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"

    gen_cfg: dict[str, Any] = {"temperature": 0.25}
    if json_mode:
        gen_cfg["responseMimeType"] = "application/json"

    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": gen_cfg,
    }
    try:
        data = _post_json(url, payload, headers={"Content-Type": "application/json"})
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        return ProviderResponse(provider_used="gemini", model_name=model, raw_text=text, is_live_llm=True)
    except Exception as exc:
        return ProviderResponse(
            provider_used="gemini", model_name=model, raw_text="", is_live_llm=False, error=str(exc)
        )


def _call_ollama(prompt: str, base_url: str, json_mode: bool = True) -> ProviderResponse:
    model = os.getenv("OLLAMA_MODEL", "llama3.1")
    url = f"{base_url.rstrip('/')}/api/generate"
    payload: dict[str, Any] = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "options": {"temperature": 0.25},
    }
    if json_mode:
        payload["format"] = "json"
    try:
        data = _post_json(url, payload, headers={"Content-Type": "application/json"}, timeout=30)
        return ProviderResponse(
            provider_used="ollama",
            model_name=model,
            raw_text=data.get("response", ""),
            is_live_llm=True,
        )
    except Exception as exc:
        return ProviderResponse(
            provider_used="ollama", model_name=model, raw_text="", is_live_llm=False, error=str(exc)
        )


def _call_openai_compatible(prompt: str, json_mode: bool = True) -> ProviderResponse:
    openrouter_key = os.getenv("OPENROUTER_API_KEY")
    api_key = openrouter_key or os.getenv("OPENAI_API_KEY", "")
    base_url = (
        "https://openrouter.ai/api/v1/chat/completions"
        if openrouter_key
        else os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1/chat/completions")
    )
    model = os.getenv("OPENAI_MODEL", "mistralai/mistral-7b-instruct" if openrouter_key else "gpt-4o-mini")
    payload: dict[str, Any] = {
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0.25,
    }
    if json_mode and not openrouter_key:
        payload["response_format"] = {"type": "json_object"}
    try:
        data = _post_json(
            base_url,
            payload,
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
        )
        text = data["choices"][0]["message"]["content"]
        return ProviderResponse(provider_used="openai_compatible", model_name=model, raw_text=text, is_live_llm=True)
    except Exception as exc:
        return ProviderResponse(
            provider_used="openai_compatible", model_name=model, raw_text="", is_live_llm=False, error=str(exc)
        )


def _post_json(url: str, payload: dict[str, Any], headers: dict[str, str], timeout: int = 20) -> dict[str, Any]:
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))
