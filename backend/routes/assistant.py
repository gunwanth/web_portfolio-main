import json
import logging
import os
import re
from time import monotonic
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from services.nvidia_safety import allow_prompt
from services.portfolio_rag import MIN_COSINE, portfolio_index
from models.contact import ContactSubmissionCreate
from pydantic import BaseModel, Field, ValidationError

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")
requests_by_ip = {}
PROVIDER_IDENTITY = re.compile(
    r"\b(?:i am|i['’]m|i work|i was|my (?:name|employer) is|as an?)\b"
    r"[^.!?\n]{0,110}\b(?:(?:at|by|for|from) nvidia|nemotron|(?:large |ai |language )+model|ai assistant)\b"
    r"|\b(?:my employer is|i am|i['’]m) nvidia\b", re.I
)


OTHER_TITLE = re.compile(
    r"\b(?:i am|i['’]m|i work as|my (?:current )?(?:role|title|job title) is|gunvanth is|as an?)\s+"
    r"(?!(?:currently )?(?:an? )?ai engineer\b)(?:currently )?(?:an? )?(?:[\w-]+ ){0,4}(?:engineer|developer|scientist)\b", re.I
)


def conflicting_identity(text):
    plain = re.sub(r"[*_`]", "", text)
    wrong_city = re.search(r"\b(?:i['’]m|i am|i live|i work|i reside) (?:currently )?(?:based |located )?in (?:bangalore|bengaluru)\b", plain, re.I)
    return PROVIDER_IDENTITY.search(plain) or OTHER_TITLE.search(plain) or wrong_city


