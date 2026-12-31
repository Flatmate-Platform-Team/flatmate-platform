"use client";

import { useEffect } from "react";
import { reportRender } from "../lib/diagnostics";
import ErrorScreen from "@/components/error-screen";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => reportRender("web-page"), []);
  return <ErrorScreen kind="page" retry={reset} />;
}
