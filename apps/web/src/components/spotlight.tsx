"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { spotlights } from "@flatmate/shared";

type Counts = { flatmates: number; total: number };
export function Spotlight({ counts }: { counts?: Counts }) {
  const [position, setPosition] = useState(counts ? 1 : 0);
  const [loaded, setLoaded] = useState<number[]>([]);
  const [direction, setDirection] = useState(1);
  const start = useRef<{ x: number; y: number } | null>(null);
  const item = spotlights[position];
  const go = (step: number) => {
    setDirection(Math.sign(step));
    setPosition((current) => (current + step + spotlights.length) % spotlights.length);
  };
  const caption = counts
    ? item.id === "people"
      ? counts.flatmates + " profiles to explore"
      : item.id === "home"
        ? counts.total + " active listings"
        : "Chores, expenses and agreements"
    : item.label;
  return (
    <section
      className={"ft-stage" + (counts ? " ft-wide" : "")}
      aria-roledescription="carousel"
      aria-label="Explore Flattik"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          go(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
      onTouchStart={(e) => {
        const t = e.touches[0];
        start.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        if (!start.current) return;
        const t = e.changedTouches[0],
          dx = t.clientX - start.current.x,
          dy = t.clientY - start.current.y;
        start.current = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1);
      }}
      onTouchCancel={() => {
        start.current = null;
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const el = e.currentTarget,
          r = el.getBoundingClientRect();
        el.style.setProperty("--pan-x", (0.5 - (e.clientX - r.left) / r.width) * 16 + "px");
        el.style.setProperty("--pan-y", (0.5 - (e.clientY - r.top) / r.height) * 16 + "px");
      }}
      onPointerLeave={(e) => {
        e.currentTarget.style.removeProperty("--pan-x");
        e.currentTarget.style.removeProperty("--pan-y");
      }}
    >
      <div className="ft-photos" aria-hidden="true">
        {spotlights.map(
          (photo, i) =>
            (i === position || loaded.includes(i)) && (
              <img
                key={photo.id}
                onLoad={() => setLoaded((prev) => (prev.includes(i) ? prev : [...prev, i]))}
                className={i === position ? "ft-active" : ""}
                src={"/editorial/" + photo.id + ".jpg"}
                width="1080"
                height="1080"
                decoding="async"
                loading={i === position ? "eager" : "lazy"}
                alt=""
                fetchPriority={i === (counts ? 1 : 0) ? "high" : "low"}
                draggable={false}
              />
            ),
        )}
      </div>
      <div className="ft-counter" aria-hidden="true">
        <b>0{position + 1}</b>
        <span />0{spotlights.length}
      </div>
      <div className="ft-caption" aria-live="polite" aria-atomic="true">
        <div key={item.id} className={direction > 0 ? "ft-forward" : "ft-back"}>
          <p>{caption}</p>
          <h2>
            <Link href={counts ? item.web : item.publicHref}>
              {item.title} <span aria-hidden="true">↗</span>
            </Link>
          </h2>
        </div>
      </div>
      <div className="ft-switch">
        <div className="ft-bars">
          {spotlights.map((slide, i) => (
            <button
              key={slide.id}
              aria-current={position === i ? "true" : undefined}
              aria-label={"Show " + slide.label}
              onClick={() => go(i - position)}
            />
          ))}
        </div>
        {[-1, 1].map((d) => (
          <button
            className="ft-arrow"
            key={d}
            aria-label={d < 0 ? "Previous slide" : "Next slide"}
            onClick={() => go(d)}
          >
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ transform: d < 0 ? "rotate(180deg)" : undefined }}
            >
              <path d="M4 12h16m-7-7 7 7-7 7" />
            </svg>
          </button>
        ))}
      </div>
    </section>
  );
}
