import React, { useLayoutEffect, useRef } from "react";
import { useStaticMotion } from "../hooks/useStaticMotion";

// Reserve the full text's wrapping. Only the visual text node changes while typing.
export default function TypedText({ children: text }) {
  const root = useRef(null);
  const display = useRef(null);
  const reduced = useStaticMotion();

  useLayoutEffect(() => {
    const element = root.current;
    const node = display.current;
    if (reduced || !window.IntersectionObserver) return;
    node.textContent = "";
    let elapsed = 0;
    let previous;
    let frame;
    let count = 0;
    const duration = Math.min(900, Math.max(320, text.length * 16));
    function write(now) {
      elapsed += previous === undefined ? 0 : now - previous;
      previous = now;
      const next = Math.min(text.length, Math.ceil(text.length * elapsed / duration));
      if (next !== count) node.textContent = text.slice(0, next);
      count = next;
      if (count < text.length) frame = requestAnimationFrame(write);
      else observer.disconnect();
    }
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      previous = undefined;
      if (entry.isIntersecting) frame = requestAnimationFrame(write);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      node.textContent = text;
    };
  }, [text, reduced]);

  return <span className="typed-text" ref={root}>
    <span className="typed-measure">{text}</span>
    <span className="typed-ink" aria-hidden="true" ref={display}>{text}</span>
  </span>;
}
