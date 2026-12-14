import React, { useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowDownToLine } from "lucide-react";
import { Link } from "react-router-dom";
import { spaceUrl } from "../lib/spaces";
import Portrait from "./Portrait";
import { personalInfo } from "../data/mock";
import { useStaticMotion } from "../hooks/useStaticMotion";

const names = ["Gunvanth", "Madabattula"];

export default function Hero({ onDownloadResume }) {
  const hero = useRef(null);
  const staticMotion = useStaticMotion();
  const [opening, setOpening] = useState(() => !staticMotion && !window.location.hash);

  useLayoutEffect(() => {
    if (!opening) return;
    if (staticMotion) {
      setOpening(false);
      return;
    }

    const restoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    try {
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch {
      window.scrollTo(0, 0);
    }
    const section = hero.current;
    let cancelled = false;
    let frame;
    const players = [];
    const finish = () => setOpening(false);
    // Paint the assembled mark immediately. Measure destinations only after the
    // heading font has settled, so a font swap cannot move the letter destinations.
    async function play() {
      const [{ animate }] = await Promise.all([
        import("motion/mini"),
        document.fonts?.load('600 1em "Barlow Condensed"')
      ]);
      if (cancelled) return;
      frame = requestAnimationFrame(() => {
        const facets = Array.from(section.querySelectorAll(".name-facet"));
        const targets = section.querySelectorAll(".name-anchor");
        const moves = facets.map((facet, i) => {
          const from = facet.getBoundingClientRect();
          const to = targets[i].getBoundingClientRect();
          return `translate(${to.left - from.left}px, ${to.top - from.top}px)`;
        });
        section.dataset.playing = "";
        facets.forEach((facet, i) => {
          players.push(animate(facet, {
            transform: ["translate(0px, 0px)", moves[i]],
          }, { delay: .55, duration: .85, ease: [.45, 0, .18, 1] }));
        });
      });
    }
    play().catch(() => { if (!cancelled) finish(); });
    const fallback = window.setTimeout(finish, 5500);
    const viewportWidth = window.innerWidth;
    const skipOnResize = () => { if (window.innerWidth !== viewportWidth) finish(); };
    const interrupts = { pointerdown: finish, keydown: finish, wheel: finish, resize: skipOnResize };
    Object.entries(interrupts).forEach(([type, handler]) => window.addEventListener(type, handler, { passive: true }));
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      clearTimeout(fallback);
      players.forEach(player => player.stop());
      delete section.dataset.playing;
      window.history.scrollRestoration = restoration;
      Object.entries(interrupts).forEach(([type, handler]) => window.removeEventListener(type, handler));
    };
  }, [opening, staticMotion]);

  return (
    <section ref={hero} className="folio-hero portrait-stage" data-opening={opening || undefined} aria-labelledby="intro-name">
      {opening && <div className="opening-monogram" aria-hidden="true">
        {names.map(word => (
          <span key={word} className="name-facet">{word[0]}</span>
        ))}
      </div>}
      <div className="portrait-disc" aria-hidden="true" />
      <div className="intro-copy">
        <p className="folio-meta">{personalInfo.currentRole}</p>
        <h1 id="intro-name" aria-label="Gunvanth Madabattula">
          {names.map(word => (
            <span className="name-line" aria-hidden="true" key={word}>
              <span className="name-anchor">
                <span className="name-letter">{word[0]}</span>
              </span><span className="name-rest" onAnimationEnd={(event) => {
                if (word === "Madabattula" && event.animationName === "reveal-name") setOpening(false);
              }}>{word.slice(1)}</span>
            </span>
          ))}
        </h1>
        <div className="intro-text">{personalInfo.introduction}</div>
        <div className="intro-actions">
          <Link className="folio-button" to={spaceUrl("work")}>View my work <ArrowDown size={15} /></Link>
          <button className="folio-link" onClick={onDownloadResume}>Résumé <ArrowDownToLine size={14} /></button>
        </div>
        <p className="hero-location">Working remotely from {personalInfo.location.split(",")[0]}, India</p>
      </div>
      <Portrait opening={opening} staticMotion={staticMotion} />
    </section>
  );
}
