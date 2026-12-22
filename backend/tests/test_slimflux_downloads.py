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
            name = url.split("/@")[-1]
            return httpx.Response(200, request=httpx.Request("GET", url), json={
                "package": "@" + name, "downloads": 601,
                "start": "2026-12-22", "end": "2026-12-28",
            })

        client = AsyncMock()
        client.get.side_effect = get
        with patch.multiple(npm, _verified=npm.INITIAL, _retry_after=0), patch.object(
            npm, "datetime"
        ) as clock, patch("httpx.AsyncClient") as factory, patch.object(assistant, "allow_prompt") as model:
            clock.now.return_value = datetime(2026, 12, 29, tzinfo=timezone.utc)
            factory.return_value.__aenter__.return_value = client
            result = await assistant.answer_question(
                assistant.Question(messages=[{"role": "user", "content": "SlimFlux total npm downloads?"}]),
                Request({"type": "http", "client": ("downloads", 1)}))
            self.assertIn("4,090 total npm downloads", result["answer"])
            self.assertIn("December 28, 2026", result["answer"])
            self.assertEqual(await assistant.slimflux_downloads(), result["downloads"])
            self.assertEqual((await npm.download_record())["text"], result["answer"])
            self.assertEqual(client.get.await_count, 3)
            model.assert_not_called()
            clock.now.return_value = datetime(2027, 1, 5, tzinfo=timezone.utc)
            stale = await npm.download_record()
            self.assertEqual(stale["downloads"], result["downloads"])
            self.assertEqual(stale["text"], result["answer"])
