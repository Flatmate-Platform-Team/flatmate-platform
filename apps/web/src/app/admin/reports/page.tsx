"use client";
import { momentMediaUrl } from "@/lib/moments";

import { Skeleton } from "@/components/skeleton";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type ReportStatus = "OPEN" | "REVIEWED" | "DISMISSED";
type MomentReport = {
  id: string;
  reason: string;
  status: ReportStatus;
  createdAt: string;
  reporter: { id: string; displayName: string };
  moment: {
    id: string;
    mediaType: "PHOTO" | "VIDEO";
    mediaUrl: string | null;
    caption: string;
    overlayText: string | null;
    createdAt: string;
    expiresAt: string;
    owner: { id: string; displayName: string };
  };
};

function apiUrl() {
  return (
    process.env.NEXT_PUBLIC_API_URL ??
    `${window.location.protocol}//${window.location.hostname}:4000`
  );
}

const labels: Record<ReportStatus, string> = {
  OPEN: "Open",
  REVIEWED: "Reviewed",
  DISMISSED: "Dismissed",
};

export default function AdminReportsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<ReportStatus | "ALL">("OPEN");
  const [reports, setReports] = useState<MomentReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const suffix = status === "ALL" ? "" : `?status=${status}`;
      const response = await fetch(`${apiUrl()}/admin/moment-reports${suffix}`, {
        credentials: "include",
      });
      const result = await response.json();
      if (response.status === 401) {
        router.replace("/admin/login");
        return;
      }
      if (response.status === 403)
        throw new Error("This page is available to administrators only.");
      if (!response.ok) throw new Error(result.message ?? "Could not load reports.");
      setReports(result.reports);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not connect to the API.");
    } finally {
      setLoading(false);
    }
  }, [router, status]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  async function setReportStatus(report: MomentReport, next: ReportStatus) {
    setBusyId(report.id);
    setError("");
    try {
      const response = await fetch(
        `${apiUrl()}/admin/moment-reports/${encodeURIComponent(report.id)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: next }),
        },
      );
      const result = await response.json();
      if (response.status === 401) {
        router.replace("/admin/login");
        return;
      }
      if (!response.ok) throw new Error(result.message ?? "Could not update this report.");
      if (status !== "ALL") setReports((items) => items.filter((item) => item.id !== report.id));
      else
        setReports((items) =>
          items.map((item) => (item.id === report.id ? { ...item, status: next } : item)),
        );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not connect to the API.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <main>
      <header className="shell nav">
        <a className="logo" href="/">
          <img
            loading="lazy"
            decoding="async"
            className="flattik-lockup"
            src="/flattik.svg"
            width="122"
            height="27"
            alt="flattik"
          />
        </a>
        <nav className="links" aria-label="Admin navigation">
          <a href="/admin/safety">Safety queue</a>
          <a href="/admin/profiles">Member profiles</a>
          <a href="/admin/reports" aria-current="page">
            Moment reports
          </a>
          <a href="/admin/member-reports">Profile reports</a>
          <a href="/admin/listing-reviews">Listing reviews</a>
        </nav>
        <span className="admin-label">Admin</span>
      </header>
      <section className="shell discover-page admin-reports-page">
        <div className="eyebrow">
          <span className="eyebrow-dot" /> SAFETY REVIEW
        </div>
        <div className="discover-heading">
          <div>
            <h1>Moment reports.</h1>
            <p>
              Review reports submitted by members. Dismissing or reviewing a report updates its
              status; it does not remove the Moment.
            </p>
          </div>
          <span className="admin-count">{reports.length} shown</span>
        </div>
        <div className="admin-report-filters" role="group" aria-label="Filter reports">
          {(["OPEN", "REVIEWED", "DISMISSED", "ALL"] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={status === item}
              onClick={() => setStatus(item)}
            >
              {item === "ALL" ? "All reports" : labels[item]}
            </button>
          ))}
        </div>
        {error && (
          <p className="listing-state listing-error" role="alert">
            {error}
          </p>
        )}
        {loading && <Skeleton shape="people" label="Loading reports" />}
        {!loading && !error && reports.length === 0 && (
          <div className="listing-state">
            <h3>No {status === "ALL" ? "" : labels[status].toLowerCase() + " "}reports.</h3>
            <p>New reports about Moments will appear here.</p>
          </div>
        )}
        {!loading && !error && reports.length > 0 && (
          <div className="admin-report-list">
            {reports.map((report) => (
              <article className="admin-report-card" key={report.id}>
                {report.moment.mediaUrl &&
                  (report.moment.mediaType === "VIDEO" ? (
                    <video
                      className="admin-report-media"
                      src={momentMediaUrl(report.moment.mediaUrl)}
                      controls
                      preload="metadata"
                    />
                  ) : (
                    <img
                      loading="lazy"
                      decoding="async"
                      className="admin-report-media"
                      src={momentMediaUrl(report.moment.mediaUrl)}
                      alt={`Reported Moment from ${report.moment.owner.displayName} <a className="text-link" href={"/admin/safety?member="+encodeURIComponent(report.moment.owner.id)}>Review account</a>`}
                    />
                  ))}
                <div className="admin-report-copy">
                  <div className="admin-report-top">
                    <span className={`admin-report-status status-${report.status.toLowerCase()}`}>
                      {labels[report.status]}
                    </span>
                    <time dateTime={report.createdAt}>
                      {new Date(report.createdAt).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </time>
                  </div>
                  <h2>Reported Moment</h2>
                  <p>
                    <strong>Reason</strong>
                    <br />
                    {report.reason}
                  </p>
                  <p>
                    <strong>Reported member</strong>
                    <br />
                    {report.moment.owner.displayName}
                  </p>
                  <p>
                    <strong>Submitted by</strong>
                    <br />
                    {report.reporter.displayName}
                  </p>
                  {(report.moment.caption || report.moment.overlayText) && (
                    <p>
                      <strong>Moment text</strong>
                      <br />
                      {[report.moment.caption, report.moment.overlayText]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  {!report.moment.mediaUrl && (
                    <p className="admin-report-note">
                      Media preview is unavailable. Confirm private Moment storage is configured to
                      review images and videos.
                    </p>
                  )}
                  <div className="admin-report-actions">
                    {report.status !== "REVIEWED" && (
                      <button
                        type="button"
                        disabled={busyId === report.id}
                        onClick={() => void setReportStatus(report, "REVIEWED")}
                      >
                        {busyId === report.id ? "Saving…" : "Mark reviewed"}
                      </button>
                    )}
                    {report.status !== "DISMISSED" && (
                      <button
                        type="button"
                        className="admin-report-dismiss"
                        disabled={busyId === report.id}
                        onClick={() => void setReportStatus(report, "DISMISSED")}
                      >
                        {busyId === report.id ? "Saving…" : "Dismiss report"}
                      </button>
                    )}
                    {report.status !== "OPEN" && (
                      <button
                        type="button"
                        className="admin-report-reopen"
                        disabled={busyId === report.id}
                        onClick={() => void setReportStatus(report, "OPEN")}
                      >
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
