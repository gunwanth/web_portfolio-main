/** Run with Node after updating the portfolio project notes. */
import { readFile, writeFile } from "node:fs/promises";

const source = await readFile(new URL("../../frontend/src/data/mock.js", import.meta.url));
const intents = JSON.parse(await readFile(new URL("../data/intents.json", import.meta.url), "utf8"));
const {
  projects,
  personalInfo,
  experiences,
  describeCurrentRole,
  skills,
  engineeringWiki,
  certifications,
  education,
  achievements,
  slimFlux,
  impactMetrics,
} = await import("data:text/javascript;base64," + source.toString("base64"));

const chunks = [];
function add(sourceName, title, section, text, metadata = {}) {
  if (text && text.trim()) {
    chunks.push({ id: `${sourceName}/${section}`, source: sourceName, title, section, text: text.trim(), ...metadata });
  }
}

// Core profile & contact
add(
  "home",
  "Gunvanth Madabattula",
  "profile",
  `${personalInfo.about} ${personalInfo.summary} Core focus: ${personalInfo.positioning}`,
  { introduction: `I'm ${personalInfo.name.toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase())}. ${personalInfo.introduction}` }
);

add(
  "about",
  "Location, Availability & Contact",
  "contact-location",
  `I am ${personalInfo.name}, currently working as a ${personalInfo.currentRole} at ${personalInfo.currentCompany} (AAVI Labs), based in ${personalInfo.location}. Status: ${personalInfo.availability}. You can reach me at ${personalInfo.email}, LinkedIn (${personalInfo.linkedin}), or GitHub (${personalInfo.github}).`
);

// Education (complete record from About section)
add("about", "Work location", "location", `I live in ${personalInfo.location}, and work remotely for ${personalInfo.currentCompany}, a Bangalore-based company.`);
for (const entry of education) {
  const coursework = Array.isArray(entry.coursework) ? entry.coursework.join(", ") : "";
  add(
    "about",
    "Education",
    "education-" + entry.id,
    `I earned a ${entry.degree} from ${entry.institution} in ${entry.location} in ${entry.period.split("–").at(-1).trim()}. My ${entry.grade.replace(": ", " was ")}.`
  );
  add("about", "Academic leadership and coursework", "coursework-" + entry.id,
    `${entry.leadership} Key coursework includes: ${coursework}.`);
}

// Resume dates are month-precision. Preserve them for query-time calculations.
const roles = experiences.map(({ title, company, companyName, period, location, type }) => {
  const [start, end] = period.split(/\s+[–—-]\s+/);
  if (!end) throw new Error(`Invalid employment period: ${period}`);
  return { title, company: companyName || company,
    start, end: end === "Present" ? null : end, location, internship: /intern/i.test(type) };
});
for (const role of experiences.filter(role => /present$/i.test(role.period))) {
  add("about", "Current responsibilities", "duties",
    `At ${role.companyName || role.company}, ${personalInfo.introduction} I connect language models to backend services and databases so people can find information and automate routine tasks.`);
  add("about", "Current employer, company, job title and workplace", "current-role",
    describeCurrentRole(role));
}
add("about", "Total professional experience in months and years including internships", "career-duration",
  roles.map(r => `${r.title} at ${r.company}: ${r.start} to ${r.end ?? "present"}.`).join(" "), { roles });

// Experience overview + individual roles
add(
  "about",
  "Work Experience",
  "experience-overview",
  experiences
    .map((exp) => `${exp.title} at ${exp.company} (${exp.period}, ${exp.location}): ${exp.description} Impact: ${exp.impact}`)
    .join("\n")
);

for (const exp of experiences) {
  add(
    "about",
    `${exp.title} — ${exp.company}`,
    "experience-" + exp.id,
    `${exp.title} at ${exp.company} (${exp.period}, ${exp.location}, ${exp.type}). Domain: ${exp.domain}. ${exp.description} Key highlights: ${exp.highlights.join(" ")} Impact: ${exp.impact} What I gained: ${exp.gained} Technologies: ${exp.technologies.join(", ")}.`
  );
}

// Skills overview + category chunks
const skillCategories = [
  ["programming", "Programming Languages", skills.programming],
  ["ai-ml", "AI & Machine Learning", skills.aiMachineLearning],
  ["frameworks-apis", "Frameworks & APIs", skills.frameworksApis],
  ["ai-infrastructure", "AI Infrastructure & Orchestration", skills.aiInfrastructure],
  ["cloud-devops", "Cloud & DevOps", skills.cloudDevOps],
  ["data-analytics", "Data Analytics & BI", skills.dataAnalytics],
  ["tools-databases", "Databases & Developer Tools", skills.toolsDatabases],
];

