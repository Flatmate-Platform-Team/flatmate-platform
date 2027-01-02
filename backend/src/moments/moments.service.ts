import { lockPair, removeConnection } from "./connections";
import { useLocalMoments } from "./local-media";
import { Optional } from "@nestjs/common";
import { DeviceAlerts } from "../moments/device-alerts";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { MomentsGateway } from "./moments.gateway";
import { MomentsStorageService } from "./moments-storage.service";

const LIFE = 24 * 60 * 60 * 1000;
const EMOJIS = new Set(["❤️", "😂", "😍", "👏", "🔥", "🥹", "✨"]);
const STICKERS = new Set(["", "✨", "🪴", "☀️", "🏠", "☕", "🎧", "🐈", "🌿", "🫶"]);
const OWNER = {
  select: {
    status: true,
    id: true,
    displayName: true,
    profile: { select: { avatarUrl: true, momentsPublic: true, city: true } },
  },
};

@Injectable()
export class MomentsService {
  private readonly db: any;
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MomentsStorageService,
    private readonly gateway: MomentsGateway,
    @Optional() private readonly alerts?: DeviceAlerts,
  ) {
    this.db = prisma as any;
  }

  async feed(userId: string) {
    const c = await this.connections(userId);
    const OR: any[] = [
      { ownerId: userId },
      { audience: "EVERYONE", owner: { profile: { is: { momentsPublic: true } } } },
    ];
    if (c.friends.length) OR.push({ audience: "FRIENDS", ownerId: { in: c.friends } });
    if (c.matches.length) OR.push({ audience: "MATCHES", ownerId: { in: c.matches } });
    if (c.household.length) OR.push({ audience: "HOUSEHOLD", ownerId: { in: c.household } });
    const rows = await this.db.moment.findMany({
      where: {
        expiresAt: { gt: new Date() },
        owner: { status: { not: "SUSPENDED" } },
        ...(c.blocked.length ? { ownerId: { notIn: c.blocked } } : {}),
        OR,
      },
      include: {
        owner: OWNER,
        views: { where: { viewerId: userId }, select: { id: true } },
        reactions: { where: { userId }, select: { emoji: true } },
      },
      orderBy: [{ ownerId: "asc" }, { createdAt: "asc" }],
      take: 300,
    });
    return { moments: await Promise.all(rows.map((row: any) => this.card(row, userId, c))) };
  }
  async mine(userId: string) {
    const rows = await this.db.moment.findMany({
      where: { ownerId: userId, expiresAt: { gt: new Date() } },
      include: {
        owner: OWNER,
        views: { where: { viewerId: userId }, select: { id: true } },
        reactions: { where: { userId }, select: { emoji: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const c = await this.connections(userId);
    return { moments: await Promise.all(rows.map((row: any) => this.card(row, userId, c))) };
  }
  async get(userId: string, id: string, memory = false) {
    const moment = await this.db.moment.findUnique({
      where: { id },
      include: {
        owner: OWNER,
        views: { where: { viewerId: userId }, select: { id: true } },
        reactions: { where: { userId }, select: { emoji: true } },
      },
    });
    if (!moment) throw new NotFoundException("This Moment is unavailable.");
    await this.assertVisible(userId, moment, memory);
    const [c, viewCount, replies, reactions] = await Promise.all([
      this.connections(userId),
      moment.ownerId === userId ? this.db.momentView.count({ where: { momentId: id } }) : null,
      this.db.momentReply.count({
        where: { momentId: id, ...(moment.ownerId === userId ? {} : { senderId: userId }) },
      }),
      this.db.momentReaction.groupBy({
        by: ["emoji"],
        where: { momentId: id },
        _count: { _all: true },
      }),
    ]);
    return {
      moment: {
        ...this.fields(moment, userId, c),
        mediaUrl: await this.storage.readUrl(moment.mediaKey),
        viewCount,
        replyCount: replies,
        reactionCounts: reactions.map((r: any) => ({ emoji: r.emoji, count: r._count._all })),
      },
    };
  }
  async profile(viewerId: string, ownerId: string) {
    return {
      moments: (await this.feed(viewerId)).moments
        .filter((m: any) => m.ownerId === ownerId)
        .slice(-20),
    };
  }
  async create(userId: string, file: any, body: any) {
    this.validateFile(file);
    const audience = String(body.audience ?? "");
    if (!["EVERYONE", "FRIENDS", "MATCHES", "HOUSEHOLD"].includes(audience))
      throw new BadRequestException("Choose a valid audience.");
    const caption = this.text(body.caption ?? "", "Caption", 500, true);
    const overlayText = this.text(body.overlayText ?? "", "Overlay text", 80, true) || null;
    const locationLabel = this.text(body.locationLabel ?? "", "Location", 80, true) || null;
    if (locationLabel && /-?\d{1,3}\.\d{4,}\s*[,;]\s*-?\d{1,3}\.\d{4,}/.test(locationLabel))
      throw new BadRequestException("Use a city or neighbourhood name, not GPS coordinates.");
    const sticker = String(body.sticker ?? "");
    const filter = String(body.filter ?? "natural");
    if (!STICKERS.has(sticker)) throw new BadRequestException("Choose a supported sticker.");
    if (!["natural", "warm", "mono"].includes(filter))
      throw new BadRequestException("Choose a supported filter.");
    const profile = await this.db.profile.findUnique({
      where: { userId },
      select: { momentsPublic: true },
    });
    if (audience === "EVERYONE" && !profile?.momentsPublic)
      throw new ForbiddenException("Enable public Moments on your profile first.");
    if (
      audience === "HOUSEHOLD" &&
      !(await this.db.householdMember.count({ where: { userId, status: "ACTIVE" } }))
    )
      throw new BadRequestException("Join a household before sharing to Household.");
    const clean = await this.storage.sanitize(file.buffer, file.mimetype, filter);
    const key = `${useLocalMoments() ? "local:v1" : userId}/${randomUUID()}.${clean.contentType === "image/webp" ? "webp" : "mp4"}`;
    await this.storage.put(key, clean.buffer, clean.contentType);
    try {
      const row = await this.db.moment.create({
        data: {
          ownerId: userId,
          mediaKey: key,
          mediaType: file.mimetype.startsWith("image/") ? "PHOTO" : "VIDEO",
          contentType: clean.contentType,
          caption,
          overlayText,
          sticker,
          filter,
          audience,
          allowSaving: body.allowSaving === "true" || body.allowSaving === true,
          locationLabel,
          expiresAt: new Date(Date.now() + LIFE),
        },
        include: { owner: OWNER, views: true, reactions: true },
      });
      return {
        moment: {
          ...this.fields(row, userId, await this.connections(userId)),
          mediaUrl: await this.storage.readUrl(key),
        },
      };
    } catch (error) {
      await this.storage.remove(key).catch(() => undefined);
      throw error;
    }
  }
  async view(userId: string, id: string) {
    const moment = await this.getRow(id);
    await this.assertVisible(userId, moment);
    if (moment.ownerId !== userId)
      await this.db.momentView.upsert({
        where: { momentId_viewerId: { momentId: id, viewerId: userId } },
        update: { viewedAt: new Date() },
        create: { momentId: id, viewerId: userId },
      });
    return { viewed: true };
  }
  async react(userId: string, id: string, value: unknown) {
    if (typeof value !== "string" || !EMOJIS.has(value))
      throw new BadRequestException("Choose an available emoji reaction.");
    const moment = await this.getRow(id);
    await this.assertVisible(userId, moment);
    const old = await this.db.momentReaction.findUnique({
      where: { momentId_userId: { momentId: id, userId } },
    });
    const reaction = await this.db.momentReaction.upsert({
      where: { momentId_userId: { momentId: id, userId } },
      update: { emoji: value },
      create: { momentId: id, userId, emoji: value, updatedAt: new Date() },
    });
    if (moment.ownerId !== userId && old?.emoji !== value)
      await this.notify(
        moment.ownerId,
        userId,
        id,
        "MOMENT_REACTION",
        `reacted ${value} to your Moment`,
      );
    return { reaction };
  }
  async removeReaction(userId: string, id: string) {
    const moment = await this.getRow(id);
    await this.assertVisible(userId, moment);
    await this.db.momentReaction.deleteMany({ where: { momentId: id, userId } });
    return { removed: true };
  }
  async addReply(userId: string, id: string, value: unknown) {
    const body = this.text(value, "Reply", 500, false);
    const moment = await this.getRow(id);
    await this.assertVisible(userId, moment);
    if (moment.ownerId === userId)
      throw new BadRequestException("You cannot reply to your own Moment.");
    const reply = await this.db.momentReply.create({
      data: { momentId: id, senderId: userId, body },
      include: { sender: { select: { id: true, displayName: true } } },
    });
    await this.notify(moment.ownerId, userId, id, "MOMENT_REPLY", "sent you a private reply");
    return { reply };
  }
  async replies(userId: string, id: string) {
    const moment = await this.getRow(id);
    await this.assertVisible(userId, moment);
    return {
      replies: await this.db.momentReply.findMany({
        where: { momentId: id, ...(moment.ownerId === userId ? {} : { senderId: userId }) },
        include: {
          sender: {
            select: { id: true, displayName: true, profile: { select: { avatarUrl: true } } },
          },
        },
        orderBy: { createdAt: "asc" },
        take: 100,
      }),
    };
  }
  async save(userId: string, id: string) {
    const moment = await this.getRow(id);
    await this.assertVisible(userId, moment, true);
    if (moment.ownerId !== userId && !moment.allowSaving)
      throw new ForbiddenException("The creator has not allowed saving this Moment.");
    await this.db.momentMemory.upsert({
      where: { momentId_userId: { momentId: id, userId } },
      update: {},
      create: { momentId: id, userId },
    });
    return { saved: true };
  }
  async unsave(userId: string, id: string) {
    await this.db.momentMemory.deleteMany({ where: { momentId: id, userId } });
    await this.purgeExpired(id);
    return { saved: false };
  }
  async memories(userId: string) {
    const rows = await this.db.momentMemory.findMany({
      where: { userId },
      include: { moment: { include: { owner: OWNER } } },
      orderBy: { savedAt: "desc" },
      take: 200,
    });
    return {
      moments: await Promise.all(
        rows
          .filter(
            (m: any) =>
              m.moment.owner?.status !== "SUSPENDED" &&
              (m.moment.ownerId === userId || m.moment.expiresAt > new Date()),
          )
          .map(async ({ moment, savedAt }: any) => ({
            id: moment.id,
            ownerId: moment.ownerId,
            owner: this.publicOwner(moment.owner),
            mediaType: moment.mediaType,
            mediaUrl: await this.storage.readUrl(moment.mediaKey),
            caption: moment.caption,
            overlayText: moment.overlayText,
            sticker: moment.sticker,
            filter: moment.filter,
            createdAt: moment.createdAt,
            expiresAt: moment.expiresAt,
            expired: moment.expiresAt <= new Date(),
            savedAt,
          })),
      ),
    };
  }
  async analytics(userId: string, id: string) {
    const row = await this.getRow(id);
    if (row.ownerId !== userId) throw new NotFoundException("This Moment is unavailable.");
    const [views, privateReplies] = await Promise.all([
      this.db.momentView.count({ where: { momentId: id } }),
      this.db.momentReply.count({ where: { momentId: id } }),
    ]);
    return { views, privateReplies };
  }
  async delete(userId: string, id: string) {
    const row = await this.db.moment.findFirst({ where: { id, ownerId: userId } });
    if (!row) throw new NotFoundException("This Moment is unavailable.");
    await this.storage.remove(row.mediaKey);
    await this.db.moment.delete({ where: { id } });
    return { deleted: true };
  }
  async report(userId: string, id: string, reason: unknown) {
    const text = this.text(reason, "Report reason", 300, false);
    const row = await this.getRow(id);
    await this.assertVisible(userId, row);
    if (row.ownerId === userId) throw new BadRequestException("You cannot report your own Moment.");
    await this.db.momentReport.upsert({
      where: { momentId_reporterId: { momentId: id, reporterId: userId } },
      update: { reason: text },
      create: { momentId: id, reporterId: userId, reason: text },
    });
    return { reported: true };
  }
  async block(userId: string, targetId: string) {
    if (!targetId || targetId === userId)
      throw new BadRequestException("Choose another user to block.");
    await this.prisma.$transaction(async (tx) => {
      await lockPair(tx, userId, targetId);
      await tx.block.upsert({
        where: { blockerId_blockedUserId: { blockerId: userId, blockedUserId: targetId } },
        update: {},
        create: { blockerId: userId, blockedUserId: targetId },
      });
      await removeConnection(tx, userId, targetId);
    });
    return { blocked: true };
  }
  async unblock(userId: string, targetId: string) {
    await this.db.block.deleteMany({ where: { blockerId: userId, blockedUserId: targetId } });
    return { blocked: false };
  }
  async listBlocked(userId: string) {
    const rows = await this.db.block.findMany({
      where: { blockerId: userId },
      include: {
        blockedUser: {
          select: { id: true, displayName: true, profile: { select: { city: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return {
      blocks: rows.map((row: any) => ({
        id: row.blockedUser.id,
        displayName: row.blockedUser.displayName,
        city: row.blockedUser.profile?.city ?? null,
        blockedAt: row.createdAt,
      })),
    };
  }
  async setPrivacy(userId: string, value: unknown) {
    if (typeof value !== "boolean")
      throw new BadRequestException("Choose whether to allow public Moments.");
    const profile = await this.db.profile.upsert({
      where: { userId },
      update: { momentsPublic: value },
      create: { userId, momentsPublic: value },
      select: { momentsPublic: true },
    });
    return profile;
  }
  async getPrivacy(userId: string) {
    const row = await this.db.profile.findUnique({
      where: { userId },
      select: { momentsPublic: true },
    });
    return { momentsPublic: row?.momentsPublic ?? false };
  }
  async notifications(userId: string) {
    const rows = await this.db.notification.findMany({
      where: { recipientId: userId },
      include: { actor: { select: { id: true, displayName: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return { notifications: rows, unreadCount: rows.filter((n: any) => !n.readAt).length };
  }
  async markRead(userId: string, id: string) {
    const result = await this.db.notification.updateMany({
      where: { id, recipientId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    if (!result.count) throw new NotFoundException("This notification is unavailable.");
    return { read: true };
  }
  async notify(
    recipientId: string,
    actorId: string,
    momentId: string | null,
    type: string,
    message: string,
  ) {
    if (recipientId === actorId) return;
    const n = await this.db.notification.create({
      data: { recipientId, actorId, momentId, type, message },
    });
    this.gateway.notifyUser(recipientId, n);
    void this.alerts?.send(recipientId, "notifications").catch(() => undefined);
  }
  async expireBatch() {
    const rows = await this.db.moment.findMany({
      where: { expiresAt: { lte: new Date() }, memories: { none: {} } },
      select: { id: true, mediaKey: true },
      take: 100,
    });
    let count = 0;
    for (const row of rows) {
      await this.storage.remove(row.mediaKey);
      const gone = await this.db.moment.deleteMany({
        where: { id: row.id, expiresAt: { lte: new Date() }, memories: { none: {} } },
      });
      count += gone.count;
    }
    return count;
  }
  private async purgeExpired(id: string) {
    const row = await this.db.moment.findUnique({
      where: { id },
      select: { mediaKey: true, expiresAt: true, memories: { select: { id: true } } },
    });
    if (row && row.expiresAt <= new Date() && !row.memories.length) {
      await this.storage.remove(row.mediaKey);
      await this.db.moment.deleteMany({
        where: { id, expiresAt: { lte: new Date() }, memories: { none: {} } },
      });
    }
  }
  private async getRow(id: string) {
    const row = await this.db.moment.findUnique({ where: { id }, include: { owner: OWNER } });
    if (!row) throw new NotFoundException("This Moment is unavailable.");
    return row;
  }
  private async assertVisible(userId: string, m: any, allowSavedExpired = false) {
    if (m.owner?.status === "SUSPENDED") throw new NotFoundException("This Moment is unavailable.");
    if (m.expiresAt <= new Date()) {
      const saved =
        allowSavedExpired &&
        (await this.db.momentMemory.findUnique({
          where: { momentId_userId: { momentId: m.id, userId } },
        }));
      if (!saved) throw new NotFoundException("This Moment has expired.");
      if (await this.isBlocked(userId, m.ownerId))
        throw new NotFoundException("This Moment is unavailable.");
      return;
    }
    if (m.ownerId === userId) return;
    if (await this.isBlocked(userId, m.ownerId))
      throw new NotFoundException("This Moment is unavailable.");
    const c = await this.connections(userId);
    const ok =
      m.audience === "EVERYONE"
        ? m.owner.profile?.momentsPublic
        : m.audience === "FRIENDS"
          ? c.friends.includes(m.ownerId)
          : m.audience === "MATCHES"
            ? c.matches.includes(m.ownerId)
            : c.household.includes(m.ownerId);
    if (!ok) throw new NotFoundException("This Moment is unavailable.");
  }
  private async isBlocked(a: string, b: string) {
    return Boolean(
      await this.db.block.findFirst({
        where: {
          OR: [
            { blockerId: a, blockedUserId: b },
            { blockerId: b, blockedUserId: a },
          ],
        },
      }),
    );
  }
  private async connections(userId: string) {
    const [friendships, matches, memberships, blocks] = await Promise.all([
      this.db.friendship.findMany({
        where: { status: "ACCEPTED", OR: [{ requesterId: userId }, { recipientId: userId }] },
      }),
      this.db.match.findMany({
        where: { OR: [{ firstUserId: userId }, { secondUserId: userId }] },
      }),
      this.db.householdMember.findMany({ where: { userId, status: "ACTIVE" } }),
      this.db.block.findMany({ where: { OR: [{ blockerId: userId }, { blockedUserId: userId }] } }),
    ]);
    const household = memberships.length
      ? await this.db.householdMember.findMany({
          where: {
            householdId: { in: memberships.map((m: any) => m.householdId) },
            status: "ACTIVE",
          },
        })
      : [];
    return {
      friends: friendships.map((f: any) =>
        f.requesterId === userId ? f.recipientId : f.requesterId,
      ),
      matches: matches.map((m: any) => (m.firstUserId === userId ? m.secondUserId : m.firstUserId)),
      household: household.map((m: any) => m.userId).filter((id: string) => id !== userId),
      blocked: blocks.map((b: any) => (b.blockerId === userId ? b.blockedUserId : b.blockerId)),
    };
  }
  private async card(row: any, userId: string, c: any) {
    return { ...this.fields(row, userId, c), mediaUrl: await this.storage.readUrl(row.mediaKey) };
  }
  private publicOwner(owner: any) {
    return { id: owner.id, displayName: owner.displayName, profile: owner.profile };
  }
  private fields(row: any, userId: string, c: any) {
    return {
      id: row.id,
      ownerId: row.ownerId,
      owner: this.publicOwner(row.owner),
      mediaType: row.mediaType,
      caption: row.caption,
      overlayText: row.overlayText,
      sticker: row.sticker,
      filter: row.filter,
      audience: row.audience,
      allowSaving: row.allowSaving,
      locationLabel: row.locationLabel,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      viewedByMe: Boolean(row.views?.length),
      myReaction: row.reactions?.[0]?.emoji ?? null,
      relationship:
        row.ownerId === userId
          ? "MINE"
          : c.friends.includes(row.ownerId)
            ? "FRIENDS"
            : c.household.includes(row.ownerId)
              ? "FLATMATES"
              : c.matches.includes(row.ownerId)
                ? "MATCHES"
                : "EVERYONE",
    };
  }
  private validateFile(file: any): asserts file {
    if (!file?.buffer?.length || file.size !== file.buffer.length)
      throw new BadRequestException("Choose one photo or video.");
    const image = ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype);
    const video = ["video/mp4", "video/quicktime"].includes(file.mimetype);
    if (!image && !video) throw new BadRequestException("Use JPEG, PNG, WebP, MP4, or MOV media.");
    if (file.size > (image ? 10 : 50) * 1024 * 1024)
      throw new BadRequestException(
        image ? "Photos must be 10 MB or smaller." : "Videos must be 50 MB or smaller.",
      );
    const b: Buffer = file.buffer;
    const valid =
      file.mimetype === "image/jpeg"
        ? b[0] === 255 && b[1] === 216 && b[2] === 255
        : file.mimetype === "image/png"
          ? b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          : file.mimetype === "image/webp"
            ? b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP"
            : b.toString("ascii", 4, 8) === "ftyp";
    if (!valid) throw new BadRequestException("Media content does not match its file type.");
  }
  private text(value: unknown, label: string, max: number, empty: boolean) {
    if (typeof value !== "string") throw new BadRequestException(`${label} must be text.`);
    const s = value.trim();
    if (s.length > max || (!empty && !s))
      throw new BadRequestException(`${label} is required and must be at most ${max} characters.`);
    return s;
  }
}
