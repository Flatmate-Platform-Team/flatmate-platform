"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  mergeMessages,
  type ChatMessage,
  type Conversation,
  type MessagePage,
} from "@flatmate/shared";
import { ProductNav } from "../../components/product-nav";
import { MessageAvatar } from "../../components/message-avatar";

function apiUrl() {
  return (
    process.env.NEXT_PUBLIC_API_URL ??
    window.location.protocol + "//" + window.location.hostname + ":4000"
  );
}

function timestamp(value: string) {
  const date = new Date(value);
  return date.toLocaleDateString() === new Date().toLocaleDateString()
    ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function messageReference() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

export default function MessagesPage() {
  const router = useRouter();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [chatLoading, setChatLoading] = useState(false);
  const [olderLoading, setOlderLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [chatError, setChatError] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const pending = useRef<{ body: string; id: string } | null>(null);
  const selectedRef = useRef("");
  const history = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const selected = conversations.find((item) => item.matchId === selectedId);

  const request = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      const response = await fetch(apiUrl() + path, { ...init, credentials: "include" });
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        router.replace("/login");
        throw new Error("Please sign in again.");
      }
      if (!response.ok) throw new Error(result?.message ?? "Could not connect to messages.");
      return result as T;
    },
    [router],
  );

  useEffect(() => {
    const readLocation = () => {
      const id = new URLSearchParams(window.location.search).get("matchId") ?? "";
      selectedRef.current = id;
      setSelectedId(id);
    };
    readLocation();
    window.addEventListener("popstate", readLocation);
    return () => window.removeEventListener("popstate", readLocation);
  }, []);

  useEffect(() => {
    let active = true;
    let busy = false;
    setLoading(true);
    async function refresh() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const result = await request<{ conversations: Conversation[] }>("/messages");
        if (active) {
          setConversations(result.conversations);
          setError("");
        }
      } catch (reason) {
        if (active)
          setError(reason instanceof Error ? reason.message : "Could not load conversations.");
      } finally {
        busy = false;
        if (active) setLoading(false);
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15000);
    const visible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [request, attempt]);

  useEffect(() => {
    setMessages([]);
    setCursor(null);
    setDraft("");
    setFailed(false);
    setChatError("");
    pending.current = null;
    nearBottom.current = true;
    if (!selectedId) return;
    let active = true;
    let busy = false;
    let first = true;
    setChatLoading(true);
    async function refresh() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const result = await request<MessagePage>("/messages/" + encodeURIComponent(selectedId));
        if (!active) return;
        setMessages((current) => mergeMessages(current, result.messages));
        if (first) {
          setCursor(result.nextCursor);
          first = false;
        }
        setChatError("");
      } catch (reason) {
        if (active)
          setChatError(
            reason instanceof Error ? reason.message : "Could not load this conversation.",
          );
      } finally {
        busy = false;
        if (active) setChatLoading(false);
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 8000);
    const visible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [selectedId, request, attempt]);

  useEffect(() => {
    if (nearBottom.current && history.current)
      history.current.scrollTop = history.current.scrollHeight;
  }, [messages]);

  function choose(id: string) {
    selectedRef.current = id;
    setSelectedId(id);
    window.history.pushState(
      null,
      "",
      id ? "/messages?matchId=" + encodeURIComponent(id) : "/messages",
    );
  }

  async function older() {
    if (!cursor || !selectedId || olderLoading) return;
    const requestedId = selectedId;
    setOlderLoading(true);
    const previousHeight = history.current?.scrollHeight ?? 0;
    const previousTop = history.current?.scrollTop ?? 0;
    try {
      const result = await request<MessagePage>(
        "/messages/" + encodeURIComponent(selectedId) + "?before=" + encodeURIComponent(cursor),
      );
      if (selectedRef.current !== requestedId) return;
      nearBottom.current = false;
      setMessages((current) => mergeMessages(current, result.messages));
      setCursor(result.nextCursor);
      requestAnimationFrame(() => {
        if (history.current)
          history.current.scrollTop = previousTop + history.current.scrollHeight - previousHeight;
      });
    } catch (reason) {
      if (selectedRef.current === requestedId)
        setChatError(reason instanceof Error ? reason.message : "Could not load older messages.");
    } finally {
      setOlderLoading(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!selectedId || !body || sending) return;
    const requestedId = selectedId;
    if (pending.current?.body !== body) pending.current = { body, id: messageReference() };
    const clientId = pending.current.id;
    setSending(true);
    setFailed(false);
    setChatError("");
    try {
      const result = await request<{ message: ChatMessage }>(
        "/messages/" + encodeURIComponent(selectedId),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body, clientId }),
        },
      );
      if (selectedRef.current !== requestedId) return;
      nearBottom.current = true;
      setMessages((current) => mergeMessages(current, [result.message]));
      setDraft("");
      pending.current = null;
    } catch (reason) {
      if (selectedRef.current === requestedId) {
        setFailed(true);
        setChatError(reason instanceof Error ? reason.message : "Could not send your message.");
      }
    } finally {
      setSending(false);
    }
  }

  const filtered = conversations.filter((item) =>
    (item.person.displayName + " " + (item.lastMessage?.body ?? ""))
      .toLowerCase()
      .includes(search.toLowerCase().trim()),
  );

  return (
    <main className="product-page">
      <ProductNav active="Messages" />
      <section className="shell messaging-shell">
        <header className="feature-heading">
          <p className="dashboard-kicker">YOUR CONNECTIONS</p>
          <h1>Messages & matches</h1>
          <p>Pick up a conversation with your mutual matches.</p>
        </header>
        <div className={"messaging-layout" + (selectedId ? " has-selection" : "")}>
          <aside className="messaging-sidebar">
            <div className="messaging-sidebar-head">
              <h2>Conversations</h2>
              <a className="text-link" href="/matches">
                All matches ↗
              </a>
            </div>
            <input
              className="messaging-search"
              aria-label="Search conversations"
              placeholder="Search conversations"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {loading && <p className="preview-help">Loading conversations…</p>}
            {error && (
              <div role="alert" className="listing-error">
                {error} <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
              </div>
            )}
            {!loading && !error && !filtered.length && (
              <p className="preview-help">
                {search
                  ? "No conversations match your search."
                  : "No matches yet. Explore flatmates to make a connection."}{" "}
                {!search && <a href="/flatmates">Explore ↗</a>}
              </p>
            )}
            {filtered.map((item) => (
              <button
                key={item.matchId}
                className={"message-row" + (selectedId === item.matchId ? " selected" : "")}
                onClick={() => choose(item.matchId)}
              >
                <MessageAvatar name={item.person.displayName} url={item.person.avatarUrl} />
                <span className="message-person">
                  <strong>{item.person.displayName}</strong>
                  <span>{item.lastMessage?.body ?? "Start a conversation"}</span>
                </span>
                <span className="message-row-meta">
                  <small>{timestamp(item.lastMessage?.createdAt ?? item.matchedAt)}</small>
                  {item.unreadCount > 0 && (
                    <b aria-label={item.unreadCount + " unread messages"}>{item.unreadCount}</b>
                  )}
                </span>
              </button>
            ))}
          </aside>
          <section className="messaging-chat">
            {selected ? (
              <>
                <button className="feature-back messaging-back" onClick={() => choose("")}>
                  ← Conversations
                </button>
                <div className="message-chat-head">
                  <MessageAvatar
                    name={selected.person.displayName}
                    url={selected.person.avatarUrl}
                  />
                  <span>
                    <strong>{selected.person.displayName}</strong>
                    <small>{selected.person.city ?? "Mutual match"}</small>
                  </span>
                  <a
                    className="text-link"
                    href={"/matches/celebrate?matchId=" + encodeURIComponent(selectedId)}
                  >
                    View match ↗
                  </a>
                </div>
                <div
                  className="messaging-history"
                  ref={history}
                  onScroll={() => {
                    const el = history.current;
                    if (el)
                      nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
                  }}
                >
                  {cursor && (
                    <button
                      className="history-more"
                      disabled={olderLoading}
                      onClick={() => void older()}
                    >
                      {olderLoading ? "Loading…" : "Load older messages"}
                    </button>
                  )}
                  {chatLoading ? (
                    <p className="preview-help">Loading conversation…</p>
                  ) : !messages.length && !chatError ? (
                    <p className="preview-help">Say hello to start the conversation.</p>
                  ) : null}
                  <div className="message-bubbles">
                    {messages.map((item) => (
                      <p
                        key={item.id}
                        className={"bubble " + (item.isMine ? "outgoing" : "incoming")}
                      >
                        {item.body}
                        <small className="message-time">
                          {new Date(item.createdAt).toLocaleString()}
                        </small>
                      </p>
                    ))}
                  </div>
                </div>
                {chatError && (
                  <p role="alert" className="listing-error">
                    {chatError}{" "}
                    {failed ? (
                      "Your draft is ready to retry."
                    ) : (
                      <button onClick={() => setAttempt((n) => n + 1)}>Retry</button>
                    )}
                  </p>
                )}
                <form className="message-composer" onSubmit={send}>
                  <input
                    aria-label="Write a message"
                    placeholder="Write a message…"
                    maxLength={2000}
                    value={draft}
                    disabled={sending}
                    onChange={(event) => {
                      setDraft(event.target.value);
                      setFailed(false);
                    }}
                  />
                  <button
                    className="message-send"
                    type="submit"
                    disabled={!draft.trim() || sending}
                  >
                    {sending ? "…" : failed ? "Retry" : "Send"}
                  </button>
                </form>
              </>
            ) : (
              <>
                {selectedId && (
                  <button className="feature-back messaging-back" onClick={() => choose("")}>
                    ← Conversations
                  </button>
                )}
                <p className="preview-help">
                  {selectedId && !loading
                    ? "This conversation is unavailable."
                    : "Select a conversation to read your messages."}
                </p>
              </>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}
