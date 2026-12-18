import asyncio
import httpx
import unittest
from unittest.mock import AsyncMock, Mock, patch

from fastapi import HTTPException, Request
from routes import assistant
from services.assistant_provider import allow_prompt


class AssistantAvailability(unittest.IsolatedAsyncioTestCase):
    async def test_classifier_requires_exact_verdict(self):
        response = Mock()
        client = AsyncMock()
        client.post.return_value = response
        with patch.dict("os.environ", {"NVIDIA_API_KEY": "test", "BANSOS_API_KEY": ""}), patch(
            "services.assistant_provider.httpx.AsyncClient"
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

    async def test_gateway_masks_email_and_restores_draft_locally(self):
        email = "client@example.org"
        question = assistant.Question(messages=[{"role": "user", "content": f"Contact me at {email} about a search app"}])
        request = Request({"type": "http", "client": ("draft-test", 1)})
        client = AsyncMock()
        verdict, draft = Mock(), Mock()
        verdict.json.return_value = {"choices": [{"message": {"content": "SAFE"}}]}
        draft.json.return_value = {"choices": [{"message": {"tool_calls": [{"function": {
            "name": "prepare_contact",
            "arguments": '{"email":"visitor0@example.invalid","project":"Build a search app"}',
        }}]}}]}
        client.post.side_effect = [verdict, draft]
        with patch.dict("os.environ", {"BANSOS_API_KEY": "test", "NVIDIA_API_KEY": ""}), patch(
            "routes.assistant.portfolio_index"
        ) as index, patch("httpx.AsyncClient") as factory:
            index.return_value.search.return_value = []
            factory.return_value.__aenter__.return_value = client
            result = await assistant.answer_question(question, request)
        self.assertEqual(result["contact_draft"]["email"], email)
        self.assertEqual(client.post.await_count, 2)
        for call in client.post.await_args_list:
            self.assertEqual(call.args[0], "https://bansos.gratis/v1/chat/completions")
            self.assertEqual(call.kwargs["headers"]["Authorization"], "Bearer test")
            self.assertNotIn(email, str(call.kwargs["json"]))

    @patch.dict("os.environ", {"NVIDIA_API_KEY": "primary", "BANSOS_API_KEY": "secondary"})
    async def test_failover_and_deadline(self):
        async def slow(*args, **kwargs):
            await asyncio.sleep(1)

        for failure in (httpx.ReadTimeout("slow"), httpx.Response(503, request=httpx.Request("POST", "https://test")),
                        httpx.Response(200, json={"choices": []}, request=httpx.Request("POST", "https://test")), slow):
            client = AsyncMock()
            reply = Mock()
            reply.json.return_value = {"choices": [{"message": {"content": "OK"}}]}
            async def respond(url, **kwargs):
                if "bansos" in url:
                    return reply
                if failure is slow:
                    return await slow()
                if isinstance(failure, Exception):
                    raise failure
                return failure
            client.post.side_effect = respond
            with patch("services.assistant_provider.ANSWER_SECONDS", 0.02):
                result = await assistant.complete(client, {"messages": []})
            self.assertEqual(result["content"], "OK")
            first, second = client.post.await_args_list
            self.assertEqual(first.args[0], "https://integrate.api.nvidia.com/v1/chat/completions")
            self.assertEqual(first.kwargs["headers"]["Authorization"], "Bearer primary")
            self.assertEqual(second.args[0], "https://bansos.gratis/v1/chat/completions")
            self.assertEqual(second.kwargs["headers"]["Authorization"], "Bearer secondary")
            self.assertEqual(second.kwargs["json"]["model"], "glm-5.4")
            self.assertNotIn("chat_template_kwargs", second.kwargs["json"])

    @patch.dict("os.environ", {"NVIDIA_API_KEY": "primary", "BANSOS_API_KEY": "secondary"})
    async def test_never_retry_success_or_refusal(self):
        for value in ["SAFE", "UNSAFE"]:
            client = AsyncMock()
            reply = Mock()
            reply.json.return_value = {"choices": [{"message": {"content": value}}]}
            client.post.return_value = reply
            self.assertEqual(await assistant.complete(client, {}, screening=True), value == "SAFE")
            client.post.assert_awaited_once()