add(
  "skills",
  "Skills & Technical Stack",
  "skills-overview",
  skillCategories.map(([_, label, items]) => `${label}: ${items.join(", ")}`).join("\n")
);

for (const [section, label, items] of skillCategories) {
  add("skills", `Skills — ${label}`, section, `My ${label.toLowerCase()} skills include: ${items.join(", ")}.`);
}

add("home", slimFlux.name, "slimflux",
  [slimFlux.problem, slimFlux.approach, slimFlux.achievement, slimFlux.website, slimFlux.repo,
    ...slimFlux.stages.flatMap(stage => [stage.text, stage.note].filter(Boolean))].join(" "));
const playback = slimFlux.packages.find(pkg => pkg.requests);
add("home", "SlimFlux HLS video on demand and CDN playback", "slimflux-playback",
  [playback.delivery, ...playback.requests.map(([path, description]) => `${path} — ${description}`)].join("\n"));
add("home", "SlimFlux SDK packages and subpaths", "slimflux-sdk",
  slimFlux.packages.flatMap(pkg => pkg.entries.map(([suffix, description, names]) =>
    `${pkg.name}${suffix} — ${description} (${names})`)).join("\n"));

// Certifications, achievements & impact metrics
add(
  "about",
  "Certifications",
  "certifications",
  "My certifications include: " +
    certifications.map((c) => `${c.name} (${c.provider}, ${c.year})`).join("; ") +
    "."
);

add(
  "about",
  "Achievements & Impact",
  "achievements",
  achievements.map((a) => `${a.title}: ${a.description}`).join("\n") +
    "\nKey impact metrics: " +
    impactMetrics.map((m) => `${m.label} (${m.value} ${m.unit} — ${m.detail})`).join("; ") +
    "."
);

// Projects overview
add(
  "home",
  "Selected projects",
  "projects-overview",
  projects.filter((project) => project.featured).map((project) => `${project.title}: ${project.description}`).join("\n")
);

// Engineering wiki
add(
  "wiki",
  engineeringWiki.title,
  "wiki-overview",
  "My engineering wiki covers system architecture blueprints, architecture decision records, benchmarks, and delivery impact. Focus areas include " +
    engineeringWiki.statusSummary.focusAreas.join(", ") +
    ". Core engineering principle: " +
    engineeringWiki.statusSummary.corePrinciple
);

for (const tab of engineeringWiki.tabs) {
  for (const item of tab.items) {
    add(
      "wiki",
      item.title || item.system,
      item.id,
      [tab.label, item.problem, item.solution, item.context, item.decision, item.consequence, item.stack, item.outcome]
        .filter(Boolean)
        .join("\n")
    );
  }
}

// Detailed project chunks
for (const project of projects) {
  const addSection = (section, text) => add(project.slug, project.title, section, text);
  for (const section of ["description", "problem", "tradeoffs", "impact", "gained"]) {
    addSection(section, project[section]);
  }
  addSection("architecture", project.architecture.join(" → "));
  addSection("stack", project.technologies.join(", "));
  project.highlights.forEach((text, i) => addSection("highlight-" + (i + 1), text));
  if (project.slug === "agentic-rag-chatbot") {
    addSection(
      "answer-verification",
      "Before a user sees an answer, the chatbot checks its claims against the retrieved documents. Its rubric evaluator flags unsupported or invented answers. This extra verification step trades a small amount of latency for better grounding."
    );
  }
}

// The assistant uses a shorter public title than the résumé and About page.
const corpus = JSON.stringify(chunks, (_, value) => typeof value === "string"
  ? value.replaceAll(`a ${personalInfo.currentRole}`, `an ${personalInfo.assistantTitle}`)
      .replaceAll(personalInfo.currentRole, personalInfo.assistantTitle)
  : value, 2);
await writeFile(new URL("../data/portfolio_chunks.json", import.meta.url), corpus + "\n");
// Ship only public biography records for offline lookups, not the project index.
const records = Object.fromEntries(JSON.parse(corpus)
  .filter(c => ["current-role", "location", "duties", "education-1", "profile"].includes(c.section))
  .map(({ section, id, source, title, text, introduction }) =>
    [section, { id, source, title, text: introduction || text }]));
await writeFile(new URL("../../frontend/src/data/assistant-intents.json", import.meta.url),
  JSON.stringify({ ...intents, records }, null, 2) + "\n");
console.log(`Generated ${chunks.length} portfolio chunks.`);
