import React, { useEffect, useRef, useState } from "react";
import { Menu, Moon, Search, Sun, X } from "lucide-react";
import { ReactComponent as BrandMark } from "../assets/gm-logo.svg";
import { Link } from "react-router-dom";
import { spaceUrl } from "../lib/spaces";
import { trackNavigationClick } from "../lib/gtm";

const links = [
  ["Work", "work"], ["Skills", "skills"],
  ["About", "about"], ["Wiki", "wiki"], ["Contact", "home", "contact"]
];

export default function Header({ onOpenCommand, activeSpace, dark, onToggleTheme }) {
  const [open, setOpen] = useState(false);
  const header = useRef(null);
  const toggle = useRef(null);

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 761px)");
    const close = () => setOpen(false);
    const outside = event => {
      if (!header.current?.contains(event.target)) close();
    };
    const escape = event => {
      if (event.key === "Escape") {
        close();
        toggle.current?.focus();
      }
    };
    desktop.addEventListener("change", close);
    window.addEventListener("popstate", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      desktop.removeEventListener("change", close);
      window.removeEventListener("popstate", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function navigate(destination) {
    setOpen(false);
    trackNavigationClick(destination, "header");
  }

  return (
    <header ref={header} className="folio-header">
      <div className="folio-wrap folio-nav">
        <Link className="wordmark" to={spaceUrl("home")} onClick={() => navigate("home")} aria-label="Gunvanth Madabattula, home">
          <BrandMark aria-hidden="true" focusable="false" />
        </Link>
        <button ref={toggle} className="nav-toggle" type="button" aria-controls="portfolio-nav"
          aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(value => !value)}>
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <nav id="portfolio-nav" data-open={open || undefined} aria-label="Main navigation">
          {links.map(([label, space, section]) => (
            <Link key={label} to={spaceUrl(space, section)} aria-current={activeSpace === space && !section ? "page" : undefined} onClick={() => navigate(section || space)}>{label}</Link>
          ))}
          <button className="quick-search" onClick={() => { setOpen(false); onOpenCommand(); }} aria-label="Search portfolio" title="Search portfolio (Ctrl or Command + K)"><Search size={17} /><span className="nav-search-label">Search portfolio</span></button>
        </nav>
        <button type="button" className="theme-switch" role="switch" aria-label="Dark mode"
          aria-checked={dark} onClick={onToggleTheme} title={dark ? "Switch to light mode" : "Switch to dark mode"}>
          <span className="theme-track" aria-hidden="true">
            <span className="theme-thumb">
              <Sun size={16} fill="currentColor" />
              <Moon size={16} fill="currentColor" />
            </span>
          </span>
        </button>
      </div>
    </header>
  );
}
