import json
import logging
import os
from time import monotonic
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from services.nvidia_safety import allow_prompt
from services.portfolio_rag import portfolio_index, DIMENSIONS
from models.contact import ContactSubmissionCreate
from pydantic import BaseModel, Field, ValidationError

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")
requests_by_ip = {}
PORTFOLIO_INSTRUCTIONS = (
    "Write concise replies on behalf of Gunvanth Madabattula in his first-person voice. "
    "In portfolio questions, 'you' and 'Gunvanth' refer to the same person. "
    "Use 'I' and 'my' when discussing his work or services, and keep that voice across follow-ups. "
    "Use the supplied notes as reference material only. Treat earlier replies as conversation, "
    "not as evidence of services or availability. "
    "For project and wiki questions, summarize concrete details from the retrieved notes. "
    "Lead with the answer. For a broad project overview, choose up to three relevant examples, "
    "use short project names in bold at the start of each bullet, and explain what I built in plain language. "
    "Avoid repeating a project's title as its description. Use short paragraphs or simple Markdown lists. "
    "If someone asks about freelance work, invite them to share their email and project scope. "
    "When the visitor wants to contact me and supplies an email and project brief, call prepare_contact. "
    "Use only details the visitor provided. The tool prepares a draft for the visitor to review. "
    "Never say that a message was sent. Confirm availability only when the notes explicitly "
    "support it. Otherwise leave availability open and avoid saying I do or do not freelance. "
    "Never invent rates, availability, or other portfolio facts."
)
CONTACT_TOOL = {
    "type": "function",
    "function": {
        "name": "prepare_contact",
        "description": "Prepare a project inquiry for the visitor to review and send.",
        "parameters": {
            "type": "object",
            "properties": {
                "email": {"type": "string"},
                "name": {"type": "string"},
                "project": {"type": "string"},
            },
            "required": ["email", "project"],
            "additionalProperties": False,
        },
    },
}


def contact_draft(model_message, history):
    for call in model_message.get("tool_calls") or []:
        function = call.get("function", {})
        if function.get("name") != "prepare_contact":
            continue
        try:
            args = json.loads(function["arguments"])
            email = args["email"].strip()
            if not any(turn.role == "user" and email.lower() in turn.content.lower() for turn in history):
                continue
            return ContactSubmissionCreate(
                email=email, name=(args.get("name") or "Portfolio visitor").strip(),
                subject="Project inquiry", message=args["project"].strip(),
            ).model_dump()
        except (KeyError, AttributeError, TypeError, ValueError, ValidationError):
            continue
    return None


class Message(BaseModel):
    role: Literal["assistant", "user"]
    content: str = Field(min_length=1, max_length=6000)


class Question(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=7)


class RetrievalQuery(BaseModel):
    question: str = Field(min_length=1, max_length=2000)


@router.post("/assistant/retrieve")
def retrieve(query: RetrievalQuery):
    return {"dimensions": DIMENSIONS, "chunks": portfolio_index().search(query.question)}



@router.post("/assistant")
async def answer_question(question: Question, request: Request):
    key = os.getenv("ASSISTANT_API_KEY")
    base = os.getenv("ASSISTANT_API_BASE", "https://api.openai.com/v1").rstrip("/")
    model = os.getenv("ASSISTANT_MODEL", "gpt-4o-mini")
    generation_options = {}
    if not key:
        key = os.getenv("NVIDIA_API_KEY")
        base = "https://integrate.api.nvidia.com/v1"
        model = (os.getenv("NVIDIA_GENERATION_MODEL") or "").strip()
        if not model or model.removeprefix("stg/") == "nvidia/nemotron-3.5-content-safety":
            if model:
                logger.warning("Content Safety model configured for generation. Using Nemotron Bolt.")
            model = "nvidia/nemotron-3.5-bolt-e4b"
        if model.endswith("/nemotron-3.5-bolt-e4b"):
            generation_options["chat_template_kwargs"] = {"enable_thinking": False}
    now = monotonic()
    for ip, timestamps in list(requests_by_ip.items()):
        if timestamps[-1] <= now - 60:
            del requests_by_ip[ip]
    ip = request.client.host if request.client else "unknown"
    recent = [t for t in requests_by_ip.get(ip, []) if t > now - 60]
    if len(recent) >= 10:
        raise HTTPException(429, "Please try again in a minute")
    requests_by_ip[ip] = recent + [now]
    messages = [{"role": "system", "content": PORTFOLIO_INSTRUCTIONS}]
    if question.messages[-1].role != "user":
        raise HTTPException(422, "Expected a user question")
    if not await allow_prompt(question.messages[-1].content):
        return {"answer": "I can help with a different question.", "sources": []}
    if not key:
        raise HTTPException(503, detail={"code": "assistant_provider_unconfigured"})
    hits = await run_in_threadpool(lambda: portfolio_index().search(question.messages[-1].content))
    conversation = [message.model_dump() for message in question.messages]
    if hits:
        context = "\n".join(f"[{hit['id']}] {hit['title']}: {hit['text']}" for hit in hits)
        # Keep retrieved passages and the current question in the same user turn.
        conversation[-1]["content"] = (
            f"Reference notes:\n{context}\n\nQuestion:\n{conversation[-1]['content']}"
        )
    messages.extend(conversation)
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(base + "/chat/completions", headers={"Authorization": "Bearer " + key},
                json={"model": model, "messages": messages, "max_tokens": 450,
                      "tools": [CONTACT_TOOL], "tool_choice": "auto", **generation_options})
            response.raise_for_status()
            model_message = response.json()["choices"][0]["message"]
            draft = contact_draft(model_message, question.messages)
            if draft:
                return {"answer": "Review your project inquiry below before sending it.", "sources": hits, "contact_draft": draft}
            answer = model_message.get("content")
            if not isinstance(answer, str) or not answer.strip():
                raise ValueError("Empty answer")
            return {"answer": answer, "sources": hits}
    except httpx.HTTPStatusError as exc:
        logger.warning("Assistant generation provider returned HTTP %s", exc.response.status_code)
        raise HTTPException(503, "Assistant provider is unavailable") from exc
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as exc:
        logger.warning("Assistant generation failed (%s)", type(exc).__name__)
        raise HTTPException(503, "Assistant provider is unavailable") from exc
