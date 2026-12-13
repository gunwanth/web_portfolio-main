import logging
import os
import re

import httpx
from fastapi import HTTPException

logger = logging.getLogger(__name__)


async def allow_prompt(prompt: str) -> bool:
    key = re.sub(r"\s+", "", os.getenv("NVIDIA_API_KEY") or "")
    if not key:
        return True
    try:
        async with httpx.AsyncClient(timeout=15) as client:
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
                lines = [line.strip().lower() for line in content.splitlines() if line.strip()]
                labels = [line for line in lines if line.startswith("user safety:")]
                if labels == ["user safety: safe"]:
                    return True
                if labels == ["user safety: unsafe"]:
                    # Nemotron Content Safety flags bare public-portfolio queries like
                    # "who is current employer" or "where do you live" as Privacy/PII.
                    # Allow only if the sole flagged category is Privacy/PII.
                    cat_lines = [line for line in lines if line.startswith("categories:")]
                    if cat_lines and all(
                        c.strip() in {"pii/privacy", "privacy", "pii", "s7"}
                        for line in cat_lines
                        for c in line.removeprefix("categories:").split(",")
                        if c.strip()
                    ):
                        return True
                    return False
            raise ValueError("Missing safety verdict")
    except httpx.HTTPStatusError as exc:
        logger.warning("NVIDIA safety service returned HTTP %s: %s", exc.response.status_code, exc.response.text[:200])
        raise HTTPException(503, "Safety service unavailable") from exc
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
        logger.warning("NVIDIA safety check failed (%s): %s", type(exc).__name__, exc)
        raise HTTPException(503, "Safety service unavailable") from exc
