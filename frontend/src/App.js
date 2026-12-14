import React, { useEffect, useState, useCallback, lazy } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { homeDestination, portfolioSections, spaceUrl } from "./lib/spaces";
import "./App.css";
import "./portfolio.css";
import Header from "./components/Header";
import Hero from "./components/Hero";
import HomeDirectory from "./components/HomeDirectory";
import HomePractice from "./components/HomePractice";
import ScrollReveal from "./components/ScrollReveal";
import Footer from "./components/Footer";
import SEO from "./components/SEO";
import { Toaster } from "./components/ui/toaster";
import { toast } from "./hooks/use-toast";
import { colorContexts, projects } from "./data/mock";
import {
  initGTM,
  trackPageView,
  trackResumeDownload,
  trackNavigationClick,
  trackProjectClick
} from "./lib/gtm";

import { ContentBoundary, NearViewport } from "./components/ContentBoundary";

const Projects = lazy(() => import("./components/Projects"));
const Skills = lazy(() => import("./components/Skills"));
const WorkbenchSection = lazy(() => import("./components/WorkbenchSection"));
const CaseStudyScreen = lazy(() => import("./components/CaseStudyScreen"));
const EngineeringWiki = lazy(() => import("./components/EngineeringWiki"));
const CommandPalette = lazy(() => import("./components/CommandPalette"));
const PortfolioAssistant = lazy(() => import("./components/PortfolioAssistant"));
const Contact = lazy(() => import("./components/Contact"));

const BACKEND_URL = (process.env.REACT_APP_BACKEND_URL || "").trim();

