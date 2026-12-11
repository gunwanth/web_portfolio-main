import React from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { portfolioSections, spaceUrl } from "../lib/spaces";
import ScrollReveal from "./ScrollReveal";

export default function HomeDirectory() {
  return (
    <nav className="folio-wrap home-directory" aria-label="Explore portfolio">
      <ul>
        {portfolioSections.map(({ id, title, description }) => (
          <ScrollReveal as="li" key={id}>
            <Link to={spaceUrl(id)}>
              <h2>{title}</h2>
              <p>{description}</p>
              <ArrowRight size={20} aria-hidden="true" />
            </Link>
          </ScrollReveal>
        ))}
      </ul>
    </nav>
  );
}
