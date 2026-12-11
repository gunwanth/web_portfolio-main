// Query-based page addresses also work on static hosts without a rewrite rule.
export function spaceUrl(spaceId, section = "") {
  const search = new URLSearchParams({ space: spaceId });
  return `?${search}${section ? "#" + section : ""}`;
}

export const portfolioSections = [
  { id: "work", title: "Selected work", description: "Case studies in AI, enterprise search, and full-stack engineering." },
  { id: "skills", title: "Skills & tools", description: "Languages, frameworks, databases, and tools I build with." },
  { id: "about", title: "About", description: "My experience, education, and approach to engineering." },
];

export function homeDestination(section) {
  switch (section) {
    case "case-studies": return spaceUrl("work");
    case "skills": return spaceUrl("skills");
    case "workbench": return spaceUrl("about");
    default: return spaceUrl("home", section);
  }
}
