"use client";

import ErrorScreen from "@/components/error-screen";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorScreen kind="page" retry={reset} />;
}
