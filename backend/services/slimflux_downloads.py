"""Verified npm totals for the same Sunday–Saturday UTC week as the homepage."""
import asyncio
import re
from datetime import datetime, timedelta, timezone
from time import monotonic

import httpx

PACKAGES = ("video-server", "video-auth", "video-playback")
NAME = re.compile(r"\bslim[\s-]*flux\b", re.I)
METRIC = re.compile(r"\b(?:down[\s-]*loads?|downloaded|installs?|installations?|installed|npm (?:numbers|stats|statistics|count))\b", re.I)
_lock = asyncio.Lock()
_verified = None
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


async def fetch_week(today, end):
    start = end - timedelta(days=6)
    period = "last-week" if today.weekday() == 6 else f"{start}:{end}"
    async with httpx.AsyncClient(timeout=5) as client:
        async def count(package):
            name = f"@slimflux/{package}"
            response = await client.get(f"https://api.npmjs.org/downloads/point/{period}/{name}")
            response.raise_for_status()
            data = response.json()
            if (not isinstance(data, dict) or data.get("package") != name
                    or data.get("start") != str(start) or data.get("end") != str(end)
                    or type(data.get("downloads")) is not int or data["downloads"] < 0):
                raise ValueError("Incomplete npm week")
            return data["downloads"]

        return await asyncio.gather(*(count(pkg) for pkg in PACKAGES))


async def download_record():
    global _verified, _retry_after
    today = datetime.now(timezone.utc).date()
    end = today - timedelta(days=(today.weekday() + 1) % 7 + 1)
    async with _lock:
        if (not _verified or _verified[0] != end) and monotonic() >= _retry_after:
            try:
                counts = await asyncio.wait_for(fetch_week(today, end), timeout=7)
                _verified = (end, counts)
            except (httpx.HTTPError, asyncio.TimeoutError, ValueError):
                _retry_after = monotonic() + 60

    text = ""
    if not _verified or _verified[0] != end:
        text = "I couldn’t verify the latest full week on npm. "
    if _verified:
        reported, counts = _verified
        start = reported - timedelta(days=6)
        text += (f"My three SlimFlux packages recorded **{sum(counts):,} npm downloads** "
                 f"from {start:%d %b %Y} to {reported:%d %b %Y} (UTC).\n\n")
        text += "\n".join(f"- @slimflux/{pkg} — {n:,}" for pkg, n in zip(PACKAGES, counts))
    return {"id": "home/slimflux-downloads", "title": "SlimFlux weekly npm downloads",
            "source": "home", "section": "slimflux-downloads", "match": "npm", "text": text.strip()}
