"use client";

import { useState, type FormEvent } from "react";
import { listingApiBase } from "@/lib/listings";
import styles from "./account-security.module.css";

const titles = {
  reset: "Reset password",
  email: "Verify email",
  phone: "Verify phone",
  delete: "Delete account",
};
type Purpose = keyof typeof titles;

export default function AccountSecurity({ recovery = false }: { recovery?: boolean }) {
  const [purpose, setPurpose] = useState<Purpose>(recovery ? "reset" : "email");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [destination, setDestination] = useState("");
  function choose(next: Purpose) {
    setPurpose(next);
    setSent(false);
    setError("");
    setNotice("");
    setDestination("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const response = await fetch(
        listingApiBase() + "/auth/account/" + (sent ? "confirm" : "request"),
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...fields, purpose }),
        },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok || !result) throw new Error(result?.message || "Please try again.");
      if (!sent) {
        setSent(true);
        setNotice(result.message);
        return;
      }
      if (recovery || purpose === "delete") {
        window.location.replace("/login");
        return;
      }
      window.location.replace("/trustscore");
    } catch (e) {
      setError(
        e instanceof TypeError
          ? "Could not reach the API. Check your connection."
          : e instanceof Error
            ? e.message
            : "Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section id="security" className={styles.box}>
      <h2>{recovery ? "Reset your password" : "Account security"}</h2>
      {!recovery && (
        <div className={styles.options}>
          {(["email", "phone", "delete"] as const).map((item) => (
            <button
              type="button"
              key={item}
              aria-pressed={purpose === item}
              disabled={busy}
              onClick={() => choose(item)}
            >
              {titles[item]}
            </button>
          ))}
        </div>
      )}
      <form key={purpose} onSubmit={submit}>
        {purpose === "delete" ? (
          <p className={styles.warning}>
            Permanently remove your profile, listings, Moments, matches and conversations. Shared
            household history may remain under a former member label. Ownership passes to the
            earliest remaining active member. This cannot be undone.
          </p>
        ) : null}
        {purpose === "reset" || purpose === "phone" ? (
          <label>
            {recovery ? "Account email" : "Phone with country code"}
            <input
              name={recovery ? "email" : "phone"}
              type={recovery ? "email" : "tel"}
              autoComplete={recovery ? "email" : "tel"}
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              readOnly={sent || busy}
              required
              placeholder={recovery ? "you@example.com" : "+919876543210"}
            />
          </label>
        ) : (
          <p>We will send a code to your account email.</p>
        )}
        {sent && (
          <>
            <label>
              8-digit code (valid for 10 minutes)
              <input
                name="code"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                pattern="[0-9]{8}"
              />
            </label>
            {recovery && (
              <label>
                New password (12 to 128 characters)
                <input
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  maxLength={128}
                />
              </label>
            )}
            {purpose === "delete" && (
              <label>
                Type DELETE to confirm
                <input name="confirmation" required pattern="DELETE" autoComplete="off" />
              </label>
            )}
          </>
        )}
        {notice && <p role="status">{notice}</p>}
        {error && (
          <p role="alert" className={styles.warning}>
            {error}
          </p>
        )}
        <button
          type="submit"
          className={purpose === "delete" && sent ? styles.danger : styles.primary}
          disabled={busy}
        >
          {busy ? "Please wait..." : sent ? titles[purpose] : "Send code"}
        </button>
        {sent && (
          <button type="button" disabled={busy} onClick={() => choose(purpose)}>
            Start over or resend after 60 seconds
          </button>
        )}
      </form>
    </section>
  );
}
