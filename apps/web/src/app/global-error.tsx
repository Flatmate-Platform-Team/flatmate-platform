"use client";

import { useEffect } from "react";
import { reportRender } from "../lib/diagnostics";
import ErrorScreen from "@/components/error-screen";

export default function GlobalError() {
  useEffect(() => reportRender("web-root"), []);
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#080808" }}>
        <ErrorScreen kind="app" retry={() => window.location.reload()} />
      </body>
    </html>
  );
}
