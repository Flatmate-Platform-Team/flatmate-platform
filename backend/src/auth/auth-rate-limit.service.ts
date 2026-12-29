import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import { createHash } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AuthRateLimitService {
  constructor(private readonly db: PrismaService) {}

  async consume(input: {
    scope: string;
    ip: string;
    identifier?: string;
    ipLimit: number;
    accountLimit?: number;
    windowMs?: number;
  }) {
    const windowMs = input.windowMs ?? 15 * 60 * 1000;
    // Charge the IP even when the account quota is exhausted.
    const charge = async (kind: string, value: string, limit: number) => {
      const key = createHash("sha256")
        .update(JSON.stringify([input.scope, kind, value]))
        .digest("hex");
      const rows = await this.db.$queryRaw<{ attempts: number }[]>`
        INSERT INTO "AuthBucket" ("key","attempts","expiresAt")
        VALUES (${key},1,timezone('UTC',now()) + ${windowMs} * interval '1 millisecond')
        ON CONFLICT ("key") DO UPDATE SET
          "attempts" = CASE WHEN "AuthBucket"."expiresAt" <= timezone('UTC',now()) THEN 1 ELSE "AuthBucket"."attempts"+1 END,
          "expiresAt" = CASE WHEN "AuthBucket"."expiresAt" <= timezone('UTC',now()) THEN EXCLUDED."expiresAt" ELSE "AuthBucket"."expiresAt" END
        WHERE "AuthBucket"."attempts" < ${limit} OR "AuthBucket"."expiresAt" <= timezone('UTC',now())
        RETURNING "attempts"`;
      if (!rows.length)
        throw new HttpException(
          "Too many attempts. Please wait before trying again.",
          HttpStatus.TOO_MANY_REQUESTS,
        );
    };
    await charge("ip", input.ip || "unknown", input.ipLimit);
    const identifier =
      typeof input.identifier === "string" ? input.identifier.trim().toLowerCase() : "";
    if (identifier && input.accountLimit) await charge("account", identifier, input.accountLimit);
  }

  @Interval(600000)
  async expire() {
    await this.db.$executeRaw`DELETE FROM "AuthBucket" WHERE "expiresAt" <= timezone('UTC',now())`;
    await this.db
      .$executeRaw`DELETE FROM "AccountChallenge" WHERE "expiresAt" <= timezone('UTC',now())`;
  }
}
