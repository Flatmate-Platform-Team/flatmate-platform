import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Injectable,
  Post,
  Req,
} from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { AuthRateLimitService } from "./auth/auth-rate-limit.service";
import { AuthService } from "./auth/auth.service";

const categories = ["web-page", "web-root", "ios-render", "android-render", "expo-render"] as const;
function counters() {
  return { requests: 0, slow: 0, serverErrors: 0, clientErrors: 0, aborted: 0, totalMs: 0 };
}

@Injectable()
export class Operations {
  private readonly totals = counters();
  private readonly failures = new Map<string, number>();
  middleware = (req: Request, res: Response, next: NextFunction) => {
    const id = randomUUID(),
      start = performance.now();
    res.setHeader("X-Request-Id", id);
    res.setHeader("Cache-Control", "private, no-store");
    res.once("close", () => {
      const elapsed = Math.round(performance.now() - start);
      const status = res.writableFinished ? res.statusCode : 0;
      this.totals.requests++;
      this.totals.totalMs += elapsed;
      if (status >= 500) this.totals.serverErrors++;
      else if (status >= 400) this.totals.clientErrors++;
      if (!status) this.totals.aborted++;
      if (elapsed >= 1000) this.totals.slow++;
      if (status >= 500 || !status || elapsed >= 1000) {
        // Only Express's registered route template, never the request URL.
        const route = typeof req.route?.path === "string" ? req.route.path : "unmatched";
        console.warn(JSON.stringify({ event: "api.request", id, status, route, elapsed }));
      }
    });
    next();
  };
  failure(kind: string) {
    this.failures.set(kind, (this.failures.get(kind) ?? 0) + 1);
    console.warn(JSON.stringify({ event: "client.render_failure", kind }));
  }
  snapshot() {
    const { totalMs, ...http } = this.totals;
    return {
      uptimeSeconds: Math.floor(process.uptime()),
      rssBytes: process.memoryUsage().rss,
      http: { ...http, meanMs: Math.round(totalMs / Math.max(1, http.requests)) },
      renderFailures: Object.fromEntries(this.failures),
    };
  }
}

@Controller()
export class OperationsController {
  constructor(
    private readonly metrics: Operations,
    private readonly auth: AuthService,
    private readonly limits: AuthRateLimitService,
  ) {}
  @Post("diagnostics/render")
  @HttpCode(204)
  async report(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const kind = body?.kind;
    if (
      !req.is("application/json") ||
      typeof kind !== "string" ||
      !categories.some((value) => value === kind) ||
      Object.keys(body).length !== 1
    )
      throw new BadRequestException("Invalid diagnostic.");
    await this.limits.consume({
      scope: "render-report",
      ip: req.ip ?? "unknown",
      ipLimit: 15,
      windowMs: 60000,
    });
    this.metrics.failure(kind);
  }

  @Get("admin/operations")
  @Header("Cache-Control", "private, no-store")
  async read(@Req() req: Request) {
    const user = await this.auth.getUserFromCookie(req.headers.cookie);
    if (user.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    return this.metrics.snapshot();
  }
}
