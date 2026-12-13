"""Local whitened latent semantic indexing of section-sized, source-addressable portfolio notes."""
import json
import re
from datetime import datetime, timezone, timedelta
from functools import lru_cache
from pathlib import Path

import numpy as np
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize
from threadpoolctl import threadpool_limits
from services.portfolio_intent import classify

DIMENSIONS = 32
MIN_COSINE = 0.62
MAX_CHUNKS = 3
WHITEN_POWER = 0.2
CORPUS = Path(__file__).resolve().parents[1] / "data" / "portfolio_chunks.json"

EDUCATION_KEYWORDS = {
    "education", "educational", "degree", "degrees", "college", "university",
    "btech", "bachelor", "bachelors", "masters", "master", "phd", "gvpce",
    "gvpc", "gayatri", "vidya", "parishad", "cgpa", "gpa", "graduate",
    "graduated", "graduation", "coursework", "qualification", "qualifications",
    "academic", "academics", "schooling",
}
EDUCATION_PHRASES = (
    "your major", "your specialization", "go to school", "your alma mater",
    "where did you study", "where did gunvanth study",
    "what did you study", "what did gunvanth study",
    "where are you studying", "what are you studying",
)
EXPERIENCE_KEYWORDS = {
    "experience", "experiences", "internship", "internships", "intern",
    "aavil", "aavi", "employer", "employers", "employed", "employment",
    "career", "workplace", "workspace",
    "company", "companies", "role", "roles", "job", "jobs", "naveen", "aicte",
}
SKILLS_KEYWORDS = {
    "skill", "skills", "stack", "techstack", "technologies", "technology",
    "frameworks", "languages", "tools", "databases",
}
CERTIFICATION_KEYWORDS = {"certification", "certifications", "certificate", "certificates", "badge", "badges"}
ACHIEVEMENT_KEYWORDS = {"achievement", "achievements", "award", "awards", "juspay", "metrics", "impact"}
PROFILE_PHRASES = (
    "about yourself", "about you", "about gunvanth", "who are you",
    "who is gunvanth", "introduce yourself", "tell me about gunvanth",
    "where are you based", "where are you located", "where are you from",
    "where do you live", "where is gunvanth", "your background",
    "gunvanth background", "your profile", "contact info", "contact details",
    "your email", "your linkedin", "your github", "your availability",
    "are you available", "is gunvanth available", "open to work", "open for work",
)
QUERY_BOILERPLATE = {
    "best", "check", "describe", "detail", "did", "doe", "does", "doing",
    "explain", "info", "information", "just", "know", "learn", "like",
    "make", "need", "overview", "project", "really", "summary", "tell",
    "use", "used", "using", "want", "way", "work",
}


def experience_summary(roles, today, current_only=False):
    # Count completed calendar months once, including the final month of past jobs.
    def month(value):
        date = datetime.strptime(value, "%B %Y")
        return date.year * 12 + date.month

    now = today.year * 12 + today.month
    regular, internships = set(), set()
    for role in roles:
        stop = min(now, month(role["end"]) + 1) if role["end"] else now
        target = internships if role["internship"] else regular
        target.update(range(month(role["start"]), stop))
        if current_only and not role["end"]:
            return (f"I've worked at {role['company']} as a {role['title']} since {role['start']}, "
                    f"about {stop - month(role['start'])} months as of {today:%B %Y}.")
    return (f"As of {today:%B %Y}, I have about {len(regular | internships)} months of experience "
            f"including internships. That's {len(regular)} months in full-time work and "
            f"{len(internships - regular)} additional months in internships.")


def normalize_question(question):
    text = " ".join(re.findall(r"[a-z0-9]+", question.lower()))
    return re.sub(r"\b(?:orking|wroking|workng|workin|wrking)\b", "working", text)


INTRO_QUERY = re.compile(
    r"(?:(?:can|could|would) you )?(?:please )?(?:tell (?:me|us) (?:a (?:little|bit) )?about "
    r"(?:yourself|you|gunvanth)|introduce yourself|who are you|who is gunvanth)(?: please)?"
)


