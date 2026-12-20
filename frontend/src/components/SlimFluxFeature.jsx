import React, { useEffect, useId, useState } from "react";
import { ArrowUpRight, ChevronDown, LockKeyhole, Play } from "lucide-react";
import { downloadLabels, slimFlux } from "../data/mock";
import useSlimFluxDownloads from "../hooks/useSlimFluxDownloads";
import ScrollReveal from "./ScrollReveal";

const scenarios = [
  { label: "Wi-Fi", quality: "1080p", detail: "With enough bandwidth, the student can watch the lesson in full HD." },
  { label: "Slow network", quality: "360p", detail: "When the connection slows, the player can fetch a smaller segment to reduce buffering. The student stays at the same point in the lesson." },
  { label: "Shared link", quality: "Access denied", detail: "Someone opens the lesson link without a valid session. The app blocks playback until it can verify their access." },
];

const mobileQuery = "(max-width: 760px)";

function MobileDrop({ number, title, children }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const trigger = (
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      {number}<span>{title}</span><ChevronDown size={number ? 18 : 16} aria-hidden="true" />
    </button>
  );
  return (
    <div className={number ? "slimflux-step" : "slimflux-note"}>
      {number ? <h4>{trigger}</h4> : trigger}
      <div className="slimflux-panel" id={id} aria-hidden={!open} inert={!open}>
        <div><div className="slimflux-copy">{children}</div></div>
      </div>
    </div>
  );
}

function SlimFluxFlow() {
  const [mobile, setMobile] = useState(() => window.matchMedia(mobileQuery).matches);
  useEffect(() => {
    const query = window.matchMedia(mobileQuery);
    const update = () => setMobile(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return (
    <ol className="slimflux-flow">
      {slimFlux.stages.map(({ title, text, note }, index) => {
        const number = <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>;
        const body = <>
          <p>{text}</p>
          {note && (mobile ? <MobileDrop title="How Azure SAS works"><p>{note}</p></MobileDrop> : <details>
            <summary>How Azure SAS works <ChevronDown size={16} aria-hidden="true" /></summary>
            <p>{note}</p>
          </details>)}
        </>;
        return (
          <li key={title}>
            {mobile ? (
              <MobileDrop number={number} title={title}>{body}</MobileDrop>
            ) : (
              <>{number}<div><h4>{title}</h4>{body}</div></>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export default function SlimFluxFeature() {
  const { metric, week } = downloadLabels(useSlimFluxDownloads());
  const [activePackage, setActivePackage] = useState(0);
  const sdk = slimFlux.packages[activePackage];
  const [selected, setSelected] = useState(1);
  const scenario = scenarios[selected];
  const blocked = selected === 2;
  return (
    <section className="folio-wrap home-practice slimflux" aria-labelledby="slimflux-heading">
      <ScrollReveal>
        <span className="slimflux-kicker">Open source · Video SDK</span>
        <h2 id="slimflux-heading">{slimFlux.name}</h2>
        <p className="slimflux-downloads">
          <strong>{metric}</strong>
          <span>Across 3 packages · {week}</span>
        </p>
        <p>{slimFlux.problem}</p>
        <p>{slimFlux.approach}</p>
        <div className="slimflux-links">
          <a className="folio-link" href={slimFlux.repo}>GitHub <ArrowUpRight size={15} aria-hidden="true" /></a>
          <a className="folio-link" href="https://www.npmjs.com/search?q=slimflux">npm <ArrowUpRight size={15} aria-hidden="true" /></a>
          <a className="folio-link" href={slimFlux.repo + "#sdk-integration"}>Integration guide <ArrowUpRight size={15} aria-hidden="true" /></a>
        </div>
      </ScrollReveal>
      <ScrollReveal className="slimflux-story">
        <h3>From a course upload to the first frame</h3>
        <SlimFluxFlow />
        <div className="slimflux-example">
          <h4>Playback example</h4>
          <div className="slimflux-choices" role="group" aria-label="Choose a playback scenario">
            {scenarios.map(({ label }, index) => (
              <button key={label} type="button" aria-pressed={selected === index}
                onClick={() => setSelected(index)}>{label}</button>
            ))}
          </div>
          <div aria-live="polite" aria-atomic="true">
            <div className="slimflux-track">
              {blocked ? <LockKeyhole size={17} aria-hidden="true" /> : <Play size={16} fill="currentColor" aria-hidden="true" />}
              <div aria-hidden="true">
                {Array.from({ length: 18 }, (_, i) => (
                  <i key={i} style={{ height: blocked ? "10%" : selected === 1 && i >= 6 ? "35%" : "100%" }} />
                ))}
              </div>
              <strong>{scenario.quality}</strong>
            </div>
            <p>{scenario.detail}</p>
          </div>
        </div>
      </ScrollReveal>
      <ScrollReveal className="slimflux-sdk">
        <h3>Three npm packages, 11 entry points</h3>
        <div className="slimflux-selector" role="group" aria-label="Explore SDK packages">
          {slimFlux.packages.map(({ name, purpose }, index) => (
            <button type="button" key={name} aria-pressed={index === activePackage}
              onClick={() => setActivePackage(index)} aria-controls="slimflux-imports">
              <code>{name}</code>
              <span>{purpose}</span>
            </button>
          ))}
        </div>
        <div id="slimflux-imports" aria-live="polite">
          <ul>
            {sdk.entries.map(([suffix, description, exports]) => (
              <li key={suffix}>
                <code>{sdk.name}{suffix}</code>
                <div><p>{description}</p><code>{exports}</code></div>
              </li>
            ))}
          </ul>
          {sdk.requests && (
            <div className="slimflux-delivery">
              <h4>How a lesson reaches the player</h4>
              <p>{sdk.delivery}</p>
              <dl>
                {sdk.requests.map(([path, description]) => (
                  <div key={path}>
                    <dt><code>{path}</code></dt>
                    <dd>{description}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <a className="folio-link" href={"https://www.npmjs.com/package/" + sdk.name}>
            View {sdk.name} on npm <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
      </ScrollReveal>
    </section>
  );
}
