import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  Patch,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import type { UserStatus } from "@prisma/client";
import { AuthService } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";
import { MomentsGateway } from "../moments/moments.gateway";

@Controller("admin/safety")
export class SafetyController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: PrismaService,
    private readonly gateway: MomentsGateway,
  ) {}
  private async admin(req: Request) {
    const actor = await this.auth.getUserFromCookie(req.headers.cookie);
    if (actor.role !== "ADMIN") throw new ForbiddenException("Administrator access required.");
    return actor;
  }

  @Get()
  @Header("Cache-Control", "private, no-store")
  async queue(@Req() req: Request, @Query("page") page = "0", @Query("member") member = "") {
    await this.admin(req);
    if (typeof member !== "string" || member.length > 100 || !/^\d{1,5}$/.test(page))
      throw new BadRequestException("Invalid page.");
    // Compare normalized, substantial bios only. No flag changes an account's status.
    const rows = await this.db.$queryRaw<unknown[]>`
   WITH bios AS (
    SELECT "userId", lower(regexp_replace(trim(bio),'[[:space:]]+',' ','g')) AS normalized
    FROM "Profile" JOIN "User" u ON u.id="userId"
    WHERE NOT u."isTestAccount" AND u.role='USER'
   ), duplicates AS (
    SELECT "userId", (count(*) OVER (PARTITION BY normalized)-1)::int AS copies
    FROM bios WHERE length(normalized)>=60
   ), reports AS (
     SELECT "targetId",count(*)::int AS total FROM "UserReport" WHERE status='OPEN' GROUP BY "targetId"
   ), moments AS (
     SELECT m."ownerId",count(*)::int AS total FROM "MomentReport" r JOIN "Moment" m ON m.id=r."momentId"
     WHERE r.status='OPEN' GROUP BY m."ownerId"
   )
   SELECT u.id,u."displayName",u.status::text AS status,p.bio,p.city,
    coalesce(d.copies,0) AS copies, coalesce(r.total,0) AS reports,coalesce(m.total,0) AS moments,
    coalesce(a.id,0) AS revision,a.reason,a."createdAt" AS "decidedAt"
   FROM "User" u JOIN "Profile" p ON p."userId"=u.id
   LEFT JOIN duplicates d ON d."userId"=u.id
   LEFT JOIN reports r ON r."targetId"=u.id
   LEFT JOIN moments m ON m."ownerId"=u.id
   LEFT JOIN LATERAL (SELECT id,reason,"createdAt" FROM "MemberModeration" WHERE "targetId"=u.id ORDER BY id DESC LIMIT 1) a ON true
   WHERE u.role='USER' AND NOT u."isTestAccount" AND
   ((${member}='' AND (d.copies>0 OR r.total>0 OR m.total>0 OR a.id IS NOT NULL)) OR u.id=${member})
   ORDER BY (coalesce(r.total,0)+coalesce(m.total,0)) DESC, u.id
   LIMIT 31 OFFSET ${Number(page) * 30}`;
    return { members: rows.slice(0, 30), more: rows.length > 30 };
  }

  @Patch(":id")
  async decide(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: { action?: string; reason?: string; revision?: number },
  ) {
    const actor = await this.admin(req);
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    const action = body?.action;
    if (
      !req.is("application/json") ||
      !Number.isInteger(body?.revision) ||
      !["SUSPEND", "RESTORE"].includes(action ?? "") ||
      reason.length < 10 ||
      reason.length > 500
    )
      throw new BadRequestException(
        "Select an action and provide a reason of 10 to 500 characters.",
      );
    if (id === actor.id) throw new ForbiddenException("You cannot moderate yourself.");
    const status = await this.db.$transaction(async (tx) => {
      const [user] = await tx.$queryRaw<
        { status: UserStatus }[]
      >`SELECT u.status::text AS status FROM "User" u
       JOIN "Profile" p ON p."userId"=u.id WHERE u.id=${id} AND u.role='USER' AND NOT u."isTestAccount" FOR UPDATE OF u`;
      if (!user) throw new NotFoundException("Member unavailable.");
      const [last] = await tx.$queryRaw<
        { id: number; previous: UserStatus; next: UserStatus }[]
      >`SELECT id,previous::text AS previous,next::text AS next FROM "MemberModeration" WHERE "targetId"=${id} ORDER BY id DESC LIMIT 1`;
      if (
        (last?.id ?? 0) !== body.revision ||
        (action === "SUSPEND"
          ? user.status === "SUSPENDED"
          : user.status !== "SUSPENDED" || last?.next !== "SUSPENDED")
      )
        throw new ConflictException("The member's status changed. Refresh and review again.");
      const next = action === "SUSPEND" ? "SUSPENDED" : last.previous;
      await tx.user.update({ where: { id }, data: { status: next } });
      await tx.$executeRaw`INSERT INTO "MemberModeration" ("targetId","actorId",previous,next,reason)
       VALUES (${id},${actor.id},${user.status}::"UserStatus",${next}::"UserStatus",${reason})`;
      if (next === "SUSPENDED") {
        await tx.session.deleteMany({ where: { userId: id } });
        await tx.oAuthTransaction.deleteMany({ where: { userId: id } });
        await tx.$executeRaw`DELETE FROM "AccountChallenge" WHERE "userId"=${id}`;
      }
      return next;
    });
    if (status === "SUSPENDED") this.gateway.disconnectAccount(id);
    return { status };
  }
}
