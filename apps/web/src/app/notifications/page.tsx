"use client";

import { Skeleton } from "@/components/skeleton";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ProductNav } from "../../components/product-nav";
import { momentsRequest } from "../../lib/moments";

type Notice = {
  type: string;
  id: string;
  message: string;
  momentId: string | null;
  createdAt: string;
  readAt: string | null;
  actor?: { displayName: string } | null;
};
type Friend = { id: string; displayName: string };
type FriendRequest = { id: string; user: Friend };

export default function NotificationsPage() {
  const [items, setItems] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [incoming, setIncoming] = useState<FriendRequest[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [busy, setBusy] = useState("");
  const refresh = useCallback(async () => {
    try {
      const [result, requests, connections] = await Promise.all([
        momentsRequest<{ notifications: Notice[] }>("/notifications"),
        momentsRequest<{ incoming: FriendRequest[]; outgoing: FriendRequest[] }>(
          "/friends/requests",
        ),
        momentsRequest<{ friends: Friend[] }>("/friends"),
      ]);
      setItems(result.notifications);
      setIncoming(requests.incoming);
      setOutgoing(requests.outgoing);
      setFriends(connections.friends);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  async function respondToFriend(id: string, remove = false, pending = false) {
    setBusy(id);
    try {
      await momentsRequest(
        `/friends/${encodeURIComponent(id)}${pending ? "/request" : remove ? "" : "/accept"}`,
        {
          method: remove ? "DELETE" : "POST",
        },
      );
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this connection.");
    } finally {
      setBusy("");
    }
  }
  async function markRead(item: Notice) {
    if (item.readAt) return;
    try {
      await momentsRequest(`/notifications/${encodeURIComponent(item.id)}/read`, {
        method: "PATCH",
      });
      setItems((current) =>
        current.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)),
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not mark notification as read.");
    }
  }
  return (
    <main className="product-page">
      <ProductNav active="Notifications" />
      <section className="shell web-moments-page">
        <p className="dashboard-kicker">YOUR UPDATES</p>
        <h1>Notifications.</h1>
        {error && (
          <p role="alert">
            {error} <button onClick={() => void refresh()}>Retry</button>
          </p>
        )}
        {loading && <Skeleton shape="people" label="Loading notifications" />}
        {!loading && !error && !items.length && <p>You’re all caught up.</p>}
        <div className="web-notice-list">
          {items.map((item) => (
            <article key={item.id} className={item.readAt ? "" : "is-unread"}>
              <div>
                <strong>{item.actor?.displayName ?? "flattik"}</strong> {item.message}
                <small>{new Date(item.createdAt).toLocaleString()}</small>
              </div>
              <div className="web-moment-actions">
                {!item.readAt && <button onClick={() => void markRead(item)}>Mark read</button>}
                {item.type === "FRIEND_ACCEPTED" && (
                  <Link href="/household" onClick={() => void markRead(item)}>
                    Manage household ↗
                  </Link>
                )}
                {item.type === "HOUSEHOLD_INVITE" && (
                  <Link href="/household" onClick={() => void markRead(item)}>
                    Review invitation ↗
                  </Link>
                )}
                {item.momentId && (
                  <Link
                    href={`/stories?moment=${encodeURIComponent(item.momentId)}`}
                    onClick={() => void markRead(item)}
                  >
                    Open Moment ↗
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
        <h2>Friend requests</h2>
        {!incoming.length && !outgoing.length && <p>No pending requests.</p>}
        {incoming.map((item) => (
          <article className="web-connection-row" key={item.id}>
            <span>{item.user.displayName} sent you a request</span>
            <button
              disabled={busy === item.user.id}
              onClick={() => void respondToFriend(item.user.id)}
            >
              Accept
            </button>
            <button
              disabled={busy === item.user.id}
              onClick={() => void respondToFriend(item.user.id, true, true)}
            >
              Decline
            </button>
          </article>
        ))}
        {outgoing.map((item) => (
          <article className="web-connection-row" key={item.id}>
            <span>{item.user.displayName} · Awaiting response</span>
            <button
              disabled={busy === item.user.id}
              onClick={() => void respondToFriend(item.user.id, true, true)}
            >
              Cancel request
            </button>
          </article>
        ))}
        <h2>Friends</h2>
        {!friends.length && <p>No friends yet.</p>}
        {friends.map((friend) => (
          <article className="web-connection-row" key={friend.id}>
            <span>{friend.displayName}</span>
            <button
              disabled={busy === friend.id}
              onClick={() => {
                if (window.confirm(`Remove ${friend.displayName} from friends?`))
                  void respondToFriend(friend.id, true);
              }}
            >
              Remove
            </button>
          </article>
        ))}
      </section>
    </main>
  );
}
