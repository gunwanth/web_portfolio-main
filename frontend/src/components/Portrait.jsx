import React, { useEffect, useRef, useState } from "react";
import portrait from "../assets/gunvanth-cutout.webp";

const frame = { width: 640, height: 630 };
const portraitWidth = 600;
const portraitHeight = portraitWidth * 1190 / 1322;
const placement = {
  x: (frame.width - portraitWidth) / 2,
  y: frame.height - portraitHeight,
  width: portraitWidth,
  height: portraitHeight
};
const tile = 5;

export default function Portrait({ opening, staticMotion }) {
  const canvas = useRef(null);
  const [finished, setFinished] = useState(false);
  const still = staticMotion || finished;

  useEffect(() => {
    if (opening || still) return;
    const ctx = canvas.current.getContext("2d");
    if (!ctx) {
      setFinished(true);
      return;
    }

    let animationFrame;
    const step = window.matchMedia("(max-width: 760px), (hover: none) and (pointer: coarse)").matches ? 8 : tile;
    const photo = new Image();
    photo.decoding = "async";
    photo.fetchPriority = "high";
    photo.onload = () => {
      const cols = Math.floor(frame.width / step);
      const rows = Math.floor(frame.height / step);
      const cutout = document.createElement("canvas");
      cutout.width = frame.width;
      cutout.height = frame.height;
      const surface = cutout.getContext("2d");
      surface.drawImage(photo, placement.x, placement.y, placement.width, placement.height);
      ctx.drawImage(cutout, 0, 0, cols, rows);
      const { data } = ctx.getImageData(0, 0, cols, rows);
      const particles = [];
      for (let i = 0; i < cols * rows; i++) {
        const alpha = data[i * 4 + 3] / 255;
        if (!alpha) continue;
        const angle = Math.random() * 2 * Math.PI;
        const distance = 45 + Math.random() * 245;
        particles.push({
          x: (i % cols) * step, y: Math.floor(i / cols) * step,
          dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance,
          delay: Math.random() * 0.22,
          color: `rgba(${data[i * 4]}, ${data[i * 4 + 1]}, ${data[i * 4 + 2]}, ${alpha})`
        });
      }

      const start = performance.now();
      function draw(now) {
        const time = (now - start) / 1000;
        ctx.clearRect(0, 0, frame.width, frame.height);
        for (const p of particles) {
          const progress = Math.min(1, Math.max(0, (time - p.delay) / 0.95));
          if (!progress) continue;
          const drift = (1 - progress) ** 3;
          ctx.fillStyle = p.color;
          const size = step * (1 - 0.8 * drift);
          ctx.fillRect(Math.round(p.x + p.dx * drift), Math.round(p.y + p.dy * drift), size, size);
        }
        const detail = Math.min(1, Math.max(0, (time - 1.17) / 0.32));
        ctx.globalAlpha = detail;
        ctx.drawImage(cutout, 0, 0);
        ctx.globalAlpha = 1;
        if (detail === 1) setFinished(true);
        else animationFrame = requestAnimationFrame(draw);
      }
      animationFrame = requestAnimationFrame(draw);
    };
    photo.onerror = () => setFinished(true);
    photo.src = portrait;
    return () => {
      photo.onload = photo.onerror = null;
      cancelAnimationFrame(animationFrame);
    };
  }, [opening, still]);

  return (
    <div className="hero-portrait" role="img" aria-label="Portrait of Gunvanth Madabattula in a blazer">
      <svg aria-hidden="true" viewBox={`0 0 ${frame.width} ${frame.height}`} style={{ visibility: still ? "visible" : "hidden" }}>
        <image href={portrait} {...placement} />
      </svg>
      {!still && <canvas ref={canvas} width={frame.width} height={frame.height} aria-hidden="true" />}
    </div>
  );
}