function App() {
  const [activeThemeId, setActiveThemeId] = useState(() => {
    return document.documentElement.dataset.theme === "clinical-paper" ? "clinical-paper" : "ink";
  });

  const location = useLocation();
  const navigate = useNavigate();
  const spaceId = new URLSearchParams(location.search).get("space") ?? "home";
  const sectionPage = portfolioSections.find(section => section.id === spaceId);
  const legacyDestination = spaceId === "home" ? homeDestination(location.hash.slice(1)) : "";
  const legacySection = legacyDestination && !legacyDestination.startsWith(spaceUrl("home"));
  const selectedProject = projects.find(project => project.slug === spaceId);
  const pagePath = spaceId === "home" ? "/" : "/" + spaceUrl(spaceId);
  const pageTitle = selectedProject ? selectedProject.title + " | Gunvanth Madabattula" :
    sectionPage ? sectionPage.title + " | Gunvanth Madabattula" :
    spaceId === "wiki" ? "Architecture wiki | Gunvanth Madabattula" :
    spaceId === "home" ? undefined : "Page not found | Gunvanth Madabattula";
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [assistantReady, setAssistantReady] = useState(false);

  const activeTheme =
    colorContexts.find((t) => t.id === activeThemeId) || colorContexts[0];

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", activeTheme.id);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(root).getPropertyValue("--pf-canvas").trim());
    if (activeTheme.mode === "light") {
      root.classList.remove("dark");
      root.classList.add("light");
    } else {
      root.classList.remove("light");
      root.classList.add("dark");
    }
    try {
      localStorage.setItem("pf_appearance_v3", activeTheme.id);
    } catch {
      // Ignore storage errors
    }
  }, [activeTheme]);

  useEffect(() => {
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => setAssistantReady(true), { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(() => setAssistantReady(true), 300);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    initGTM();
  }, []);

  useEffect(() => {
    trackPageView(pagePath, document.title);
  }, [pagePath]);

  useEffect(() => {
    if (legacySection) {
      navigate(legacyDestination, { replace: true });
      return;
    }
    const section = spaceId === "home" && location.hash && document.getElementById(location.hash.slice(1));
    if (section) {
      try {
        section.scrollIntoView({ behavior: "instant" });
      } catch {
        section.scrollIntoView({ behavior: "auto" });
      }
    } else {
      try {
        window.scrollTo({ top: 0, behavior: "instant" });
      } catch {
        window.scrollTo(0, 0);
      }
    }
  }, [spaceId, location.hash, location.key, legacyDestination, legacySection, navigate]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleOpenProjectScreen = useCallback((project) => {
    const url = spaceUrl(project.slug);
    trackProjectClick(project.title, "case_study_screen", url);
    navigate(url);
  }, [navigate]);

  const handleOpenWikiScreen = useCallback(() => {
    trackNavigationClick("wiki", "view_switch");
    navigate(spaceUrl("wiki"));
  }, [navigate]);

  const handleNavigateHome = useCallback((targetSectionId) => {
    trackNavigationClick(targetSectionId || "home", "view_switch");
    navigate(homeDestination(targetSectionId));
  }, [navigate]);

  const handleDownloadResume = useCallback(async () => {
    trackResumeDownload("started");
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIOS) {
      const isStandalone = window.navigator.standalone === true ||
        window.matchMedia?.("(display-mode: standalone)")?.matches;
      if (isStandalone) {
        window.location.assign("/Gunvanth_Madabattula_Resume.pdf");
      } else {
        const popup = window.open("/Gunvanth_Madabattula_Resume.pdf", "_blank", "noopener");
        if (!popup) window.location.assign("/Gunvanth_Madabattula_Resume.pdf");
      }
      trackResumeDownload("success", {
        source: "ios_direct",
        filename: "Gunvanth_Madabattula_Resume.pdf"
      });
      return;
    }

    const triggerBlobDownload = (blob) => {
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "Gunvanth_Madabattula_Resume.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    };

    try {
      const endpoint = BACKEND_URL
        ? `${BACKEND_URL}/api/resume/download`
        : "/api/resume/download";
      const response = await fetch(endpoint);
      const contentType = response.headers.get("content-type") || "";

      if (response.ok && contentType.includes("application/pdf")) {
        const blob = await response.blob();
        triggerBlobDownload(blob);
        trackResumeDownload("success", {
          source: "api",
          filename: "Gunvanth_Madabattula_Resume.pdf"
        });
        toast({
          title: "Resume Downloaded",
          description: "Gunvanth_Madabattula_Resume.pdf (Latest 2026 Edition)"
        });
        return;
      }
    } catch {
      // Fall back to static public asset when backend is offline or hosted statically
    }

    try {
      const fallbackRes = await fetch("/Gunvanth_Madabattula_Resume.pdf");
      if (fallbackRes.ok) {
        const blob = await fallbackRes.blob();
        triggerBlobDownload(blob);
        trackResumeDownload("success", {
          source: "static",
          filename: "Gunvanth_Madabattula_Resume.pdf"
        });
        toast({
          title: "Resume Downloaded",
          description: "Gunvanth_Madabattula_Resume.pdf (Latest 2026 Edition)"
        });
        return;
      }
      trackResumeDownload("error", { error_message: "Static resume fetch failed" });
    } catch (err) {
      console.error("Resume download failed:", err);
      trackResumeDownload("error", { error_message: err?.message || "Resume download failed" });
    }

    window.open("/Gunvanth_Madabattula_Resume.pdf", "_blank");
  }, []);

  return (
    <div
      className={`App ${activeTheme.mode === "light" ? "light" : "dark"}`}
      data-theme={activeTheme.id}
      data-space-id={spaceId}
    >
      <SEO path={pagePath} title={pageTitle} description={selectedProject?.description ?? sectionPage?.description} />
      <Header
        dark={activeTheme.mode === "dark"}
        onToggleTheme={() => setActiveThemeId(activeTheme.mode === "dark" ? "clinical-paper" : "ink")}
        activeSpace={selectedProject ? "work" : spaceId}
        onOpenCommand={() => setIsCommandOpen(true)}
      />

      {/* VIEW 1: Dedicated Full-Screen Case Study & Live Motion Architecture Screen */}
      <ContentBoundary key={spaceId}>
      {selectedProject && (
        <CaseStudyScreen
          key={selectedProject.slug}
          project={selectedProject}
          onBack={() => handleNavigateHome("case-studies")}
          onSelectProject={handleOpenProjectScreen}
        />
      )}

      {/* VIEW 2: Dedicated Full-Screen Engineering Wiki & ADRs Screen */}
      {spaceId === "wiki" && (
        <EngineeringWiki
          isStandaloneScreen={true}
          onBack={() => handleNavigateHome("workbench")}
        />
      )}

      </ContentBoundary>

      {/* VIEW 3: Minimal, Low-Scroll Executive Home */}
      {spaceId === "home" && !legacySection && (
        <main>
          <Hero key={location.hash ? "section" : location.key} onDownloadResume={handleDownloadResume} />

          <HomeDirectory />
          <HomePractice />

          <div id="contact">
            <NearViewport><Contact onDownloadResume={handleDownloadResume} /></NearViewport>
          </div>
        </main>
      )}

      {sectionPage && (
        <main className="portfolio-section-page" key={spaceId}>
          <ContentBoundary>
            {spaceId === "work" && <Projects />}
            {spaceId === "skills" && <Skills />}
            {spaceId === "about" && <WorkbenchSection onOpenWikiScreen={handleOpenWikiScreen} />}
          </ContentBoundary>
        </main>
      )}

      {!selectedProject && !sectionPage && spaceId !== "home" && spaceId !== "wiki" && (
        <main className="folio-wrap folio-detail">
          <ScrollReveal>
            <h1 className="detail-title">Page not found</h1>
            <Link className="folio-link" to={spaceUrl("home")}>Return to portfolio</Link>
          </ScrollReveal>
        </main>
      )}

      {assistantReady && <React.Suspense fallback={null}><PortfolioAssistant /></React.Suspense>}
      <Footer />

      {isCommandOpen && <ContentBoundary overlay onClose={() => setIsCommandOpen(false)}>
      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
        activeThemeId={activeThemeId}
        setActiveThemeId={setActiveThemeId}
        onDownloadResume={handleDownloadResume}
        onSelectProject={handleOpenProjectScreen}
        onOpenWikiScreen={handleOpenWikiScreen}
        onNavigateHome={handleNavigateHome}
      />

      </ContentBoundary>}

      <Toaster />
    </div>
  );
}

export default App;
