import React from "react";
import { ArrowUpRight } from "lucide-react";
import { experiences, education, achievements, certifications } from "../data/mock";
import ScrollReveal from "./ScrollReveal";
import TypedText from "./TypedText";
import useSlimFluxDownloads from "../hooks/useSlimFluxDownloads";

import Disclosure from "./Disclosure";

export default function WorkbenchSection({ onOpenWikiScreen }) {
  const downloads = useSlimFluxDownloads();
  return <section id="workbench" className="folio-wrap about-section">
    <ScrollReveal as="h1">About</ScrollReveal>
    <Disclosure className="about-entry" title="Experience"><div>
      {experiences.map(role => <article key={role.id}>
        <h4><TypedText>{`${role.title} · ${role.company}`}</TypedText></h4>
        <p><TypedText>{`${role.period} · ${role.location}`}</TypedText></p>
        <p><TypedText>{role.impact}</TypedText></p>
        <ul className="experience-highlights">{role.highlights.map(item => <li key={item}><TypedText>{item}</TypedText></li>)}</ul>
        <p><TypedText>{role.technologies.join(" · ")}</TypedText></p>
      </article>)}
    </div></Disclosure>
    <Disclosure className="about-entry" title="Education"><div>{education.map(item => <article key={item.id}>
      <h4><TypedText>{item.degree}</TypedText></h4><p><TypedText>{`${item.institution} · ${item.period} · ${item.grade}`}</TypedText></p><p><TypedText>{item.leadership}</TypedText></p><p><TypedText>{item.coursework.join(" · ")}</TypedText></p>
    </article>)}</div></Disclosure>
    <Disclosure className="about-entry" title="Achievements and certifications"><ul>
      {achievements.map(item => <li key={item.title}>
        <strong><TypedText>{item.title}</TypedText></strong>
        <p><TypedText>{item.description}</TypedText></p>
        {item.showSlimFluxDownloads && downloads && <p><TypedText>{downloads}</TypedText></p>}
        {item.url && <a className="folio-link" href={item.url}>View on GitHub <ArrowUpRight size={15} aria-hidden="true" /></a>}
      </li>)}
      {certifications.map(item => <li key={item.name}><TypedText>{`${item.name} · ${item.provider}, ${item.year}`}</TypedText></li>)}
    </ul></Disclosure>
    <button className="folio-link" onClick={onOpenWikiScreen}>Architecture wiki <ArrowUpRight size={15} /></button>
  </section>;
}

