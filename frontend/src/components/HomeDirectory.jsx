import React, { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { portfolioSections, spaceUrl } from "../lib/spaces";
import ScrollReveal from "./ScrollReveal";

const HOLD_MS = 650;

export default function HomeDirectory() {
  const [previewSection, setPreviewSection] = useState(null);
  const [holdingId, setHoldingId] = useState(null);
  const timerRef = useRef(null);
  const heldRef = useRef(false);
  const startPosRef = useRef(null);

  const clearHold = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
    setHoldingId(null);
  };

  useEffect(() => () => clearHold(), []);

  useEffect(() => {
    if (!previewSection) return undefined;
    const dismiss = (event) => {
      if (event.type === "keydown" && event.key !== "Escape") return;
      setPreviewSection(null);
    };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [previewSection]);

  const startHold = (section, event) => {
    clearHold();
    heldRef.current = false;
    if (!window.matchMedia("(max-width: 760px)").matches) return;
    startPosRef.current = { x: event.clientX, y: event.clientY };
    setHoldingId(section.id);
    timerRef.current = window.setTimeout(() => {
      heldRef.current = true;
      startPosRef.current = null;
      setHoldingId(null);
      setPreviewSection(section);
    }, HOLD_MS);
  };

  const handlePointerMove = (event) => {
    const start = startPosRef.current;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) {
      clearHold();
    }
  };

  const handleClick = (event) => {
    if (heldRef.current) {
      event.preventDefault();
      heldRef.current = false;
    } else {
      setPreviewSection(null);
    }
  };

  return (
    <nav className="folio-wrap home-directory" aria-label="Explore portfolio">
      <ul>
        {portfolioSections.map((section) => {
          const { id, title, description } = section;
          return (
            <ScrollReveal as="li" key={id}>
              <Link
                to={spaceUrl(id)}
                data-holding={holdingId === id || undefined}
                data-previewing={previewSection?.id === id || undefined}
                onPointerDown={(e) => startHold(section, e)}
                onPointerMove={handlePointerMove}
                onPointerUp={clearHold}
                onPointerLeave={clearHold}
                onPointerCancel={clearHold}
                onContextMenu={(e) => {
                  if (window.matchMedia("(max-width: 760px)").matches) {
                    e.preventDefault();
                  }
                }}
                onClick={handleClick}
              >
                <h2>{title}</h2>
                <p>{description}</p>
                <ArrowRight size={20} aria-hidden="true" />
              </Link>
            </ScrollReveal>
          );
        })}
      </ul>

      {previewSection && (
        <div
          className="directory-hold-preview"
          role="status"
          aria-live="polite"
          onClick={() => setPreviewSection(null)}
        >
          <strong>{previewSection.title}</strong>
          <span>{previewSection.description}</span>
        </div>
      )}
    </nav>
  );
}
