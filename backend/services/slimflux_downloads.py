"""Shared cumulative npm download totals through the latest published Monday."""
import asyncio
import re
from datetime import date, datetime, timedelta, timezone
from time import monotonic

import httpx

PACKAGES = ("video-server", "video-auth", "video-playback")
NAME = re.compile(r"\bslim[\s-]*flux\b", re.I)
METRIC = re.compile(r"\b(?:down[\s-]*loads?|downloaded|installs?|installations?|installed|npm (?:numbers|stats|statistics|count))\b", re.I)
_lock = asyncio.Lock()
INITIAL = (date(2026, 12, 21), (736, 777, 774))
_verified = INITIAL
_retry_after = 0


def asks_downloads(question, previous=""):
    if re.search(r"\bhow (?:to|do i|can i) (?:download|install)\b", question, re.I):
        return False
    named = NAME.search(question)
    followup = NAME.search(previous) and re.search(
        r"^(?:and |what about |how about |how many |what are )?(?:its |the |weekly |npm |total |latest )*(?:downloads?|installs?|this week|per package|breakdown)\b",
        question.strip(), re.I)
    if followup and (METRIC.search(question) or METRIC.search(previous)):
        return True
    if named:
        return bool(METRIC.search(question) or re.search(r"\bweekly (?:count|stats|numbers)\b", question, re.I))
    return bool(re.fullmatch(r"(?:your |latest |weekly |total )*npm downloads?[?.! ]*", question.strip(), re.I))


async def fetch_totals(today, previous, end):
    reported, previous_counts = previous
    counts = list(previous_counts)
    async with httpx.AsyncClient(timeout=5) as client:
        start = reported + timedelta(days=1)
        while start <= end:
            through = min(start + timedelta(days=363), end)

            async def count(package):
                name = f"@slimflux/{package}"

                async def get(period):
                    response = await client.get(f"https://api.npmjs.org/downloads/point/{period}/{name}")
                    response.raise_for_status()
                    data = response.json()
                    if not isinstance(data, dict):
                        raise ValueError("Invalid npm response")
                    return data

                data = {}
                if through == today - timedelta(days=1):
                    data = await get("last-week")
                    if data.get("end") != str(through):
                        raise ValueError("npm reporting delayed")
                if data.get("start") != str(start):
                    data = await get(f"{start}:{through}")
                if (data.get("package") != name or data.get("start") != str(start)
                        or data.get("end") != str(through) or type(data.get("downloads")) is not int
                        or data["downloads"] < 0):
                    raise ValueError("Incomplete npm counts")
                return data["downloads"]

            increments = await asyncio.gather(*(count(package) for package in PACKAGES), return_exceptions=True)
            for index, increment in enumerate(increments):
                if isinstance(increment, BaseException):
                    raise increment
                counts[index] += increment
            start = through + timedelta(days=1)
    return end, counts


async def download_stats():
    global _verified, _retry_after
    today = datetime.now(timezone.utc).date()
    end = today - timedelta(days=(today.weekday() - 1) % 7 + 1)
    async with _lock:
        if _verified[0] < end and monotonic() >= _retry_after:
            try:
                _verified = await asyncio.wait_for(fetch_totals(today, _verified, end), timeout=7)
            except (httpx.HTTPError, asyncio.TimeoutError, ValueError):
                _retry_after = monotonic() + 60
        reported, counts = _verified
    return {"end": str(reported), "total": sum(counts), "packages": dict(zip(PACKAGES, counts))}


async def download_record():
    stats = await download_stats()
    reported = date.fromisoformat(stats["end"])
    text = (f"SlimFlux has **{stats['total']:,} total npm downloads** across my three packages "
            f"as of {reported:%B} {reported.day}, {reported.year}.")
    return {"id": "home/slimflux-downloads", "title": "SlimFlux total npm downloads",
            "source": "home", "section": "slimflux-downloads", "match": "npm", "text": text,
            "downloads": stats}
