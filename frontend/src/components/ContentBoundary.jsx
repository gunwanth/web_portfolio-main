import React, { Component, Suspense, useEffect, useRef, useState } from "react";

function Skeleton() {
  return <div className="content-skeleton folio-wrap" role="status" aria-label="Loading content">
    <i /><i /><i />
  </div>;
}

export class ContentBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    const { children, overlay, onClose } = this.props;
    const placeholder = this.state.failed
      ? <div className="folio-wrap load-recovery" role="alert">This section couldn’t load. <button className="folio-link" onClick={() => window.location.reload()}>Reload page</button></div>
      : <Skeleton />;
    const fallback = overlay ? <div className="search-loading">
      <button className="folio-link" onClick={onClose}>Close search</button>{placeholder}
    </div> : placeholder;
    return this.state.failed ? fallback : <Suspense fallback={fallback}>{children}</Suspense>;
  }
}

export function NearViewport({ children }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(() => !window.IntersectionObserver || window.location.hash === "#contact");
  useEffect(() => {
    if (ready) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setReady(true);
    }, { rootMargin: "600px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ready]);
  return <div ref={ref}>{ready ? <ContentBoundary>{children}</ContentBoundary> : <Skeleton />}</div>;
}

