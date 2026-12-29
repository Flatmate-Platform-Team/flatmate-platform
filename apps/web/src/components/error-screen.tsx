"use client";

import { useEffect, useState } from "react";
import styles from "./error-screen.module.css";

const errors = {
  missing: [
    "404",
    "Page not found",
    "This link may have changed, or the page may have been removed.",
  ],
  page: ["Oops", "Page error", "We couldn't display this page. Try again or head back home."],
  app: ["Oops", "Application error", "Flattik couldn't start. Reload the site to try again."],
  offline: ["Offline", "Connection lost", "Check your internet connection and try again."],
} as const;

export default function ErrorScreen({
  kind,
  retry,
}: {
  kind: "missing" | "page" | "app";
  retry?: () => void;
}) {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (kind === "missing") return;
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [kind]);
  const [code, title, description] = errors[offline ? "offline" : kind];
  return (
    <main className={styles.screen}>
      <section aria-labelledby="error-title" className={styles.content}>
        <div className={styles.code}>{code}</div>
        <h1 id="error-title">{title}</h1>
        <p>{description}</p>
        <div className={styles.actions}>
          {retry && (
            <button type="button" onClick={retry}>
              Try again
            </button>
          )}
          <a href="/">Go home</a>
        </div>
        <a className={styles.brand} href="/" aria-label="Flattik home">
          <img src="/flattik.svg" width="136" height="30" alt="flattik" />
        </a>
      </section>
    </main>
  );
}
