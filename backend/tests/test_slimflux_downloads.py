from datetime import datetime, timezone
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, patch

import httpx
from fastapi import Request
from routes import assistant
from services import slimflux_downloads as npm


class CumulativeDownloads(IsolatedAsyncioTestCase):
    def test_intent(self):
        for q in ("How many downloads does SlimFlux have?", "slim flux weekly downloads",
                  "SlimFlux npm stats", "SlimFlux download count this week"):
            self.assertTrue(npm.asks_downloads(q))
        self.assertTrue(npm.asks_downloads("How many downloads?", "What is SlimFlux?"))
        self.assertFalse(npm.asks_downloads("How do I install SlimFlux?"))
        self.assertFalse(npm.asks_downloads("React npm downloads"))

    async def test_shared_total_and_failure(self):
        async def get(url):
            if "registry.npmjs.org" in url:
                return httpx.Response(200, request=httpx.Request("GET", url), json={
                    "time": {"created": "2026-12-18T12:30:00.000Z"},
                })
            name = url.split("/@")[-1]
            last_week = "/last-week/" in url
            end = "2026-12-26" if last_week and name.endswith("auth") else (
                "2026-12-27" if last_week else "2026-12-26"
            )
            return httpx.Response(200, request=httpx.Request("GET", url), json={
                "package": "@" + name, "downloads": 601,
                "start": "2026-12-21" if last_week else "2026-12-18",
                "end": end,
            })

        client = AsyncMock()
        client.get.side_effect = get
        with patch.multiple(npm, _verified=None, _last_poll_day=None), patch.object(
            npm, "datetime"
        ) as clock, patch("httpx.AsyncClient") as factory, patch.object(assistant, "allow_prompt") as model:
            clock.now.return_value = datetime(2026, 12, 29, tzinfo=timezone.utc)
            factory.return_value.__aenter__.return_value = client
            result = await assistant.answer_question(
                assistant.Question(messages=[{"role": "user", "content": "SlimFlux total npm downloads?"}]),
                Request({"type": "http", "client": ("downloads", 1)}))
            self.assertIn("1,803 total npm downloads", result["answer"])
            self.assertIn("December 26, 2026", result["answer"])
            self.assertEqual(await assistant.slimflux_downloads(), result["downloads"])
            self.assertEqual((await npm.download_record())["text"], result["answer"])
            self.assertEqual(client.get.await_count, 9)
            model.assert_not_called()
            clock.now.return_value = datetime(2027, 1, 6, tzinfo=timezone.utc)
            client.get.side_effect = httpx.ConnectError("npm offline")
            stale = await npm.download_record()
            self.assertEqual(client.get.await_count, 12)
            self.assertEqual(stale["downloads"], result["downloads"])
            self.assertEqual(stale["text"], result["answer"])
            self.assertEqual(await assistant.slimflux_downloads(), result["downloads"])
            self.assertEqual(client.get.await_count, 12)
            with patch.multiple(npm, _verified=None, _last_poll_day=None):
                unavailable = await npm.download_record()
                self.assertIsNone(unavailable["downloads"])
                self.assertIn("verify", unavailable["text"])
                self.assertIsNone(await assistant.slimflux_downloads())
                self.assertEqual(client.get.await_count, 15)
