"use client";
import { useEffect, useRef, useState } from "react";
import { listingApiBase } from "../lib/listings";
import { avatarSrc } from "../lib/avatar";

export function PhotoEditor({
  url,
  name,
  onSave,
}: {
  url?: string | null;
  name: string;
  onSave: (url: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [picture, setPicture] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [x, setX] = useState(50),
    [y, setY] = useState(50);
  const [busy, setBusy] = useState(false),
    [note, setNote] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!picture) return;
    const size = Math.min(picture.naturalWidth, picture.naturalHeight) / zoom;
    canvas.current
      ?.getContext("2d")
      ?.drawImage(
        picture,
        ((picture.naturalWidth - size) * x) / 100,
        ((picture.naturalHeight - size) * y) / 100,
        size,
        size,
        0,
        0,
        512,
        512,
      );
  }, [picture, zoom, x, y]);
  async function choose(file?: File) {
    if (!file) return;
    if (file.size > 6291456 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setNote("Choose a JPEG, PNG or WebP up to 6 MB.");
      return;
    }
    setBusy(true);
    setNote("");
    const src = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = src;
      await image.decode();
      if (image.naturalWidth * image.naturalHeight > 40000000) throw Error();
      setZoom(1);
      setX(50);
      setY(50);
      setPicture(image);
    } catch {
      setNote("Couldn’t open this picture. Try a smaller photo.");
    } finally {
      URL.revokeObjectURL(src);
      setBusy(false);
    }
  }
  async function save(remove = false) {
    if (remove && !window.confirm("Remove your profile picture?")) return;
    setBusy(true);
    setNote("");
    try {
      let body: FormData | undefined;
      if (!remove) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.current!.toBlob(resolve, "image/jpeg", 0.94),
        );
        if (!blob) throw Error("Choose a picture again.");
        body = new FormData();
        body.append("photo", blob, "profile.jpg");
      }
      const res = await fetch(listingApiBase() + "/profiles/me/photo", {
        credentials: "include",
        method: remove ? "DELETE" : "PUT",
        body,
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.message || "Couldn’t update your photo.");
      onSave(result.avatarUrl);
      setPicture(null);
      setNote(remove ? "Photo removed." : "Photo saved.");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn’t save. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ft-photo" aria-label="Profile picture">
      <div className="ft-portrait">
        {picture ? (
          <canvas
            ref={canvas}
            width={512}
            height={512}
            aria-label="Preview of your cropped picture"
          />
        ) : url ? (
          <img src={avatarSrc(url)} alt="Your profile" />
        ) : (
          name.charAt(0).toUpperCase()
        )}
      </div>
      <div>
        <strong>Profile picture</strong>
        <p>Anyone with the photo link can view it.</p>
        <input
          hidden
          type="file"
          accept="image/jpeg,image/png,image/webp"
          ref={input}
          onChange={(e) => {
            void choose(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {picture && (
          <div className="ft-crop">
            {[
              { label: "Zoom", min: 1, max: 3, step: 0.05, v: zoom, set: setZoom },
              { label: "Left / right", min: 0, max: 100, step: 1, v: x, set: setX },
              { label: "Up / down", min: 0, max: 100, step: 1, v: y, set: setY },
            ].map((a) => (
              <label key={a.label}>
                {a.label}
                <input
                  type="range"
                  min={a.min}
                  max={a.max}
                  step={a.step}
                  value={a.v}
                  onChange={(e) => a.set(Number(e.target.value))}
                />
              </label>
            ))}
          </div>
        )}
        <div className="ft-tools">
          <button
            disabled={busy}
            type="button"
            onClick={() => (picture ? void save() : input.current?.click())}
          >
            {busy ? "Please wait…" : picture ? "Save photo" : url ? "Change photo" : "Add photo"}
          </button>
          {picture ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPicture(null);
                setNote("");
              }}
            >
              Cancel
            </button>
          ) : (
            url && (
              <button type="button" disabled={busy} onClick={() => void save(true)}>
                Remove
              </button>
            )
          )}
        </div>
        {note && <p role="status">{note}</p>}
      </div>
    </section>
  );
}
