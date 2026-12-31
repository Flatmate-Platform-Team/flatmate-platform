import { BadRequestException, Body, Controller, Get, Injectable, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";

export function alertAddress(value: unknown) {
  if (value === null) return null;
  if (
    typeof value !== "string" ||
    !/^(Expo|Exponent)PushToken\[[a-zA-Z0-9_-]{6,200}\]$/.test(value)
  )
    throw new BadRequestException("Invalid device address.");
  return value;
}
export function alertPayload(to: string, destination: "messages" | "notifications") {
  return {
    to,
    title: "flattik",
    body: destination === "messages" ? "You have a new message." : "You have a new update.",
    data: { destination },
    sound: "default",
    channelId: "updates",
    ttl: 3600,
  };
}
@Injectable()
export class DeviceAlerts {
  constructor(private readonly db: PrismaService) {}
  async send(userId: string, destination: "messages" | "notifications") {
    const rows = await this.db.session.findMany({
      where: { userId, expiresAt: { gt: new Date() }, pushAddress: { not: null } },
      select: { pushAddress: true },
      take: 100,
    });
    const targets = [...new Set(rows.flatMap((row) => (row.pushAddress ? [row.pushAddress] : [])))];
    if (!targets.length) return;
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(targets.map((to) => alertPayload(to, destination))),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return;
    const result = (await response.json()) as { data?: { details?: { error?: string } }[] };
    const stale = targets.filter(
      (_, i) => result.data?.[i]?.details?.error === "DeviceNotRegistered",
    );
    if (stale.length)
      await this.db.session.updateMany({
        where: { userId, pushAddress: { in: stale } },
        data: { pushAddress: null },
      });
  }
}
@Controller("notifications/device")
export class DeviceController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: PrismaService,
  ) {}
  private session(req: Request) {
    return this.auth.activeSession(/^Bearer (\S+)$/i.exec(req.headers.authorization ?? "")?.[1]);
  }
  @Get() async status(@Req() req: Request) {
    return { enabled: Boolean((await this.session(req)).pushAddress) };
  }
  @Put() async update(@Req() req: Request, @Body() body: { address: unknown }) {
    const session = await this.session(req);
    const pushAddress = alertAddress(body?.address);
    await this.db.$transaction(async (tx) => {
      if (pushAddress)
        await tx.session.updateMany({ where: { pushAddress }, data: { pushAddress: null } });
      await tx.session.update({ where: { id: session.id }, data: { pushAddress } });
    });
    return { enabled: !!pushAddress };
  }
}
