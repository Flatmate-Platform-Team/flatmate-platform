import {
  BadRequestException,
  Body,
  Controller,
  Header,
  HttpCode,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  ForbiddenException,
  ConflictException,
} from "@nestjs/common";
import { randomInt } from "node:crypto";
import type { Request, Response } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { AuthService, hashPassword } from "./auth.service";
import { AuthRateLimitService } from "./auth-rate-limit.service";
import { CodeDelivery, type Purpose } from "./code-delivery";
import { MomentsGateway } from "../moments/moments.gateway";
import { AccountRemoval } from "./account-removal";

type Input = Record<string, unknown>;
const invalid = "Invalid or expired code. Request a new code if necessary.";
const accepted = "If the address is eligible, a code will arrive shortly.";

@Controller("auth/account")
export class AccountController {
  constructor(
    private readonly db: PrismaService,
    private readonly auth: AuthService,
    private readonly limits: AuthRateLimitService,
    private readonly delivery: CodeDelivery,
    private readonly removal: AccountRemoval,
    private readonly gateway: MomentsGateway,
  ) {}

  private async target(req: Request, body: Input, step: "request" | "confirm") {
    const purpose = body?.purpose as Purpose;
    if (!["reset", "email", "phone", "delete"].includes(purpose))
      throw new BadRequestException("Choose an account action.");
    if (!req.is("application/json")) throw new BadRequestException("Use JSON.");
    const user =
      purpose === "reset"
        ? null
        : await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    if (purpose === "delete" && user?.role === "ADMIN")
      throw new ForbiddenException(
        "Transfer administrator access and remove the admin role before deleting this account.",
      );
    const email =
      user?.email ?? (typeof body.email === "string" ? body.email.trim().toLowerCase() : "");
    const to = purpose === "phone" && typeof body.phone === "string" ? body.phone.trim() : email;
    if (
      purpose === "phone"
        ? !/^\+[1-9]\d{7,14}$/.test(to)
        : !/^\S+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254
    )
      throw new BadRequestException(
        purpose === "phone"
          ? "Use international format, for example +919876543210."
          : "Enter a valid email address.",
      );
    const ip = req.ip ?? "unknown";
    const sending = step === "request";
    await this.limits.consume({
      scope: "account-" + step,
      ip,
      identifier: user?.id ?? email,
      ipLimit: sending ? 20 : 60,
      accountLimit: sending ? 8 : 20,
      windowMs: 3600000,
    });
    if (sending) {
      await this.limits.consume({
        scope: "code-destination",
        ip,
        identifier: to,
        ipLimit: 20,
        accountLimit: 5,
        windowMs: 3600000,
      });
      await this.limits.consume({
        scope: "code-cooldown",
        ip,
        identifier: to,
        ipLimit: 10,
        accountLimit: 1,
        windowMs: 60000,
      });
      if (!this.delivery.ready(purpose))
        throw new ServiceUnavailableException(
          (purpose === "phone" ? "SMS" : "Email") + " delivery isn't enabled yet.",
        );
    }
    const member =
      user ??
      (await this.db.user.findFirst({
        where: { email, status: { not: "SUSPENDED" }, passwordHash: { not: null } },
        select: { id: true },
      }));
    return { id: member?.id, purpose, to };
  }

  @Post("request")
  @HttpCode(202)
  @Header("Cache-Control", "no-store")
  async request(@Req() req: Request, @Body() body: Input) {
    const { id, purpose, to } = await this.target(req, body, "request");
    const code = randomInt(10000000, 100000000).toString();
    const digest = this.delivery.digest(purpose, id ?? "", to, code);
    if (id) {
      await this.db
        .$executeRaw`INSERT INTO "AccountChallenge" ("userId","purpose","digest","expiresAt")
        VALUES (${id},${purpose},${digest},timezone('UTC',now()) + interval '10 minutes')
        ON CONFLICT ("userId","purpose") DO UPDATE SET "digest"=EXCLUDED."digest","expiresAt"=EXCLUDED."expiresAt","attempts"=0`;
      const send = this.delivery.send(purpose, to, code).catch(async () => {
        await this.db
          .$executeRaw`DELETE FROM "AccountChallenge" WHERE "userId"=${id} AND "purpose"=${purpose} AND "digest"=${digest}`;
        throw new ServiceUnavailableException("Couldn't send the code. Please try again later.");
      });
      if (purpose === "reset") void send.catch(() => console.warn("Recovery delivery failed."));
      else await send;
    }
    return {
      message:
        purpose === "reset"
          ? accepted
          : "Code sent. Check your " + (purpose === "phone" ? "phone." : "email."),
    };
  }

