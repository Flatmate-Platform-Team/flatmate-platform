"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { consent, saveConsent, type Consent } from "@/lib/cookie-preferences";
import styles from "./cookie-consent.module.css";

export default function CookieConsent() {
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState<Consent | null>(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const initial = consent();
    setCurrent(initial);
    if (pathname === "/privacy" || pathname === "/terms") dialog.current?.close();
    else if (!initial) dialog.current?.showModal();
  }, [pathname]);

  function choose(value: Consent) {
    const saved = saveConsent(value);
    setCurrent(consent());
    setBlocked(!saved);
    if (saved) dialog.current?.close();
  }

  function open() {
    setBlocked(false);
    setCurrent(consent());
    dialog.current?.showModal();
  }

  return (
    <>
      <button
        type="button"
        title="Cookie settings"
        aria-label="Cookie settings"
        aria-haspopup="dialog"
        className={styles.settings}
        onClick={open}
      >
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M21.7 13.5A10 10 0 1 1 10.5 2.2 5 5 0 0 0 16 8a5 5 0 0 0 5.7 5.5Z" />
          <path d="M7 11h.1m4 5h.1m-3-1h.1m6-3h.1" strokeLinecap="round" strokeWidth="2.8" />
        </svg>
      </button>
      <dialog
        ref={dialog}
        className={styles.panel}
        aria-labelledby="cookies-title"
        aria-describedby="cookies-description"
      >
        <img src="/flattik.svg" width="108" height="24" alt="flattik" />
        <h2 id="cookies-title">Your cookie choices</h2>
        <p id="cookies-description">
          Essential cookies keep you signed in and store your choice for 180 days on this browser.
          Optional cookies remember whether you last viewed all homes or saved homes in Explore.
        </p>
        <p>
          <a style={{ textDecoration: "underline" }} href="/privacy">
            Read the privacy notice
          </a>
        </p>
        {current && (
          <p>
            Current choice: {current === "preferences" ? "Preferences allowed" : "Essential only"}.
          </p>
        )}
        {blocked ? (
          <>
            <p role="alert">
              This browser couldn't save your choice. Check your cookie settings or continue without
              saving.
            </p>
            <button type="button" onClick={() => dialog.current?.close()}>
              Continue
            </button>
          </>
        ) : (
          <div className={styles.actions}>
            <button type="button" onClick={() => choose("essential")}>
              Essential only
            </button>
            <button type="button" onClick={() => choose("preferences")}>
              Allow preferences
            </button>
          </div>
        )}
        <small>Change this anytime using the cookie icon.</small>
      </dialog>
    </>
  );
}
