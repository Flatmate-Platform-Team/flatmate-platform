"use client";
import { momentMediaUrl } from "@/lib/moments";

import { Skeleton } from "@/components/skeleton";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ProductNav } from "../../components/product-nav";
import { loadMomentFeed, momentsRequest, type WebMoment } from "../../lib/moments";

type Detail = WebMoment & { viewCount?: number | null };
type Reply = { id: string; body: string; sender: { displayName: string } };
const emojis = ["❤️", "😂", "😍", "👏", "🔥", "🥹", "✨"];
const stickers = ["", "✨", "🪴", "☀️", "🏠", "☕", "🎧", "🐈", "🌿", "🫶"];
const mediaFilter = (filter?: string) =>
  filter === "mono" ? "grayscale(1)" : filter === "warm" ? "sepia(.22) saturate(1.15)" : undefined;

export default function StoriesPage() {
  const [rows, setRows] = useState<WebMoment[]>([]);
  const [memories, setMemories] = useState<WebMoment[]>([]);
  const [me, setMe] = useState("");
  const [publicMoments, setPublicMoments] = useState(false);
  const [tab, setTab] = useState<"feed" | "memories">("feed");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [compose, setCompose] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [replies, setReplies] = useState<Reply[] | null>(null);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [caption, setCaption] = useState("");
  const [overlay, setOverlay] = useState("");
  const [sticker, setSticker] = useState("");
  const [filter, setFilter] = useState("natural");
  const [audience, setAudience] = useState("FRIENDS");
  const [allowSaving, setAllowSaving] = useState(false);
  const [shareLocation, setShareLocation] = useState(false);
  const [location, setLocation] = useState("");

  const replayed = useRef(false);
  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [feed, saved, user, privacy] = await Promise.all([
        loadMomentFeed(),
        momentsRequest<{ moments: WebMoment[] }>("/moments/memories"),
        momentsRequest<{ user: { id: string } }>("/auth/me"),
        momentsRequest<{ momentsPublic: boolean }>("/moments/settings"),
      ]);
      setRows(feed);
      if (new URLSearchParams(window.location.search).get("mine") === "1" && !replayed.current) {
        replayed.current = true;
        const first = feed
          .filter((m) => m.ownerId === user.user.id && Date.parse(m.expiresAt) > Date.now())
          .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0];
        if (first) setSelected(first.id);
        else setError("Your Moments have expired. Share a new one.");
      }
      setMemories(saved.moments);
      setMe(user.user.id);
      setPublicMoments(privacy.momentsPublic);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load Moments.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setCompose(params.get("compose") === "1");
    setSelected(params.get("moment"));
    void refresh();
  }, [refresh]);
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const deck = useMemo(
    () =>
      [...(tab === "memories" ? memories : rows)].sort(
        (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
      ),
    [tab, memories, rows],
  );
  const playback = useMemo(
    () =>
      tab === "feed" && deck.some((item) => item.id === selected && item.ownerId === me)
        ? deck.filter((item) => item.ownerId === me)
        : deck,
    [tab, deck, selected, me],
  );
  useEffect(() => {
    if (!detail || tab !== "feed") return;
    const timer = setTimeout(
      () => {
        setRows((items) => items.filter((item) => item.id !== detail.id));
        setSelected(null);
      },
      Math.max(0, Date.parse(detail.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [detail, tab]);
  const index = playback.findIndex((item) => item.id === selected);
  const move = useCallback(
    (step: number) => {
      if (index < 0) return;
      const next = playback[index + step];
      if (next) setSelected(next.id);
      else if (step > 0) setSelected(null);
    },
    [playback, index],
  );

  useEffect(() => {
    if (!selected) {
      setDetail(null);
      return;
    }
    let active = true;
    setDetail(null);
    setReplies(null);
    setReply("");
    setProgress(0);
    setPaused(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    setNotice("");
    const path = `/moments/${encodeURIComponent(selected)}`;
    void momentsRequest<{ moment: Detail }>(path + (tab === "memories" ? "/memory" : ""))
      .then((result) => {
        if (active) setDetail(result.moment);
      })
      .catch((reason) => {
        if (active) {
          setError(reason.message);
          setSelected(null);
        }
      });
    if (tab !== "memories")
      void momentsRequest(path + "/views", { method: "POST" }).catch(() => undefined);
    return () => {
      active = false;
    };
  }, [selected, tab]);
  useEffect(() => {
    if (!selected && !compose) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        setSelected(null);
        setCompose(false);
      }
      if (
        selected &&
        !(event.target instanceof HTMLInputElement) &&
        !(event.target instanceof HTMLTextAreaElement)
      ) {
        if (event.key === "ArrowRight") move(1);
        if (event.key === "ArrowLeft") move(-1);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [selected, compose, busy, move]);
  useEffect(() => {
    if (!selected && !compose) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>(
      compose ? ".web-moment-dialog" : ".web-moment-viewer",
    );
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], video[controls]",
        ) ?? [],
      );
    focusable()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const elements = focusable();
      if (!elements.length) return;
      if (event.shiftKey && document.activeElement === elements[0]) {
        event.preventDefault();
        elements[elements.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === elements[elements.length - 1]) {
        event.preventDefault();
        elements[0].focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, [selected, compose]);
  useEffect(() => {
    if (
      !detail ||
      detail.mediaType !== "PHOTO" ||
      paused ||
      replies !== null ||
      busy ||
      tab === "memories"
    )
      return;
    const timer = window.setInterval(() => setProgress((value) => Math.min(100, value + 2)), 140);
    return () => window.clearInterval(timer);
  }, [detail, paused, replies, busy, tab]);
  useEffect(() => {
    if (progress >= 100 && detail?.id === selected) move(1);
  }, [progress, detail?.id, selected, move]);

  async function action(path: string, method: string, body?: object) {
    setBusy(true);
    setNotice("");
    try {
      return await momentsRequest<any>(path, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Could not complete the action.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  function chooseFile(next: File | undefined) {
    setNotice("");
    if (!next) {
      setFile(null);
      return;
    }
    const photo = ["image/jpeg", "image/png", "image/webp"].includes(next.type);
    const video = ["video/mp4", "video/quicktime"].includes(next.type);
    if ((!photo && !video) || next.size > (photo ? 10 : 50) * 1024 * 1024) {
      setFile(null);
      setNotice("Choose a JPEG, PNG or WebP up to 10 MB, or an MP4 or MOV up to 50 MB.");
      return;
    }
    setFile(next);
  }
  async function publish(event: FormEvent) {
    event.preventDefault();
    if (!file || (shareLocation && location.trim().length < 2)) {
      setNotice("Choose media and enter a location if sharing it.");
      return;
    }
    const form = new FormData();
    form.append("media", file);
    form.append("caption", caption.trim());
    form.append("overlayText", overlay.trim());
    form.append("sticker", sticker);
    form.append("filter", filter);
    form.append("audience", audience);
    form.append("allowSaving", String(allowSaving));
    form.append("locationLabel", shareLocation ? location.trim() : "");
    setBusy(true);
    setNotice("");
    try {
      const result = await momentsRequest<{ moment: WebMoment }>("/moments", {
        method: "POST",
        body: form,
      });
      setCompose(false);
      setFile(null);
      setCaption("");
      setOverlay("");
      setSticker("");
      setFilter("natural");
      setAudience("FRIENDS");
      setAllowSaving(false);
      setShareLocation(false);
      setLocation("");
      setTab("feed");
      setRows((current) => [result.moment, ...current]);
      setSelected(result.moment.id);
      setNotice("Moment published.");
      void refresh();
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Could not publish this Moment.");
    } finally {
      setBusy(false);
    }
  }
  const path = `/moments/${encodeURIComponent(selected ?? "")}`;
  async function react(emoji: string) {
    const remove = detail?.myReaction === emoji;
    if (
      await action(path + "/reactions", remove ? "DELETE" : "POST", remove ? undefined : { emoji })
    ) {
      setDetail((current) =>
        current ? { ...current, myReaction: remove ? null : emoji } : current,
      );
      setNotice(remove ? "Reaction removed." : "Reaction sent.");
    }
  }
  async function openReplies() {
    setRepliesLoading(true);
    try {
      const result = await action(path + "/replies", "GET");
      if (result) setReplies(result.replies);
    } finally {
      setRepliesLoading(false);
    }
  }
  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!reply.trim()) return;
    const result = await action(path + "/replies", "POST", { body: reply.trim() });
    if (result?.reply) {
      setReplies((current) => [...(current ?? []), result.reply]);
      setReply("");
      setNotice("Private reply sent.");
    }
  }
  async function save() {
    const result = await action(path + "/save", "POST");
    if (result) {
      setNotice("Saved to private Memories.");
      void refresh();
    }
  }
  async function removeMemory(id: string) {
    if (await action(`/moments/${encodeURIComponent(id)}/save`, "DELETE")) {
      setMemories((current) => current.filter((item) => item.id !== id));
      setSelected(null);
      setNotice("Removed from Memories.");
    }
  }

  return (
    <main className="product-page">
      <ProductNav active="Moments" />
      <section className="shell web-moments-page">
        <p className="dashboard-kicker">LIFE, SHARED</p>
        <h1>Flatmate Moments.</h1>
        <p>See everyday moments from your community. Stories disappear after 24 hours.</p>
        <div className="web-moment-actions">
          <button
            className="dashboard-primary"
            onClick={() => {
              setNotice("");
              setCompose(true);
            }}
          >
            ＋ Share a Moment
          </button>
          <button
            className="text-link"
            onClick={() => {
              setTab(tab === "feed" ? "memories" : "feed");
              setSelected(null);
              setNotice("");
            }}
          >
            {tab === "feed" ? "Private Memories" : "Back to feed"}
          </button>
        </div>
        {error && (
          <p role="alert">
            {error}{" "}
            <button className="text-link" onClick={() => void refresh()}>
              Retry
            </button>
          </p>
        )}
        {notice && !selected && !compose && <p role="status">{notice}</p>}
        {loading && <Skeleton shape="homes" label="Loading Moments" />}
        {!loading && !deck.length && <p>No {tab === "feed" ? "Moments" : "Memories"} yet.</p>}
        <div className="web-moment-grid">
          {deck.map((item) => (
            <button key={item.id} className="web-moment-card" onClick={() => setSelected(item.id)}>
              {item.mediaType === "PHOTO" ? (
                <img loading="lazy" decoding="async" src={momentMediaUrl(item.mediaUrl)} alt="" />
              ) : (
                <video src={momentMediaUrl(item.mediaUrl)} muted preload="metadata" />
              )}
              <span>
                <strong>{item.owner.displayName}</strong>
                <small>{item.expired ? "Private memory" : item.caption || "View Moment"}</small>
              </span>
            </button>
          ))}
        </div>
      </section>
      {compose && (
        <div className="web-moment-backdrop">
          <section
            className="web-moment-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Share a Moment"
          >
            <button
              className="web-moment-close"
              disabled={busy}
              onClick={() => {
                setCompose(false);
                setNotice("");
              }}
            >
              ×
            </button>
            <h2>Share a Moment</h2>
            <form className="web-moment-form" onSubmit={publish}>
              <label>
                Photo or short video
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
                  onChange={(event) => chooseFile(event.target.files?.[0])}
                  required
                />
              </label>
              {preview && (
                <div className="web-moment-media web-moment-preview">
                  {file?.type.startsWith("video/") ? (
                    <video src={preview} controls style={{ filter: mediaFilter(filter) }} />
                  ) : (
                    <img
                      loading="lazy"
                      decoding="async"
                      src={preview}
                      alt="Moment preview"
                      style={{ filter: mediaFilter(filter) }}
                    />
                  )}
                  {(overlay || sticker) && (
                    <div className="web-moment-overlay">
                      {overlay} {sticker}
                    </div>
                  )}
                </div>
              )}
              <label>
                Caption
                <input
                  value={caption}
                  maxLength={500}
                  onChange={(event) => setCaption(event.target.value)}
                />
              </label>
              <label>
                Text on media
                <input
                  value={overlay}
                  maxLength={80}
                  onChange={(event) => setOverlay(event.target.value)}
                />
              </label>
              <label>
                Sticker
                <select value={sticker} onChange={(event) => setSticker(event.target.value)}>
                  {stickers.map((item) => (
                    <option key={item} value={item}>
                      {item || "None"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Filter
                <select value={filter} onChange={(event) => setFilter(event.target.value)}>
                  <option value="natural">Natural</option>
                  <option value="warm">Warm</option>
                  <option value="mono">Mono</option>
                </select>
              </label>
              <label>
                Audience
                <select value={audience} onChange={(event) => setAudience(event.target.value)}>
                  <option value="FRIENDS">Friends</option>
                  <option value="MATCHES">Matches</option>
                  <option value="HOUSEHOLD">Household</option>
                  <option value="EVERYONE" disabled={!publicMoments}>
                    Everyone
                  </option>
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={publicMoments}
                  disabled={busy}
                  onChange={async (event) => {
                    const value = event.target.checked;
                    if (await action("/moments/settings", "PATCH", { momentsPublic: value })) {
                      setPublicMoments(value);
                      if (!value && audience === "EVERYONE") setAudience("FRIENDS");
                    }
                  }}
                />{" "}
                Allow public Moments on my profile
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={allowSaving}
                  onChange={(event) => setAllowSaving(event.target.checked)}
                />{" "}
                Allow viewers to save
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={shareLocation}
                  onChange={(event) => setShareLocation(event.target.checked)}
                />{" "}
                Include a location label
              </label>
              {shareLocation && (
                <label>
                  City or neighbourhood
                  <input
                    value={location}
                    maxLength={80}
                    onChange={(event) => setLocation(event.target.value)}
                  />
                </label>
              )}
              {notice && <p role="status">{notice}</p>}
              <button className="dashboard-primary" disabled={busy || !file}>
                {busy ? "Publishing…" : "Publish Moment"}
              </button>
            </form>
          </section>
        </div>
      )}
      {selected && (
        <div className="web-moment-backdrop">
          <section
            className="web-moment-viewer"
            role="dialog"
            aria-modal="true"
            aria-label="Moment viewer"
          >
            <button
              className="web-moment-close"
              aria-label="Close viewer"
              onClick={() => setSelected(null)}
            >
              ×
            </button>
            {!detail ? (
              <Skeleton shape="card" label="Opening Moment" />
            ) : (
              <>
                <div className="web-moment-progress">
                  <span style={{ width: `${progress}%` }} />
                </div>
                <div className="web-moment-media">
                  {detail.mediaType === "PHOTO" ? (
                    <img
                      loading="lazy"
                      decoding="async"
                      src={momentMediaUrl(detail.mediaUrl)}
                      alt="Moment"
                    />
                  ) : (
                    <video
                      src={momentMediaUrl(detail.mediaUrl)}
                      controls
                      autoPlay
                      style={{ filter: mediaFilter(detail.filter) }}
                      onTimeUpdate={(event) => {
                        const video = event.currentTarget;
                        if (Number.isFinite(video.duration) && video.duration > 0)
                          setProgress(Math.min(99, (video.currentTime / video.duration) * 100));
                      }}
                      onEnded={() => {
                        if (tab !== "memories") move(1);
                      }}
                    />
                  )}
                  <div className="web-moment-overlay">
                    {detail.overlayText} {detail.sticker}
                  </div>
                </div>
                <h2>{detail.owner.displayName}</h2>
                <small>{new Date(detail.createdAt).toLocaleString()}</small>
                <p>{detail.caption}</p>
                {detail.locationLabel && <small>📍 {detail.locationLabel}</small>}
                <div className="web-moment-actions">
                  <button onClick={() => move(-1)} disabled={index <= 0}>
                    Previous
                  </button>
                  <button onClick={() => move(1)}>Next</button>
                  {detail.mediaType === "PHOTO" && tab !== "memories" && (
                    <button onClick={() => setPaused(!paused)}>{paused ? "Play" : "Pause"}</button>
                  )}
                  {detail.ownerId === me && <span>{detail.viewCount ?? 0} views</span>}
                </div>
                {tab !== "memories" && detail.ownerId !== me && (
                  <div className="web-moment-actions">
                    {emojis.map((emoji) => (
                      <button
                        key={emoji}
                        disabled={busy}
                        aria-pressed={detail.myReaction === emoji}
                        onClick={() => void react(emoji)}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
                <div className="web-moment-actions">
                  {tab !== "memories" && (detail.allowSaving || detail.ownerId === me) && (
                    <button disabled={busy} onClick={() => void save()}>
                      Save to Memories
                    </button>
                  )}
                  {tab === "memories" && (
                    <button disabled={busy} onClick={() => void removeMemory(detail.id)}>
                      Remove from Memories
                    </button>
                  )}
                  {tab !== "memories" && (
                    <button disabled={busy} onClick={() => void openReplies()}>
                      Private replies
                    </button>
                  )}
                  {tab !== "memories" && detail.ownerId !== me && (
                    <>
                      {detail.relationship !== "FRIENDS" && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            void action(
                              `/friends/${encodeURIComponent(detail.ownerId)}/request`,
                              "POST",
                            ).then((result) => {
                              if (result)
                                setNotice(
                                  result.status === "ACCEPTED"
                                    ? "You are now friends."
                                    : "Friend request sent.",
                                );
                            })
                          }
                        >
                          Add friend
                        </button>
                      )}
                      <button
                        disabled={busy}
                        onClick={() => {
                          const reason = window.prompt("Reason for reporting (3–300 characters)");
                          if (reason)
                            void action(path + "/report", "POST", { reason }).then((result) => {
                              if (result) setNotice("Report submitted.");
                            });
                        }}
                      >
                        Report
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm("Block this member?"))
                            void action(
                              `/users/${encodeURIComponent(detail.ownerId)}/block`,
                              "POST",
                            ).then((result) => {
                              if (result) {
                                setSelected(null);
                                void refresh();
                              }
                            });
                        }}
                      >
                        Block
                      </button>
                    </>
                  )}
                  {detail.ownerId === me && tab !== "memories" && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm("Delete this Moment and its saved copies?"))
                          void action(path, "DELETE").then((result) => {
                            if (result) {
                              setSelected(null);
                              void refresh();
                            }
                          });
                      }}
                    >
                      Delete
                    </button>
                  )}
                </div>
                {repliesLoading ? (
                  <div className="web-moment-replies">
                    <Skeleton shape="more" label="Loading replies" />
                  </div>
                ) : (
                  replies !== null && (
                    <div className="web-moment-replies">
                      <button onClick={() => setReplies(null)}>Close replies</button>
                      {replies.map((item) => (
                        <p key={item.id}>
                          <strong>{item.sender.displayName}</strong> {item.body}
                        </p>
                      ))}
                      {detail.ownerId !== me && (
                        <form onSubmit={sendReply}>
                          <input
                            aria-label="Private reply"
                            maxLength={500}
                            value={reply}
                            onChange={(event) => setReply(event.target.value)}
                          />
                          <button disabled={busy || !reply.trim()}>Send privately</button>
                        </form>
                      )}
                    </div>
                  )
                )}
              </>
            )}
            {notice && <p role="status">{notice}</p>}
          </section>
        </div>
      )}
      <div className="shell">
        <Link className="text-link" href="/dashboard">
          ← Dashboard
        </Link>
      </div>
    </main>
  );
}
