"""Shared cumulative npm download totals through the latest date published for every package."""
import asyncio
import re
from datetime import date, datetime, timedelta, timezone

import httpx

PACKAGES = ("video-server", "video-auth", "video-playback")
NAME = re.compile(r"\bslim[\s-]*flux\b", re.I)
METRIC = re.compile(r"\b(?:down[\s-]*loads?|downloaded|installs?|installations?|installed|npm (?:numbers|stats|statistics|count))\b", re.I)
_lock = asyncio.Lock()
_verified = None
_last_poll_day = None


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
        if previous:
            reported, previous_counts = previous
            if end <= reported:
                return previous
            starts = [reported + timedelta(days=1)] * len(PACKAGES)
            counts = list(previous_counts)
        else:
            async def published_since(package):
                response = await client.get(f"https://registry.npmjs.org/@slimflux%2f{package}")
                response.raise_for_status()
                data = response.json()
                times = data.get("time") if isinstance(data, dict) else None
                created = times.get("created") if isinstance(times, dict) else None
                if not isinstance(created, str):
                    raise ValueError("Missing npm publication date")
                return date.fromisoformat(created[:10])

            starts = await asyncio.gather(*(published_since(package) for package in PACKAGES))
            counts = [0] * len(PACKAGES)

        async def count(package, window, start, total):
            while start <= end:
                through = min(start + timedelta(days=363), end)
                period = f"{start}:{through}"
                data = window
                if data["start"] != str(start) or data["end"] != str(through):
                    data = await get(package, period)
                if data["start"] != str(start) or data["end"] != str(through):
                    raise ValueError("Incomplete npm counts")
                total += data["downloads"]
                start = through + timedelta(days=1)
            return total

        counts = await asyncio.gather(
            *(count(*args) for args in zip(PACKAGES, windows, starts, counts))
        )
    return end, counts


async def download_stats():
    global _verified, _last_poll_day
    async with _lock:
        today = datetime.now(timezone.utc).date()
        needs_refresh = _verified is None or _verified[0] < today - timedelta(days=1)
        if needs_refresh and _last_poll_day != today:
            _last_poll_day = today
            try:
                _verified = await asyncio.wait_for(fetch_totals(today, _verified), timeout=10)
            except (httpx.HTTPError, asyncio.TimeoutError, ValueError):
                pass
        if _verified is None:
            return None
        reported, counts = _verified
    return {"end": str(reported), "total": sum(counts), "packages": dict(zip(PACKAGES, counts))}


async def download_record():
    stats = await download_stats()
    if stats is None:
        text = "I couldn’t verify SlimFlux’s npm download count right now."
    else:
        reported = date.fromisoformat(stats["end"])
        text = (f"SlimFlux has **{stats['total']:,} total npm downloads** across my three packages "
                f"as of {reported:%B} {reported.day}, {reported.year}.")
    return {"id": "home/slimflux-downloads", "title": "SlimFlux total npm downloads",
            "source": "home", "section": "slimflux-downloads", "match": "npm", "text": text,
            "downloads": stats}
