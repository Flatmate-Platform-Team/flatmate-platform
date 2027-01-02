"use client";
import { useState, useEffect, useSyncExternalStore } from "react";
import { circleOptions, createCircleStore, type CirclePerson } from "@flatmate/shared";
import { momentsRequest } from "../lib/moments";
import { MessageAvatar } from "./message-avatar";
import { Skeleton } from "./skeleton";

export function useCircle() {
  const [store] = useState(() => createCircleStore(momentsRequest));
  const state = useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
  useEffect(() => {
    void store.refresh();
    const refresh = () => void store.refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [store]);
  return { ...state, run: store.run, refresh: store.refresh };
}
type Circle = ReturnType<typeof useCircle>;
export function CircleFeedback({ circle }: { circle: Circle }) {
  return circle.error ? (
    <p role="alert" className="circle-error">
      {circle.error}{" "}
      <button type="button" onClick={() => void circle.refresh()}>
        Retry
      </button>
    </p>
  ) : null;
}
export function FriendActions({
  circle,
  person,
  inline = false,
}: {
  circle: Circle;
  person?: CirclePerson;
  inline?: boolean;
}) {
  if (!person) return null;
  const { label, actions } = circleOptions(person, circle.homes);
  return (
    <div className="circle-actions">
      <span role="status">{circle.busy === person.id ? "Updating…" : label}</span>
      {actions.map((a) => (
        <button
          key={a.path}
          type="button"
          aria-label={a.label + " · " + person.displayName}
          disabled={!!circle.busy || circle.loading}
          className={a.secondary ? "is-secondary" : ""}
          onClick={() => void circle.run(person.id, a)}
        >
          {a.label}
        </button>
      ))}
      {inline && person.state === "FRIENDS" && !actions.length && (
        <a href="/household">Open household ↗</a>
      )}
    </div>
  );
}

export function HouseholdCircle({ onRefresh }: { onRefresh: () => void }) {
  const circle = useCircle();
  const [all, setAll] = useState(false);
  return (
    <section className="feature-card circle-card">
      <div className="circle-title">
        <h2>Matches & friends</h2>
        <button
          type="button"
          disabled={circle.loading || !!circle.busy}
          onClick={() => {
            void circle.refresh();
            onRefresh();
          }}
        >
          Refresh
        </button>
      </div>
      <p>Become friends first. A household host can then invite a friend to join.</p>
      <CircleFeedback circle={circle} />
      {circle.loading && !circle.people.length ? (
        <Skeleton shape="people" label="Loading connections" />
      ) : null}
      {!circle.loading && !circle.error && !circle.people.length && (
        <p>
          No connections yet. <a href="/flatmates">Discover flatmates ↗</a>
        </p>
      )}
      {(all ? circle.people : circle.people.slice(0, 5)).map((person) => (
        <div className="circle-row" key={person.id}>
          <MessageAvatar name={person.displayName} url={person.avatarUrl} />
          <strong>{person.displayName}</strong>
          <FriendActions circle={circle} person={person} />
        </div>
      ))}
      {circle.people.length > 5 && (
        <button type="button" className="circle-more" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : "Show all " + circle.people.length}
        </button>
      )}
    </section>
  );
}
