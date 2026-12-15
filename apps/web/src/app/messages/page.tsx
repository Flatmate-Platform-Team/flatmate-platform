"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ProductNav } from "../../components/product-nav";

function getApiUrl() {
  return (
    process.env.NEXT_PUBLIC_API_URL ??
    `${window.location.protocol}//${window.location.hostname}:4000`
  );
}

type Person = { id: string; displayName: string; city: string | null; avatarUrl: string | null };
type Conversation = {
  matchId: string;
  person: Person;
  lastMessage: { body: string; createdAt: string } | null;
};
type Message = {
  id: string;
  matchId: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
  isMine: boolean;
};

export default function MessagesPage() {
  const router = useRouter();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const refreshInbox = useCallback(async () => {
    const response = await fetch(`${getApiUrl()}/messages`, { credentials: "include" });
    const result = await response.json().catch(() => null);
    if (response.status === 401) {
      router.replace("/login");
      return [];
    }
    if (!response.ok) throw new Error(result?.message ?? "Could not load your conversations.");
    const items = result.conversations as Conversation[];
    setConversations(items);
    return items;
  }, [router]);

  const refreshHistory = useCallback(
    async (matchId: string) => {
      const response = await fetch(`${getApiUrl()}/messages/${encodeURIComponent(matchId)}`, {
        credentials: "include",
      });
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) throw new Error(result?.message ?? "Could not load this conversation.");
      setMessages(result.messages as Message[]);
    },
    [router],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    refreshInbox()
      .then((items) => {
        const matchId = new URLSearchParams(window.location.search).get("matchId");
        const requested = items.find((item) => item.matchId === matchId);
        if (active && requested) setSelected(requested);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "Could not load your conversations.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshInbox]);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    const refresh = () =>
      refreshHistory(selected.matchId).catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error ? reason.message : "Could not refresh this conversation.",
          );
      });
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [refreshHistory, selected]);

  function chooseConversation(conversation: Conversation | null) {
    setSelected(conversation);
    setMessages([]);
    setError("");
    const url = conversation
      ? `/messages?matchId=${encodeURIComponent(conversation.matchId)}`
      : "/messages";
    window.history.replaceState(null, "", url);
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !draft.trim() || sending) return;
    const body = draft.trim();
    setSending(true);
    setError("");
    try {
      const response = await fetch(
        `${getApiUrl()}/messages/${encodeURIComponent(selected.matchId)}`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ body }),
        },
      );
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) throw new Error(result?.message ?? "Could not send your message.");
      setMessages((current) => [...current, result.message as Message]);
      setDraft("");
      void refreshInbox().catch(() => undefined);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not send your message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="product-page">
      <ProductNav active="Messages" />
      <section className="feature-shell message-feature">
        <div className="feature-heading">
          <p className="dashboard-kicker">YOUR CONNECTIONS</p>
          <h1>{selected ? selected.person.displayName : "Messages & matches"}</h1>
          <p>
            {selected
              ? selected.person.city || "Your mutual match"
              : "Conversations are private and available only between mutual matches."}
          </p>
        </div>

        {error ? (
          <p className="listing-state listing-error" role="alert">
            {error}
          </p>
        ) : null}

        {selected ? (
          <section className="feature-card">
            <button className="feature-back" type="button" onClick={() => chooseConversation(null)}>
              ← All conversations
            </button>
            <div className="message-chat-head">
              <span className="message-avatar">
                {selected.person.displayName.trim().charAt(0).toUpperCase()}
              </span>
              <span>
                <strong>{selected.person.displayName}</strong>
                <small>{selected.person.city || "Matched flatmate"}</small>
              </span>
              <b>MATCH</b>
            </div>
            <div className="message-bubbles" aria-live="polite">
              {!messages.length ? (
                <p className="preview-help">Say hello and start the conversation.</p>
              ) : (
                messages.map((message) => (
                  <p
                    key={message.id}
                    className={`bubble ${message.isMine ? "outgoing" : "incoming"}`}
                  >
                    {message.body}
                    <small className="message-time">
                      {new Date(message.createdAt).toLocaleTimeString("en-IN", {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </small>
                  </p>
                ))
              )}
            </div>
            <form className="message-composer" onSubmit={send}>
              <input
                aria-label="Write a message"
                placeholder="Write a message…"
                maxLength={2000}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <button
                className="message-send"
                type="submit"
                aria-label="Send message"
                disabled={!draft.trim() || sending}
              >
                {sending ? "…" : "↑"}
              </button>
            </form>
            <p className="preview-help">
              Only you and your mutual match can see this conversation.
            </p>
          </section>
        ) : (
          <section className="feature-card">
            <div className="feature-section-title">
              <h2>Your matches</h2>
              <a href="/matches">View all matches ↗</a>
            </div>
            {loading ? <p className="listing-state">Loading your conversations…</p> : null}
            {!loading && !error && !conversations.length ? (
              <div className="listing-state">
                <h3>No matches yet</h3>
                <p>
                  Like a profile in discovery. When you both like each other, you can start a
                  conversation here.
                </p>
                <a className="btn" href="/flatmates">
                  Discover flatmates <span>↗</span>
                </a>
              </div>
            ) : null}
            <div className="message-list">
              {conversations.map((conversation) => (
                <button
                  className="message-row"
                  key={conversation.matchId}
                  type="button"
                  onClick={() => chooseConversation(conversation)}
                >
                  <span className="message-avatar">
                    {conversation.person.displayName.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="message-person">
                    <strong>{conversation.person.displayName}</strong>
                    <small>{conversation.person.city || "Matched flatmate"}</small>
                    <span>{conversation.lastMessage?.body || "Start a conversation"}</span>
                  </span>
                  <span className="message-row-time">
                    {conversation.lastMessage
                      ? new Date(conversation.lastMessage.createdAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })
                      : "New"}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </section>
    </main>
  );
}