  @Post("confirm")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async confirm(
    @Req() req: Request,
    @Body() body: Input,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { id, purpose, to } = await this.target(req, body, "confirm");
    if (typeof body.code !== "string" || !/^\d{8}$/.test(body.code))
      throw new BadRequestException(invalid);
    const password = typeof body.password === "string" ? body.password : "";
    if (purpose === "reset" && (password.length < 12 || password.length > 128))
      throw new BadRequestException("Use 12 to 128 characters.");
    if (purpose === "delete" && body.confirmation !== "DELETE")
      throw new BadRequestException("Type DELETE to confirm.");
    if (!id) throw new BadRequestException(invalid);
    const digest = this.delivery.digest(purpose, id, to, body.code);
    const success = await this.db.$transaction(async (tx) => {
      // Lock the account before consuming a code, including concurrent confirmations.
      const users = await tx.$queryRaw<
        { role: string }[]
      >`SELECT "role"::text FROM "User" WHERE id=${id} AND status <> 'SUSPENDED' FOR UPDATE`;
      if (!users.length || (purpose === "delete" && users[0].role === "ADMIN")) return false;
      const rows = await tx.$queryRaw<
        { valid: boolean }[]
      >`UPDATE "AccountChallenge" SET "attempts"="attempts"+1
        WHERE "userId"=${id} AND "purpose"=${purpose} AND "expiresAt">timezone('UTC',now()) AND "attempts"<5
        RETURNING "digest"=${digest} AS valid`;
      if (!rows[0]?.valid) return false; // Commit the failed attempt.
      await tx.$executeRaw`DELETE FROM "AccountChallenge" WHERE "userId"=${id} AND "purpose"=${purpose}`;
      if (purpose === "delete") await this.removal.erase(tx, id);
      if (purpose === "reset") {
        await tx.user.update({
          where: { id },
          data: { passwordHash: await hashPassword(password) },
        });
        await tx.session.deleteMany({ where: { userId: id } });
        await tx.oAuthTransaction.deleteMany({ where: { userId: id } });
        await tx.$executeRaw`DELETE FROM "AccountChallenge" WHERE "userId"=${id}`;
      }
      if (purpose === "email" || purpose === "reset") {
        await tx.$executeRaw`INSERT INTO "AccountProof" ("userId","emailAt") VALUES (${id},timezone('UTC',now()))
        ON CONFLICT ("userId") DO UPDATE SET "emailAt"=EXCLUDED."emailAt"`;
      }
      if (purpose === "phone") {
        const phone = this.delivery.digest("phone-proof", to);
        try {
          await tx.$executeRaw`INSERT INTO "AccountProof" ("userId","phoneAt","phoneHash") VALUES (${id},timezone('UTC',now()),${phone})
          ON CONFLICT ("userId") DO UPDATE SET "phoneAt"=EXCLUDED."phoneAt","phoneHash"=EXCLUDED."phoneHash"`;
        } catch (e) {
          if ((e as { meta?: { code?: string } }).meta?.code === "23505")
            throw new ConflictException("This phone cannot be linked.");
          throw e;
        }
      }
      return true;
    });
    if (!success) throw new BadRequestException(invalid);
    if (purpose === "delete" || purpose === "reset") {
      this.gateway.disconnectAccount(id);
      res.clearCookie("flatmate_session", {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      });
    }
    return { success: true };
  }
}
