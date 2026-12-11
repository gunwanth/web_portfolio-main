"""Local latent semantic indexing of section-sized, source-addressable portfolio notes."""
import json
import re
from functools import lru_cache
from pathlib import Path

import numpy as np
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize
from threadpoolctl import threadpool_limits

DIMENSIONS = 48
MIN_COSINE = 0.50
MAX_CHUNKS = 2
CORPUS = Path(__file__).resolve().parents[1] / "data" / "portfolio_chunks.json"


class PortfolioIndex:
    def __init__(self):
        self.chunks = json.loads(CORPUS.read_text(encoding="utf-8"))
        documents = [f"{c['title']} {c['section']} {c['text']}" for c in self.chunks]
        self.vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2),
                                          strip_accents="unicode", sublinear_tf=True)
        features = self.vectorizer.fit_transform(documents)
        self.encoder = TruncatedSVD(n_components=DIMENSIONS, random_state=42)
        with threadpool_limits(limits=1, user_api="blas"):
            self.vectors = normalize(self.encoder.fit_transform(features))

    def search(self, question):
        features = self.vectorizer.transform([question])
        if not features.nnz:
            return []
        query = normalize(self.encoder.transform(features))[0]
        # Both operands are unit vectors, so their dot product is cosine similarity.
        scores = self.vectors @ query
        ranked = np.argsort(-scores, kind="stable")
        words = set(re.findall(r"[a-z]+", question.lower()))
        if "wiki" in words:
            candidates = [i for i in ranked if self.chunks[i]["source"] == "wiki"]
            overview = next(i for i in candidates if self.chunks[i]["section"] == "wiki-overview")
        elif "projects" in words and not words.intersection({"cost", "price", "pricing", "budget", "rates"}):
            candidates = []
            overview = next(i for i, chunk in enumerate(self.chunks) if chunk["section"] == "projects-overview")
        else:
            candidates = ranked
            overview = None
        selected = [] if overview is None else [overview]
        selected.extend(i for i in candidates if i != overview and scores[i] >= MIN_COSINE)
        return [
            {**self.chunks[i], "cosine": round(float(np.clip(scores[i], -1, 1)), 5),
             "match": "overview" if i == overview else "cosine"}
            for i in selected[:MAX_CHUNKS]
        ]


@lru_cache(maxsize=1)
def portfolio_index():
    return PortfolioIndex()
