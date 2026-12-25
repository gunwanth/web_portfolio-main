"""Shared cumulative npm download totals through the latest date published for every package."""
import asyncio
import re
from datetime import date, datetime, timedelta, timezone
from time import monotonic

import httpx

PACKAGES = ("video-server", "video-auth", "video-playback")
NAME = re.compile(r"\bslim[\s-]*flux\b", re.I)
METRIC = re.compile(r"\b(?:down[\s-]*loads?|downloaded|installs?|installations?|installed|npm (?:numbers|stats|statistics|count))\b", re.I)
_lock = asyncio.Lock()
INITIAL = (date(2026, 12, 24), (775, 814, 811))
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


async def fetch_totals(today, previous):
    reported, previous_counts = previous
    counts = list(previous_counts)
    async with httpx.AsyncClient(timeout=5) as client:
        async def get(package, period):
            name = f"@slimflux/{package}"
            response = await client.get(f"https://api.npmjs.org/downloads/point/{period}/{name}")
            response.raise_for_status()
            data = response.json()
            if (not isinstance(data, dict) or data.get("package") != name
                    or type(data.get("downloads")) is not int or data["downloads"] < 0
                    or not isinstance(data.get("start"), str) or not isinstance(data.get("end"), str)):
                raise ValueError("Invalid npm response")
            return data

        windows = await asyncio.gather(*(get(package, "last-week") for package in PACKAGES))
        published = [date.fromisoformat(window["end"]) for window in windows]
        if max(published) >= today:
            raise ValueError("Invalid npm reporting date")
        end = min(published)
        if end <= reported:
            return previous

        start = reported + timedelta(days=1)
        while start <= end:
            through = min(start + timedelta(days=363), end)

            async def count(package, window):
                period = f"{start}:{through}"
                data = window
                if data["start"] != str(start) or data["end"] != str(through):
                    data = await get(package, period)
                if data["start"] != str(start) or data["end"] != str(through):
                    raise ValueError("Incomplete npm counts")
                return data["downloads"]

            increments = await asyncio.gather(
                *(count(package, window) for package, window in zip(PACKAGES, windows))
            )
            counts = [total + increment for total, increment in zip(counts, increments)]
            start = through + timedelta(days=1)
    return end, counts


async def download_stats():
    global _verified, _retry_after
    today = datetime.now(timezone.utc).date()
    async with _lock:
        if _verified[0] < today - timedelta(days=1) and monotonic() >= _retry_after:
            try:
                _verified = await asyncio.wait_for(fetch_totals(today, _verified), timeout=7)
            except (httpx.HTTPError, asyncio.TimeoutError, ValueError):
                pass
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
