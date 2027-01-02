"use client";
import { useState, useRef, useEffect } from "react";
import { startMap, moveMap, zoomMap, pinText, visibleTiles } from "@flatmate/shared";

export function MapPicker({
  pin,
  city,
  onChange,
}: {
  pin: string;
  city: string;
  onChange: (pin: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => startMap(pin, city));
  const [width, setWidth] = useState(0);
  const [note, setNote] = useState("");
  const surface = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!open || !surface.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(surface.current);
    return () => observer.disconnect();
  }, [open]);
  return (
    <section className="pin-picker">
      <strong>Property location</strong>
      <small>Only you can see the exact pin. Other people see the approximate area.</small>
      {!open ? (
        <div>
          <button
            type="button"
            onClick={() => {
              setView(startMap(pin, city));
              setNote("");
              setOpen(true);
            }}
          >
            {pin ? "Edit saved pin" : "＋ Pin on map"}
          </button>
          {pin && (
            <button type="button" onClick={() => onChange("")}>
              Remove pin
            </button>
          )}
        </div>
      ) : (
        <>
          <small>Drag the map or tap a building to center the pin. Use + to zoom in.</small>
          <div className="pin-frame">
            <div
              ref={surface}
              className="pin-map"
              tabIndex={0}
              aria-label="Property map. Arrow keys move, plus and minus zoom."
              onKeyDown={(e) => {
                const dx = e.key === "ArrowRight" ? 30 : e.key === "ArrowLeft" ? -30 : 0,
                  dy = e.key === "ArrowDown" ? 30 : e.key === "ArrowUp" ? -30 : 0;
                if (dx || dy) {
                  e.preventDefault();
                  setView(moveMap(view, dx, dy));
                }
                if (e.key === "+" || e.key === "-") setView(zoomMap(view, e.key === "+" ? 1 : -1));
              }}
              onPointerDown={(e) => {
                if (!e.isPrimary) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                start.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerMove={(e) => {
                if (start.current && e.isPrimary)
                  setDrag({ x: e.clientX - start.current.x, y: e.clientY - start.current.y });
              }}
              onPointerCancel={() => {
                start.current = null;
                setDrag({ x: 0, y: 0 });
              }}
              onPointerUp={(e) => {
                if (!start.current || !e.isPrimary) return;
                const dx = e.clientX - start.current.x,
                  dy = e.clientY - start.current.y;
                const r = e.currentTarget.getBoundingClientRect();
                setView(
                  Math.hypot(dx, dy) < 5
                    ? moveMap(
                        view,
                        e.clientX - r.left - r.width / 2,
                        e.clientY - r.top - r.height / 2,
                      )
                    : moveMap(view, -dx, -dy),
                );
                start.current = null;
                setDrag({ x: 0, y: 0 });
                setNote("");
              }}
            >
              {width > 0 &&
                visibleTiles(view, width, 300).map((tile) => (
                  <img
                    key={tile.key}
                    alt=""
                    draggable={false}
                    referrerPolicy="origin"
                    src={tile.src}
                    onError={() =>
                      setNote("Map tile unavailable. Check your connection or zoom out.")
                    }
                    style={{ left: tile.left + drag.x, top: tile.top + drag.y }}
                  />
                ))}
              <i aria-hidden="true" />
            </div>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              © OpenStreetMap contributors
            </a>
          </div>
          <div>
            {[1, -1].map((delta) => (
              <button
                key={delta}
                type="button"
                aria-label={delta === 1 ? "Zoom in" : "Zoom out"}
                onClick={() => {
                  setNote("");
                  setView(zoomMap(view, delta));
                }}
              >
                {delta === 1 ? "+" : "−"}
              </button>
            ))}
            {typeof navigator !== "undefined" && navigator.geolocation && (
              <button
                type="button"
                onClick={() => {
                  setNote("Finding your location…");
                  navigator.geolocation.getCurrentPosition(
                    ({ coords }) => {
                      setView({ lat: coords.latitude, lon: coords.longitude, zoom: 18 });
                      setNote("");
                    },
                    () => setNote("Location unavailable. Move the pin manually."),
                    { timeout: 10000, enableHighAccuracy: true },
                  );
                }}
              >
                Use my location
              </button>
            )}
          </div>
          {note && <small role="status">{note}</small>}
          <div>
            <button
              type="button"
              className="set-pin"
              onClick={() => {
                onChange(pinText(view));
                setOpen(false);
              }}
            >
              Use this pin
            </button>
            <button type="button" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </>
      )}
    </section>
  );
}