def career_section(question):
    if re.fullmatch(r"(?:what (?:is|s) your (?:current )?(?:profession|role|job|title|position)|"
                    r"what do you do|what kind of engineer are you|are you (?:an? )?(?:[a-z]+ ){0,3}engineer)", question):
        return "current-role"
    if re.search(r"\b(?:past|previous|former|first|projects?|skills?|salary|hiring)\b", question):
        return None
    if re.search(r"\b(?:experience|working|worked|employed|career|tenure|aavil|aavi|internships?|employer|current job|current role)\b", question) and re.search(
        r"\b(?:months?|years?|how long|how much|total|duration|tenure)\b", question
    ):
        return "career-duration"
    if re.search(r"\b(?:employer|workplace|employed by|work for|works for|working for|job title|"
                 r"your designation|do for a living|organization employs|organisation employs|"
                 r"(?:current|present) (?:company|job|role|position)|where (?:do|does|are|is) (?:you|u|gunvanth|he) (?:currently )?(?:work|works|working|employed)|"
                 r"(?:which|what) company (?:do|does|are|is)|who employs)\b", question):
        return "current-role"
    return None


class PortfolioIndex:
    def __init__(self):
        self.chunks = json.loads(CORPUS.read_text(encoding="utf-8"))
        documents = [f"{c['title']} {c['section']} {c['text']}" for c in self.chunks]
        self.vectorizer = TfidfVectorizer(
            stop_words="english",
            ngram_range=(1, 2),
            strip_accents="unicode",
            sublinear_tf=True,
        )
        features = self.vectorizer.fit_transform(documents)
        self.analyze = self.vectorizer.build_analyzer()
        self.source_terms = {}
        self.source_title_terms = {}
        for chunk, document in zip(self.chunks, documents):
            source = chunk["source"]
            self.source_terms.setdefault(source, set()).update(self.overlap_terms(document))
            self.source_title_terms.setdefault(source, set()).update(self.overlap_terms(chunk["title"]))

        n_components = min(DIMENSIONS, max(1, len(self.chunks) - 1), features.shape[1] - 1)
        self.dimensions = n_components
        self.encoder = TruncatedSVD(n_components=n_components, random_state=42)
        with threadpool_limits(limits=1, user_api="blas"):
            raw_vectors = self.encoder.fit_transform(features)
        # Soft singular-value whitening reduces anisotropic cross-topic bleed
        # while preserving zero-vector behavior for out-of-vocabulary queries.
        self.whiten_scale = np.power(np.maximum(self.encoder.singular_values_, 1e-6), -WHITEN_POWER)
        self.vectors = normalize(raw_vectors * self.whiten_scale)

    def encode_query(self, question):
        features = self.vectorizer.transform([question])
        if features.nnz == 0:
            return np.zeros(self.dimensions, dtype=np.float64)
        projected = self.encoder.transform(features)
        return normalize(projected * self.whiten_scale)[0]

    def overlap_terms(self, text):
        return {
            term.removesuffix("s") if len(term) > 4 and not term.endswith("ss") else term
            for term in self.analyze(text) if " " not in term
        }

    def _chunk_index(self, section):
        return next((i for i, chunk in enumerate(self.chunks) if chunk["section"] == section), None)

    def search(self, question, previous=""):
        normalized_question = normalize_question(question)
        query = self.encode_query(normalized_question)
        # Both operands are unit vectors (or zero if OOV), so dot product is whitened cosine similarity.
        scores = self.vectors @ query
        ranked = np.argsort(-scores, kind="stable")
        words = set(normalized_question.split())

        # A named technology may occur only once in a project's stack and
        # disappear in the low-dimensional projection. Match whole stack items.
        if re.search(r"\b(?:which|what) projects?\b", normalized_question):
            stacks = [
                i for i in ranked if self.chunks[i]["section"] == "stack"
                and any(re.search(r"(?<!\w)" + re.escape(tool.strip()) + r"(?!\w)", question, re.I)
                        for tool in self.chunks[i]["text"].split(",") if len(tool.strip()) > 1)
            ]
            if stacks:
                return [{**self.chunks[i], "match": "stack", "cosine": round(float(scores[i]), 5)}
                        for i in stacks[:MAX_CHUNKS]]

        intent = classify(normalized_question)
        if intent == "tenure":
            prior = normalize_question(previous)
            if classify(prior) in {"current-role", "duties"} or career_section(prior) == "current-role":
                intent = "career-duration"
                words.add("there")
        section = intent if intent in {"current-role", "location", "career-duration", "duties"} else None
        if not section and intent not in {"other", "introduction", "education"}:
            section = career_section(normalized_question)
        if section:
            i = self._chunk_index(section)
            if i is not None:
                hit = {**self.chunks[i], "cosine": round(float(np.clip(scores[i], -1, 1)), 5), "match": section}
                if section == "career-duration":
                    today = datetime.now(timezone(timedelta(hours=5, minutes=30)))
                    current_only = bool(words & {"aavil", "aavi", "employer", "there", "current", "currently"})
                    hit["summary"] = experience_summary(hit.pop("roles"), today, current_only)
                    hit["text"] = hit["summary"] + " " + hit["text"]
                return [hit]

        if "coursework" in words:
            return [{**c, "match": "coursework", "cosine": round(float(scores[i]), 5)}
                    for i, c in enumerate(self.chunks) if c["section"].startswith("coursework-")][:MAX_CHUNKS]

        # 1. Exact education intent -> always ground on the authoritative About education record(s)
        if intent == "education" or words.intersection(EDUCATION_KEYWORDS) or any(p in normalized_question for p in EDUCATION_PHRASES):
            edu_hits = [
                {**chunk, "cosine": round(float(np.clip(scores[i], -1, 1)), 5), "match": "education"}
                for i, chunk in enumerate(self.chunks)
                if chunk["section"].startswith("education-")
            ]
            if edu_hits:
                return edu_hits[:MAX_CHUNKS]

        # 2. Direct portfolio section routing (wiki, projects, experience, skills, profile, certs, achievements)
        overview = None
        candidates = []
        direct_sections = []

        if "wiki" in words:
            candidates = [i for i in ranked if self.chunks[i]["source"] == "wiki"]
            overview = self._chunk_index("wiki-overview")
        elif "projects" in words and not words.intersection({"cost", "price", "pricing", "budget", "rates"}):
            overview = self._chunk_index("projects-overview")
        elif words.intersection(EXPERIENCE_KEYWORDS) and not words.intersection({"cost", "price", "pricing", "budget", "rates"}):
            overview = self._chunk_index("experience-overview")
            candidates = [i for i in ranked if self.chunks[i]["section"].startswith("experience-")]
        elif words.intersection(SKILLS_KEYWORDS) and not words.intersection({"learn", "course", "tutorial", "cost", "price"}):
            overview = self._chunk_index("skills-overview")
            candidates = [i for i in ranked if self.chunks[i]["source"] == "skills"]
        elif words.intersection(CERTIFICATION_KEYWORDS):
            idx = self._chunk_index("certifications")
            if idx is not None:
                direct_sections.append(idx)
        elif words.intersection(ACHIEVEMENT_KEYWORDS) and not words.intersection({"cost", "price"}):
            idx = self._chunk_index("achievements")
            if idx is not None:
                direct_sections.append(idx)
        elif intent == "introduction" or INTRO_QUERY.fullmatch(normalized_question) or any(
            f" {p} " in f" {normalized_question} " for p in PROFILE_PHRASES
        ):
            detail = "current-role" if intent == "introduction" or INTRO_QUERY.fullmatch(normalized_question) else "contact-location"
            for sec in ("profile", detail, "education-1"):
                idx = self._chunk_index(sec)
                if idx is not None:
                    direct_sections.append(idx)
        else:
            query_terms = self.overlap_terms(question) - QUERY_BOILERPLATE
            if not query_terms:
                return []
            # Require >=2 shared terms (or single exact title term) to prevent cross-domain false positives.
            eligible_sources = {
                source for source, terms in self.source_terms.items()
                if len(query_terms & terms) >= 2
                or (len(query_terms) == 1 and query_terms <= self.source_title_terms[source])
            }
            candidates = [i for i in ranked if self.chunks[i]["source"] in eligible_sources]
            # If conversational boilerplate ("work", "tell", etc.) diluted a single exact title query (e.g. "how does datax work"),
            # re-score with the denoised query terms.
            if (
                len(query_terms) == 1
                and eligible_sources
                and not any(scores[i] >= MIN_COSINE for i in candidates)
            ):
                scores = self.vectors @ self.encode_query(" ".join(sorted(query_terms)))
                ranked = np.argsort(-scores, kind="stable")
                candidates = [i for i in ranked if self.chunks[i]["source"] in eligible_sources]

        if direct_sections:
            return [
                {**self.chunks[i], "cosine": round(float(np.clip(scores[i], -1, 1)), 5), "match": "profile"}
                for i in direct_sections[:MAX_CHUNKS]
            ]

        selected = [] if overview is None else [overview]
        selected.extend(i for i in candidates if i != overview and scores[i] >= MIN_COSINE)
        return [
            {
                **self.chunks[i],
                "cosine": round(float(np.clip(scores[i], -1, 1)), 5),
                "match": "overview" if i == overview else "cosine",
            }
            for i in selected[:MAX_CHUNKS]
        ]


@lru_cache(maxsize=1)
def portfolio_index():
    return PortfolioIndex()
