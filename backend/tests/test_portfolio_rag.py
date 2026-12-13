import unittest
from datetime import date
from unittest.mock import AsyncMock, patch

import numpy as np
from fastapi import FastAPI
from fastapi.testclient import TestClient

from routes.assistant import conflicting_identity, router
from services.portfolio_rag import DIMENSIONS, MAX_CHUNKS, MIN_COSINE, experience_summary, portfolio_index


class RetrievalTests(unittest.TestCase):
    def test_incomplete_questions_and_context(self):
        index = portfolio_index()
        for question, section in [
            ("where are working now", "current-role"),
            ("where r u wrking", "current-role"),
            ("where you work", "current-role"),
            ("what are you currently working on?", "duties"),
            ("which city are u based in?", "location"),
            ("are you in Bangalore or Vizag?", "location"),
        ]:
            with self.subTest(question=question):
                self.assertEqual(index.search(question)[0]["section"], section)
        followup = index.search("How long have you worked there?", "where are working now")
        self.assertIn("since March 2026", followup[0]["summary"])
        for other in ("How does DataX work?", "What are your projects?", "What do you think about AI?"):
            self.assertNotIn("current-role", [hit["section"] for hit in index.search(other)])

    def test_title_is_consistent_across_chat_and_sources(self):
        for claim in ("I'm a backend engineer.", "I work as a **Product Engineer**.",
                      "My current title is Full Stack AI Engineer.", "I’m a software developer."):
            self.assertTrue(conflicting_identity(claim))
        self.assertFalse(conflicting_identity("I'm an AI Engineer. I build backend services."))
        self.assertFalse(conflicting_identity("I collaborated with a product engineer."))
        for q in ("What's your role?", "Are you a product engineer?", "What do you do?"):
            self.assertIn("an AI Engineer at AAVI Labs", portfolio_index().search(q)[0]["text"])

    def test_provider_biography_never_reaches_visitor(self):
        app = FastAPI()
        app.include_router(router)
        with TestClient(app) as client, patch.dict("os.environ", {"ASSISTANT_API_KEY": "test"}), patch(
            "routes.assistant.allow_prompt", return_value=True
        ), patch("routes.assistant.httpx.AsyncClient") as provider:
            post = provider.return_value.__aenter__.return_value.post = AsyncMock()
            post.return_value = unittest.mock.Mock()
            post.return_value.json.return_value = {"choices": [{"message": {
                "content": "I am currently a research scientist at **NVIDIA**, where I focus on AI."
            }}]}
            result = client.post("/api/assistant", json={"messages": [
                {"role": "assistant", "content": "My name is Nemotron."},
                {"role": "user", "content": "What do you spend your days doing?"},
            ]}).json()
            self.assertNotIn("Nemotron", str(post.call_args.kwargs["json"]["messages"][1:]))
            self.assertIn("an AI Engineer at AAVI Labs", result["answer"])
            self.assertNotIn("NVIDIA", result["answer"])

    def test_public_profile_lookup_with_provider_offline(self):
        app = FastAPI()
        app.include_router(router)
        history = []
        with TestClient(app) as client, patch("routes.assistant.httpx.AsyncClient", side_effect=AssertionError("unexpected provider call")):
            for question in ("Where are you currently working?", "who is current employer",
                             "tell me about yourself", "where are you wrking now?"):
                history.append({"role": "user", "content": question})
                result = client.post("/api/assistant", json={"messages": history}).json()
                self.assertIn("about/current-role", {h["id"] for h in result["sources"]})
                self.assertIn("an AI Engineer at AAVI Labs", result["answer"])
                if question == "tell me about yourself":
                    self.assertIn("Gunvanth Madabattula", result["answer"])
                    self.assertIn("enterprise search", result["answer"])
                history.append({"role": "assistant", "content": result["answer"]})

    def test_alternative_phrasings(self):
        index = portfolio_index()
        for question, expected in [
            ("where are you currently orking", "about/current-role"),
            ("Who do you work for?", "about/current-role"),
            ("Where do you work now?", "about/current-role"),
            ("What do you do for a living?", "about/current-role"),
            ("What is your designation?", "about/current-role"),
            ("Which organization employs you?", "about/current-role"),
            ("What was your major?", "about/education-1"),
            ("Where did you go to school?", "about/education-1"),
            ("What is your GPA?", "about/education-1"),
            ("Which project uses Redis?", "stockgenius-ai-trading/stack"),
        ]:
            with self.subTest(question=question):
                self.assertEqual(index.search(question)[0]["id"], expected)
        self.assertEqual(index.search("What is the weather today?"), [])
        self.assertEqual(index.search("How long have you been using Python?"), [])

    def test_employment_answers_use_resume_even_after_bad_history(self):
        app = FastAPI()
        app.include_router(router)
        history = [{"role": "assistant", "content": "My name is Nemotron."}]
        with TestClient(app) as client, patch("routes.assistant.allow_prompt", return_value=True):
            for question, expected in [
                ("how many months of experience do u posses", "months of experience"),
                ("where are you currently working now", "an AI Engineer at AAVI Labs"),
                ("who is your employer", "AAVI Labs"),
                ("how long there?", "since March 2026"),
            ]:
                history.append({"role": "user", "content": question})
                response = client.post("/api/assistant", json={"messages": history})
                self.assertEqual(response.status_code, 200)
                data = response.json()
                self.assertIn(expected, data["answer"])
                self.assertIn(data["answer"], data["sources"][0]["text"])
                self.assertNotIn("Nemotron", data["answer"])

    def test_elapsed_months_exclude_overlap_and_update_at_year_boundary(self):
        roles = next(c["roles"] for c in portfolio_index().chunks if c["section"] == "career-duration")
        summary = experience_summary(roles + [roles[-1]], date(2026, 12, 13))
        self.assertIn("15 months", summary)
        self.assertIn("9 months in full-time", summary)
        self.assertIn("6 additional months", summary)
        self.assertIn("16 months", experience_summary(roles, date(2027, 1, 1)))

    def test_project_rankings(self):
        for question, source in [
            ("Which trading project keeps stock data available when offline?", "stockgenius-ai-trading"),
            ("How are tuition payments handled when a database goes down?", "thinkova-edtech-platform"),
            ("Which tool uses rubric evaluation for grounded answers?", "agentic-rag-chatbot"),
        ]:
            index = portfolio_index()
            hits = index.search(question)
            self.assertTrue(hits, f"Expected hits for: {question}")
            self.assertEqual(hits[0]["source"], source)
            self.assertLessEqual(len(hits), MAX_CHUNKS)
            self.assertTrue(all(hit["cosine"] >= MIN_COSINE for hit in hits))
            query = index.encode_query(question)
            scores = index.vectors @ query
            self.assertAlmostEqual(hits[0]["cosine"], float(scores.max()), places=5)

    def test_chunk_vectors_whitened_and_unrelated_query(self):
        index = portfolio_index()
        self.assertEqual(index.vectors.shape, (len(index.chunks), DIMENSIONS))
        self.assertEqual(len({chunk["id"] for chunk in index.chunks}), len(index.chunks))
        self.assertTrue(np.allclose(np.linalg.norm(index.vectors, axis=1), 1))
        for question in (
            "How do I cook risotto?",
            "How much does a website cost?",
            "How can I check my bank balance?",
            "What's the best camera for travel?",
            "What is the best way to learn Python?",
        ):
            with self.subTest(question=question):
                self.assertEqual(index.search(question), [])

    def test_site_overviews_are_retrieved(self):
        index = portfolio_index()
        for question, expected in [
            ("can you describe me about your projects", "home/projects-overview"),
            ("say me about your wiki", "wiki/wiki-overview"),
            ("what is your work experience", "about/experience-overview"),
            ("what are your technical skills", "skills/skills-overview"),
        ]:
            with self.subTest(question=question):
                hits = index.search(question)
                self.assertTrue(hits)
                self.assertEqual(hits[0]["id"], expected)
                self.assertEqual(hits[0]["match"], "overview")

    def test_profile_and_certifications_are_retrieved(self):
        index = portfolio_index()
        profile_hits = index.search("tell me about yourself")
        self.assertIn("home/profile", [h["id"] for h in profile_hits])
        self.assertIn("about/education-1", [h["id"] for h in profile_hits])
        cert_hits = index.search("what certifications do you have?")
        self.assertEqual(cert_hits[0]["id"], "about/certifications")

    def test_education_questions_use_the_about_record(self):
        index = portfolio_index()
        for question in (
            "what is education",
            "what is your education?",
            "tell me about your educational background",
            "Where did Gunvanth study?",
            "What degree do you have?",
            "which college did you graduate from?",
            "what is your cgpa at gvpce",
        ):
            with self.subTest(question=question):
                [hit] = index.search(question)
                self.assertEqual(hit["match"], "education")
                self.assertEqual(hit["source"], "about")
                self.assertIn("B.Tech", hit["text"])
                self.assertIn("Artificial Intelligence & Machine Learning", hit["text"])
                self.assertIn("Gayatri Vidya Parishad College of Engineering", hit["text"])
                self.assertIn("Visakhapatnam", hit["text"])
                self.assertIn("7.8 / 10", hit["text"])

    def test_education_answer_ignores_unsupported_history(self):
        app = FastAPI()
        app.include_router(router)
        with TestClient(app) as client, patch(
            "routes.assistant.allow_prompt", new_callable=AsyncMock, return_value=True
        ), patch("routes.assistant.httpx.AsyncClient") as provider:
            response = client.post("/api/assistant", json={"messages": [
                {"role": "user", "content": "Tell me about yourself"},
                {"role": "assistant", "content": "I earned a master's at Rutgers University."},
                {"role": "user", "content": "what is education"},
            ]})
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["sources"][0]["id"], "about/education-1")
        self.assertEqual(data["answer"], data["sources"][0]["text"])
        self.assertNotIn("Rutgers", data["answer"])
        provider.assert_not_called()

    def test_retrieve_endpoint_exposes_whitened_state(self):
        app = FastAPI()
        app.include_router(router)
        with TestClient(app) as client:
            response = client.post("/api/assistant/retrieve", json={"question": "what is education"})
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["dimensions"], DIMENSIONS)
        self.assertEqual(data["min_cosine"], MIN_COSINE)
        self.assertTrue(data["whitened"])
        self.assertEqual(data["chunks"][0]["id"], "about/education-1")
