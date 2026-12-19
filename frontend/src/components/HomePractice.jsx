import React from "react";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { spaceUrl } from "../lib/spaces";
import ScrollReveal from "./ScrollReveal";
import SlimFluxFeature from "./SlimFluxFeature";

const services = [
  {
    title: "AI search & assistants",
    description: "Make internal documents easier to search. I build retrieval pipelines, assistants that answer from your sources, and evaluations that check whether their answers are supported.",
    project: "agentic-rag-chatbot",
    example: "Agentic RAG case study",
  },
  {
    title: "Full-stack web applications",
    description: "Build a usable product around your workflow. I develop interfaces, APIs, and integrations for internal tools, dashboards, and customer-facing applications.",
    project: "aavi-labs-service-platform",
    example: "AAVI Labs platform",
  },
  {
    title: "Data & workflow integration",
    description: "Connect systems that need to share data. I map data between tools, validate it before it moves, and add checks so failures can be traced and recovered.",
    project: "datax-enterprise-semantic-platform",
    example: "DataX case study",
  },
];

const process = [
  ["Define the outcome", "I start with who will use it, which workflow needs to improve, and how we’ll tell if the change worked."],
  ["Build and test a working slice", "I put the core workflow in your hands early. For AI features, I test real questions and check which sources support the answers."],
  ["Prepare for launch", "I verify integrations and failure cases, then document deployment, monitoring, and handoff so the system is easier to operate."],
];

export default function HomePractice() {
  return (
    <>
      <SlimFluxFeature />
      <section className="folio-wrap home-practice" aria-labelledby="services-heading">
        <ScrollReveal><h2 id="services-heading">What I can build for you</h2></ScrollReveal>
        <ul className="home-services">
          {services.map(({ title, description, project, example }) => (
            <ScrollReveal as="li" key={project}>
              <h3>{title}</h3>
              <p>{description}</p>
              <Link className="folio-link" to={spaceUrl(project)}>
                {example} <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </ScrollReveal>
          ))}
        </ul>
      </section>
      <section className="folio-wrap home-practice" aria-labelledby="process-heading">
        <ScrollReveal><h2 id="process-heading">How I work</h2></ScrollReveal>
        <div>
          <ol className="home-process">
            {process.map(([title, description]) => (
              <ScrollReveal as="li" key={title}>
                <h3>{title}</h3>
                <p>{description}</p>
              </ScrollReveal>
            ))}
          </ol>
          <ScrollReveal className="home-inquiry">
            <p>Tell me what you want to build, who it’s for, and when you need it. A short brief is enough to start.</p>
            <a className="folio-button" href="#contact">Discuss a project <ArrowDown size={15} aria-hidden="true" /></a>
          </ScrollReveal>
        </div>
      </section>
    </>
  );
}
