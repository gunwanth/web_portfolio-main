import json
import logging
import re
from time import monotonic
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from services.assistant_provider import allow_prompt, complete
from services.portfolio_rag import MIN_COSINE, portfolio_index
from services.slimflux_downloads import asks_downloads, download_record, download_stats
from models.contact import ContactSubmissionCreate
from pydantic import BaseModel, Field, ValidationError

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")
requests_by_ip = {}
PROVIDER_IDENTITY = re.compile(
    r"\b(?:i am|i['’]m|i work|i was|my (?:name|employer) is|as an?)\b"
    r"[^.!?\n]{0,110}\b(?:(?:at|by|for|from) (?:nvidia|deepseek|bansos)|deepseek|nemotron|(?:large |ai |language )+model|ai assistant)\b"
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


EMAIL = re.compile(r"[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}")


def contact_draft(model_message, history, aliases=None):
    for call in model_message.get("tool_calls") or []:
        function = call.get("function", {})
        if function.get("name") != "prepare_contact":
            continue
        try:
            args = json.loads(function["arguments"])
            email = args["email"].strip()
            if aliases:
                email = aliases.get(email.lower(), "")
            if not email or not any(turn.role == "user" and email.lower() in turn.content.lower() for turn in history):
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


@router.get("/slimflux/downloads")
async def slimflux_downloads():
    return await download_stats()


@router.post("/assistant/retrieve")
async def retrieve(query: RetrievalQuery):
    idx = await run_in_threadpool(portfolio_index)
    chunks = ([await download_record()] if asks_downloads(query.question)
              else await run_in_threadpool(idx.search, query.question))
    return {
        "dimensions": idx.dimensions,
        "chunk_count": len(idx.chunks),
        "min_cosine": MIN_COSINE,
        "whitened": True,
        "chunks": chunks,
    }



def portfolio_excerpts(hits):
    # No generated text, user input or contact actions during an outage.
    excerpts = dict.fromkeys(hit["text"] for hit in hits)
    return {"answer": "Live chat is unavailable. From my portfolio\n\n" + "\n\n".join(excerpts),
            "sources": hits}


@router.post("/assistant")
async def answer_question(question: Question, request: Request):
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
    if asks_downloads(query, previous):
        record = await download_record()
        return {"answer": record["text"], "sources": [record], "downloads": record["downloads"]}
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
    # Use local aliases so the chat gateway never needs the visitor's email.
    aliases = {}

    def alias(match):
        email = match.group()
        return aliases.setdefault(email, f"visitor{len(aliases)}@example.invalid")

    conversation = [{"role": m.role, "content": EMAIL.sub(alias, m.content)}
                    for m in question.messages
                    if m.role != "assistant" or not conflicting_identity(m.content)]
    try:
        allowed = await allow_prompt(conversation[-1]["content"])
    except HTTPException as exc:
        if exc.status_code != 503 or not hits:
            raise
        return portfolio_excerpts(hits)
    if not allowed:
        return {"answer": "I can help with a different question.", "sources": []}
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
        options = {"tools": [CONTACT_TOOL], "tool_choice": "auto"} if aliases else {}
        async with httpx.AsyncClient(timeout=None) as client:
            model_message = await complete(client, {
                "messages": messages, "max_tokens": 450, "temperature": 0.15, **options,
            })
            draft = contact_draft(model_message, question.messages, {v: k for k, v in aliases.items()})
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
            for placeholder in aliases.values():
                answer = answer.replace(placeholder, "your email address")
            return {"answer": answer, "sources": hits}
    except HTTPException as exc:
        if exc.status_code == 503 and hits:
            return portfolio_excerpts(hits)
        raise
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as exc:
        logger.warning("Assistant generation failed (%s)", type(exc).__name__)
        if hits:
            return portfolio_excerpts(hits)
        raise HTTPException(503, "Assistant provider is unavailable") from exc
