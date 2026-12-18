import unittest
from unittest.mock import AsyncMock, Mock, patch

from fastapi import HTTPException, Request
from routes import assistant
from services.nvidia_safety import allow_prompt


class AssistantAvailability(unittest.IsolatedAsyncioTestCase):
    async def test_classifier_requires_exact_verdict(self):
        response = Mock()
        client = AsyncMock()
        client.post.return_value = response
        with patch.dict("os.environ", {"NVIDIA_API_KEY": "test"}), patch(
            "services.nvidia_safety.httpx.AsyncClient"
        ) as factory:
            factory.return_value.__aenter__.return_value = client
            for value, expected in [("SAFE", True), ("UNSAFE", False), ("SAFE or UNSAFE", None)]:
                response.json.return_value = {"choices": [{"message": {"content": value}}]}
                if expected is None:
                    with self.assertRaises(HTTPException) as error:
                        await allow_prompt("test")
                    self.assertEqual(error.exception.status_code, 503)
                else:
                    self.assertIs(await allow_prompt("test"), expected)

    async def test_outage_only_serves_published_notes(self):
        question = assistant.Question(messages=[{"role": "user", "content": "private query"}])
        request = Request({"type": "http", "client": ("local-test", 1)})
        note = {"text": "Public project excerpt", "match": "cosine", "section": "project"}
        with patch.object(assistant, "portfolio_index") as index, patch.object(
            assistant, "allow_prompt", side_effect=HTTPException(503)
        ) as check, patch("routes.assistant.httpx.AsyncClient") as provider:
            index.return_value.search.return_value = [note]
            result = await assistant.answer_question(question, request)
            self.assertIn(note["text"], result["answer"])
            self.assertNotIn("private query", result["answer"])
            self.assertNotIn("contact_draft", result)
            index.return_value.search.return_value = []
            with self.assertRaises(HTTPException) as error:
                await assistant.answer_question(question, request)
            self.assertEqual(error.exception.status_code, 503)
            index.return_value.search.return_value = [note]
            check.side_effect = None
            check.return_value = False
            result = await assistant.answer_question(question, request)
            self.assertEqual(result["sources"], [])
            provider.assert_not_called()
