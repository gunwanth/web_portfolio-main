import os

import httpx
from fastapi import HTTPException


async def allow_prompt(prompt: str) -> bool:
    key = os.getenv("NVIDIA_API_KEY")
    if not key:
        return True
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            result = await client.post(
                "https://integrate.api.nvidia.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {key}"},
                json={
                    "model": "nvidia/nemotron-3.5-content-safety",
                    "messages": [{"role": "user", "content": prompt}],
                    "stream": False,
                    "max_tokens": 64,
                },
            )
            result.raise_for_status()
            content = result.json()["choices"][0]["message"]["content"]
            if isinstance(content, str):
                labels = [line.strip().lower() for line in content.splitlines()
                          if line.strip().lower().startswith("user safety:")]
                if labels == ["user safety: safe"]:
                    return True
                if labels == ["user safety: unsafe"]:
                    return False
            raise ValueError("Missing safety verdict")
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
        raise HTTPException(503, "Safety service unavailable") from exc
