"use client";

import { FormEvent, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import SocialAuthButtons from "../../components/social-auth-buttons";

function getApiUrl() {
  return (
    process.env.NEXT_PUBLIC_API_URL ??
    `${window.location.protocol}//${window.location.hostname}:4000`
  );
}

export default function Login() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("error"))
      setError("Social sign-in could not be completed. Try your original sign-in method.");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const passwordInput =
      event.currentTarget.querySelector<HTMLInputElement>('input[name="password"]');
    try {
      const response = await fetch(`${getApiUrl()}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Could not sign in.");
      router.replace("/flatmates");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not connect to the server. Make sure the API is running.",
      );
    } finally {
      if (passwordInput) passwordInput.value = "";
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell login-shell">
      <a className="logo login-brand" href="/" aria-label="flattik home">
        <img
          className="flattik-stacked"
          src="/flattik-stacked.svg"
          width="136"
          height="99"
          alt="flattik"
        />
      </a>
      <div className="login-layout">
        <section className="login-welcome" aria-labelledby="login-welcome-title">
          <p className="eyebrow">
            <span className="eyebrow-dot" /> YOUR NEXT CHAPTER STARTS HERE
          </p>
          <h1 id="login-welcome-title">
            Welcome
            <br />
            <span>back.</span>
          </h1>
          <p className="login-welcome-copy">
            Sign in to find homes and flatmates that fit your life.
          </p>
          <div className="login-profile-preview">
            <div className="login-preview-top">
              <span className="login-preview-avatar" aria-hidden="true">
                ⌂
              </span>
              <span>
                <strong>YOUR flattik PROFILE</strong>
                <small>A place to make it yours.</small>
              </span>
              <span className="login-preview-spark" aria-hidden="true">
                ✦
              </span>
            </div>
            <div className="login-preview-content">
              <span className="login-preview-label">SHARED LIVING, YOUR WAY</span>
              <strong>
                Find your people.
                <br />
                Find your place.
              </strong>
              <span className="login-preview-note">
                <i aria-hidden="true" /> Homes and flatmates, in one place
              </span>
            </div>
          </div>
        </section>

        <section className="auth-card login-card" aria-labelledby="login-form-title">
          <div className="login-card-heading">
            <span className="login-card-icon" aria-hidden="true">
              ↗
            </span>
            <div>
              <p className="login-card-kicker">SECURE SIGN-IN</p>
              <h2 id="login-form-title">Sign in to flattik</h2>
              <p>Welcome back. Your next chapter is waiting.</p>
            </div>
          </div>
          <SocialAuthButtons />
          <div className="auth-divider">
            <span>Continue with email</span>
          </div>
          <form className="auth-form" onSubmit={submit}>
            <label>
              Email address
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <label>
              Password
              <input name="password" type="password" autoComplete="current-password" required />
            </label>
            {error && (
              <p className="form-message" role="alert">
                {error}
              </p>
            )}
            <a href="/recover" className="text-link">
              Forgot password?
            </a>
            <button className="btn auth-submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
              <span>→</span>
            </button>
          </form>
          <p className="auth-switch">
            <a href="/privacy">Privacy notice</a> · <a href="/terms">Terms of use</a>
          </p>
          <p className="auth-switch">
            New to flattik? <a href="/signup">Create an account</a>
          </p>
          <p className="auth-switch admin-login-link">
            <a href="/admin/login">Administrator sign in</a>
          </p>
          <p className="login-security-note">
            <span aria-hidden="true">◈</span> Your session is protected on this device.
          </p>
        </section>
      </div>
    </main>
  );
}
