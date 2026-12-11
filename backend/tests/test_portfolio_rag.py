import unittest

import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

from services.portfolio_rag import DIMENSIONS, MAX_CHUNKS, MIN_COSINE, portfolio_index


class RetrievalTests(unittest.TestCase):
    def test_project_rankings(self):
        for question, source in [
            ("Which trading project keeps stock data available when offline?", "stockgenius-ai-trading"),
            ("How are tuition payments handled when a database goes down?", "thinkova-edtech-platform"),
            ("Which tool uses rubric evaluation for grounded answers?", "agentic-rag-chatbot"),
        ]:
            index = portfolio_index()
            hits = index.search(question)
            assert hits[0]["source"] == source
            self.assertLessEqual(len(hits), MAX_CHUNKS)
            self.assertTrue(all(hit["cosine"] >= MIN_COSINE for hit in hits))
            query = index.encoder.transform(index.vectorizer.transform([question]))
            scores = cosine_similarity(query, index.vectors)[0]
            self.assertAlmostEqual(hits[0]["cosine"], scores.max(), places=5)

    def test_chunk_vectors_and_unrelated_query(self):
        index = portfolio_index()
        assert index.vectors.shape == (len(index.chunks), DIMENSIONS)
        assert len({chunk["id"] for chunk in index.chunks}) == len(index.chunks)
        assert np.allclose(np.linalg.norm(index.vectors, axis=1), 1)
        assert index.search("How do I cook risotto?") == []

    def test_site_overviews_are_retrieved(self):
        index = portfolio_index()
        for question, expected in [
            ("can you describe me about your projects", "home/projects-overview"),
            ("say me about your wiki", "wiki/wiki-overview"),
        ]:
            with self.subTest(question=question):
                hit = index.search(question)[0]
                self.assertEqual(hit["id"], expected)
                self.assertEqual(hit["match"], "overview")
