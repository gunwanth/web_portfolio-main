/** Run with Node after updating the portfolio project notes. */
import { readFile, writeFile } from "node:fs/promises";

const source = await readFile(new URL("../../frontend/src/data/mock.js", import.meta.url));
const { projects, personalInfo, engineeringWiki } = await import("data:text/javascript;base64," + source.toString("base64"));
const chunks = [];
function add(source, title, section, text) {
  if (text) chunks.push({ id: source + "/" + section, source, title, section, text });
}
add("home", "Gunvanth Madabattula", "profile", personalInfo.about + " " + personalInfo.summary);
add("home", "Selected projects", "projects-overview",
  projects.filter(project => project.featured).map(project => project.title + ": " + project.description).join("\n"));
add("wiki", engineeringWiki.title, "wiki-overview",
  "My engineering wiki covers system architecture blueprints, architecture decision records, benchmarks, and delivery impact. Focus areas include " +
  engineeringWiki.statusSummary.focusAreas.join(", ") + ".");
for (const tab of engineeringWiki.tabs) {
  for (const item of tab.items) {
    add("wiki", item.title || item.system, item.id,
      [tab.label, item.problem, item.solution, item.context, item.decision, item.stack, item.outcome].filter(Boolean).join("\n"));
  }
}
for (const project of projects) {
  const addSection = (section, text) => add(project.slug, project.title, section, text);
  for (const section of ["description", "problem", "tradeoffs", "impact", "gained"]) {
    addSection(section, project[section]);
  }
  addSection("architecture", project.architecture.join(" → "));
  addSection("stack", project.technologies.join(", "));
  project.highlights.forEach((text, i) => addSection("highlight-" + (i + 1), text));
  if (project.slug === "agentic-rag-chatbot") {
    addSection("answer-verification", "Before a user sees an answer, the chatbot checks its claims against the retrieved documents. Its rubric evaluator flags unsupported or invented answers. This extra verification step trades a small amount of latency for better grounding.");
  }
}
await writeFile(new URL("../data/portfolio_chunks.json", import.meta.url), JSON.stringify(chunks, null, 2) + "\n");
