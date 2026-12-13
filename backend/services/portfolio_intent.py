"""Nearest-example intent detection, independent of document retrieval scores."""
import json
import re
from pathlib import Path

MODEL = json.loads((Path(__file__).resolve().parents[1] / "data/intents.json").read_text())
IGNORE = set(MODEL["ignore"].split())


def features(text):
    # Boundary trigrams retain partial matches for misspellings and omit word order.
    words = set(re.findall(r"[a-z0-9]+", text.lower())) - IGNORE
    return {f"^{word}$"[i:i + 3] for word in words for i in range(len(word))}


EXAMPLES = [(label, features(q)) for label, questions in MODEL["examples"].items() for q in questions]


def classify(text):
    query = features(text)
    if not query:
        return None
    scores = {}
    for label, sample in EXAMPLES:
        if sample:
            cosine = len(query & sample) / (len(query) * len(sample)) ** 0.5
            scores[label] = max(scores.get(label, 0), cosine)
    best, second = sorted(scores, key=scores.get, reverse=True)[:2]
    if scores[best] >= MODEL["threshold"] and scores[best] - scores[second] >= MODEL["margin"]:
        return best
    return None
