"use client";

import { Skeleton } from "@/components/skeleton";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type ReportStatus = "OPEN" | "REVIEWED" | "DISMISSED";
type UserReport = {
  id: string;
  reason: string;
  status: ReportStatus;
  createdAt: string;
  reporter: { id: string; displayName: string };
  target: { id: string; displayName: string; status: string };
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

export default function AdminMemberReportsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<ReportStatus | "ALL">("OPEN");
  const [reports, setReports] = useState<UserReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = status === "ALL" ? "" : `?status=${status}`;
      const response = await fetch(`${apiUrl()}/admin/user-reports${query}`, {
        credentials: "include",
      });
      const result = await response.json();
      if (response.status === 401) {
        router.replace("/admin/login");
        return;
      }
      if (response.status === 403)
        throw new Error("This page is available to administrators only.");
      if (!response.ok) throw new Error(result.message ?? "Could not load member reports.");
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

  async function updateReport(report: UserReport, next: ReportStatus) {
    setBusyId(report.id);
    setError("");
    try {
      const response = await fetch(
        `${apiUrl()}/admin/user-reports/${encodeURIComponent(report.id)}`,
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
      if (status === "ALL") {
        setReports((items) =>
          items.map((item) => (item.id === report.id ? { ...item, status: next } : item)),
        );
      } else {
        setReports((items) => items.filter((item) => item.id !== report.id));
      }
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
          <a href="/admin/reports">Moment reports</a>
          <a href="/admin/listing-reviews">Listing reviews</a>
          <a href="/admin/member-reports" aria-current="page">
            Profile reports
          </a>
        </nav>
        <span className="admin-label">Admin</span>
      </header>
      <section className="shell discover-page admin-reports-page">
        <div className="eyebrow">
          <span className="eyebrow-dot" /> SAFETY REVIEW
        </div>
        <div className="discover-heading">
          <div>
            <h1>Profile reports.</h1>
            <p>Review concerns reported by members. Reports are private to administrators.</p>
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
            <h3>No {status === "ALL" ? "" : labels[status].toLowerCase() + " "}profile reports.</h3>
            <p>Reports submitted by members will appear here.</p>
          </div>
        )}
        {!loading && !error && reports.length > 0 && (
          <div className="admin-user-report-list">
            {reports.map((report) => (
              <article className="admin-user-report-card" key={report.id}>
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
                <p>
                  <strong>Reported profile</strong>
                  <br />
                  {report.target.displayName}{" "}
                  <a
                    className="text-link"
                    href={"/admin/safety?member=" + encodeURIComponent(report.target.id)}
                  >
                    Review account
                  </a>
                </p>
                <p>
                  <strong>Submitted by</strong>
                  <br />
                  {report.reporter.displayName}
                </p>
                <p>
                  <strong>Reason</strong>
                  <br />
                  {report.reason}
                </p>
                <p>
                  <strong>Account status</strong>
                  <br />
                  {report.target.status}
                </p>
                <div className="admin-report-actions">
                  {report.status !== "REVIEWED" && (
                    <button
                      type="button"
                      disabled={busyId === report.id}
                      onClick={() => void updateReport(report, "REVIEWED")}
                    >
                      {busyId === report.id ? "Saving…" : "Mark reviewed"}
                    </button>
                  )}
                  {report.status !== "DISMISSED" && (
                    <button
                      className="admin-report-dismiss"
                      type="button"
                      disabled={busyId === report.id}
                      onClick={() => void updateReport(report, "DISMISSED")}
                    >
                      Dismiss report
                    </button>
                  )}
                  {report.status !== "OPEN" && (
                    <button
                      className="admin-report-reopen"
                      type="button"
                      disabled={busyId === report.id}
                      onClick={() => void updateReport(report, "OPEN")}
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