PORTFOLIO_INSTRUCTIONS = (
    "My only current job title is AI Engineer. Describe backend, product and full-stack work as tasks, never as my title. "
    "Speak as Gunvanth. Never substitute the AI provider's identity, training or employment for his biography. "
    "You are answering on behalf of Gunvanth Madabattula in his authentic, concise first-person voice ('I', 'my'). "
    "In portfolio questions, 'you' and 'Gunvanth' refer to the same person. Keep this first-person voice across all follow-ups. "
    "STRICT GROUNDING RULE: Treat the supplied Reference notes as your ONLY source of factual truth about my background, "
    "education, degree, college/university, CGPA, work experience, employers, skills, projects, metrics, certifications, and location. "
    "Treat earlier conversation turns as chat history only, NEVER as factual evidence. "
    "NEVER invent, guess, or extrapolate any university, degree, employer, project, date, rate, or number that is not explicitly stated in the Reference notes. "
    "If the Reference notes are empty or do not contain the requested detail, say plainly in first person that I don't have that detail in my portfolio notes, "
    "and invite the visitor to ask about my education, experience, skills, or projects—or share their email to get in touch. "
    "For project, experience, skills, and wiki questions, lead with a clear, direct answer using concrete details from the retrieved notes. "
    "For a broad project overview, choose up to three relevant examples, use short project names in bold at the start of each bullet, "
    "and explain what I built and its impact in plain language without repeating a project's title as its description. "
    "Use short paragraphs or simple Markdown lists. "
    "If someone asks about freelance work or hiring, invite them to share their email and project scope. "
    "When the visitor wants to contact me and supplies an email and project brief, call prepare_contact using only details the visitor provided. "
    "The tool prepares a draft for the visitor to review; never say that a message was already sent. "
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
    idx = portfolio_index()
    return {
        "dimensions": idx.dimensions,
        "chunk_count": len(idx.chunks),
        "min_cosine": MIN_COSINE,
        "whitened": True,
        "chunks": idx.search(query.question),
    }



@router.post("/assistant")
async def answer_question(question: Question, request: Request):
    key = re.sub(r"\s+", "", os.getenv("ASSISTANT_API_KEY") or "")
    base = os.getenv("ASSISTANT_API_BASE", "https://api.openai.com/v1").rstrip("/")
    model = os.getenv("ASSISTANT_MODEL", "gpt-4o-mini")
    generation_options = {}
    if not key:
        key = re.sub(r"\s+", "", os.getenv("NVIDIA_API_KEY") or "")
        base = "https://integrate.api.nvidia.com/v1"
        model = (os.getenv("NVIDIA_GENERATION_MODEL") or "").strip()
        non_generation_models = {
            "nvidia/nemotron-3.5-content-safety",
            "nvidia/nemotron-3.5-embed-8b",
        }
        if not model or model.removeprefix("stg/") in non_generation_models:
            if model:
                logger.warning("A non-generation NVIDIA model was configured. Using Nemotron Lightning.")
            model = "nvidia/nemotron-3.5-lightning-30b-a3b"
        if model.endswith(("/nemotron-3.5-bolt-e4b", "/nemotron-3.5-lightning-30b-a3b")):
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
    query = question.messages[-1].content
    previous = next((m.content for m in reversed(question.messages[:-1]) if m.role == "user"), "")
    index = await run_in_threadpool(portfolio_index)
    hits = await run_in_threadpool(index.search, query, previous)
    # Public record lookups only render indexed fields, never user input or generated text.
    if hits and hits[0]["match"] == "profile":
        records = {hit["section"]: hit for hit in hits}
        intro = records.get("profile", {}).get("introduction")
        if intro and "current-role" in records:
            return {"answer": f"{intro}\n\n{records['current-role']['text']}", "sources": hits}
    # These records already contain first-person facts or calculated dates.
    # Avoid letting chat history or the generation provider rewrite them.
    if hits and all(hit["match"] in {"education", "career-duration", "current-role", "location", "duties"} for hit in hits):
        return {"answer": "\n\n".join(hit.get("summary", hit["text"]) for hit in hits), "sources": hits}
    try:
        allowed = await allow_prompt(query)
    except HTTPException as exc:
        if exc.status_code != 503 or not hits:
            raise
        # Serve only published excerpts. No generation, user text or contact actions.
        excerpts = dict.fromkeys(hit["text"] for hit in hits)
        return {"answer": "Live chat is unavailable. From my portfolio\n\n" + "\n\n".join(excerpts),
                "sources": hits}
    if not allowed:
        return {"answer": "I can help with a different question.", "sources": []}
    if not key:
        raise HTTPException(503, detail={"code": "assistant_provider_unconfigured"})
    conversation = [message.model_dump() for message in question.messages
                    if message.role != "assistant" or not conflicting_identity(message.content)]
    identity = next((c["text"] for c in index.chunks if c["section"] == "current-role"), "")
    messages[0]["content"] += f" Verified current employment for first-person replies: {identity}"
    if hits:
        context = "\n".join(f"[{hit['id']}] {hit['title']}: {hit['text']}" for hit in hits)
        # Keep retrieved passages and the current question in the same user turn.
        conversation[-1]["content"] = (
            f"Reference notes (grounding truth — use ONLY these facts for claims about Gunvanth):\n"
            f"{context}\n\nQuestion:\n{conversation[-1]['content']}"
        )
    else:
        conversation[-1]["content"] = (
            "Reference notes:\n[NO MATCHING PORTFOLIO NOTES RETRIEVED ABOVE THRESHOLD]\n"
            "Do NOT invent any personal background, degree, university, employer, or project facts.\n\n"
            f"Question:\n{conversation[-1]['content']}"
        )
    messages.extend(conversation)
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(base + "/chat/completions", headers={"Authorization": "Bearer " + key},
                json={"model": model, "messages": messages, "max_tokens": 450, "temperature": 0.15,
                      "tools": [CONTACT_TOOL], "tool_choice": "auto", **generation_options})
            response.raise_for_status()
            model_message = response.json()["choices"][0]["message"]
            draft = contact_draft(model_message, question.messages)
            if draft:
                return {"answer": "Review your project inquiry below before sending it.", "sources": hits, "contact_draft": draft}
            answer = model_message.get("content")
            if not isinstance(answer, str) or not answer.strip():
                raise ValueError("Empty answer")
            if conflicting_identity(answer):
                records = {c["section"]: c for c in index.chunks}
                profile, role = records.get("profile", {}), records.get("current-role")
                if role and profile.get("introduction"):
                    return {"answer": f"{profile['introduction']}\n\n{role['text']}", "sources": [profile, role]}
                raise ValueError("Unsupported provider biography")
            return {"answer": answer, "sources": hits}
    except httpx.HTTPStatusError as exc:
        logger.warning("Assistant generation provider returned HTTP %s", exc.response.status_code)
        raise HTTPException(503, "Assistant provider is unavailable") from exc
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as exc:
        logger.warning("Assistant generation failed (%s)", type(exc).__name__)
        raise HTTPException(503, "Assistant provider is unavailable") from exc
