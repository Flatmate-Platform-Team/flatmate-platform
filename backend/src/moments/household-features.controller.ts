import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";
import { householdBalances } from "./household-balances";

const CATEGORIES = new Set(["RENT", "UTILITIES", "GROCERIES", "HOUSEHOLD", "OTHER"]);

@Controller("households")
export class HouseholdFeaturesController {
  private readonly db: any;

  constructor(
    private readonly auth: AuthService,
    prisma: PrismaService,
  ) {
    this.db = prisma as any;
  }

  private async member(userId: string, householdId: string) {
    const membership = await this.db.householdMember.findUnique({
      where: { householdId_userId: { householdId, userId } },
      include: { household: { select: { id: true, creatorId: true } } },
    });
    if (!membership || membership.status !== "ACTIVE")
      throw new NotFoundException("This household is unavailable.");
    return membership;
  }

  private async user(req: Request) {
    return this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
  }

  private async ledger(db: any, householdId: string) {
    const [members, expenses, repayments] = await Promise.all([
      db.householdMember.findMany({
        where: { householdId, status: "ACTIVE" },
        orderBy: [{ joinedAt: "asc" }, { userId: "asc" }],
        include: { user: { select: { id: true, displayName: true } } },
      }),
      db.householdExpense.findMany({
        where: { householdId },
        select: { paidById: true, amount: true },
      }),
      db.householdRepayment.findMany({ where: { householdId }, orderBy: { createdAt: "desc" } }),
    ]);
    return { members, repayments, ...householdBalances(members, expenses, repayments) };
  }

  private async repaymentTransaction<T>(run: (db: any) => Promise<T>): Promise<T> {
    try {
      return await this.db.$transaction(run, { isolationLevel: "Serializable" });
    } catch (error) {
      if ((error as { code?: string })?.code === "P2034")
        throw new ConflictException("Balances changed. Refresh and try again.");
      throw error;
    }
  }

  private checkRepayment(
    balances: ReturnType<typeof householdBalances>["balances"],
    from: string,
    to: string,
    amount: number,
  ) {
    const debtor = balances.find((item) => item.userId === from);
    const creditor = balances.find((item) => item.userId === to);
    if (!debtor || !creditor || from === to || amount > Math.min(-debtor.net, creditor.net))
      throw new BadRequestException(
        "This amount exceeds the current balance or the members are unavailable.",
      );
  }

  @Get(":id/expenses")
  async expenses(@Req() req: Request, @Param("id") householdId: string) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    const [expenses, ledger] = await Promise.all([
      this.db.householdExpense.findMany({
        where: { householdId },
        orderBy: [{ incurredAt: "desc" }, { createdAt: "desc" }],
        take: 500,
        include: { paidBy: { select: { id: true, displayName: true } } },
      }),
      this.ledger(this.db, householdId),
    ]);
    const names = new Map<string, string>(
      ledger.members.map((member: any) => [member.userId, member.user.displayName]),
    );
    return {
      expenses,
      total: ledger.total,
      balances: ledger.balances,
      repayments: ledger.repayments.map((item: any) => ({
        ...item,
        fromName: names.get(item.fromUserId) ?? "Former member",
        toName: names.get(item.toUserId) ?? "Former member",
      })),
    };
  }

  @Post(":id/repayments")
  async recordRepayment(
    @Req() req: Request,
    @Param("id") householdId: string,
    @Body() input: Record<string, unknown>,
  ) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    const to = typeof input?.toUserId === "string" ? input.toUserId : "";
    const amount = input?.amount;
    if (!Number.isInteger(amount) || (amount as number) < 1 || (amount as number) > 10_000_000)
      throw new BadRequestException("Enter a valid whole-rupee amount.");
    return this.repaymentTransaction(async (db) => {
      const ledger = await this.ledger(db, householdId);
      this.checkRepayment(ledger.balances, user.id, to, amount as number);
      if (
        ledger.repayments.some(
          (item: any) => !item.confirmedAt && item.fromUserId === user.id && item.toUserId === to,
        )
      )
        throw new ConflictException("A repayment to this member is already awaiting confirmation.");
      return db.householdRepayment.create({
        data: { householdId, fromUserId: user.id, toUserId: to, amount },
      });
    });
  }

  @Patch(":id/repayments/:repaymentId")
  async confirmRepayment(
    @Req() req: Request,
    @Param("id") householdId: string,
    @Param("repaymentId") repaymentId: string,
  ) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    return this.repaymentTransaction(async (db) => {
      const ledger = await this.ledger(db, householdId);
      const item = ledger.repayments.find(
        (entry: any) => entry.id === repaymentId && entry.toUserId === user.id,
      );
      if (!item) throw new NotFoundException("Repayment unavailable.");
      if (item.confirmedAt) throw new ConflictException("Repayment already confirmed.");
      this.checkRepayment(ledger.balances, item.fromUserId, item.toUserId, item.amount);
      return db.householdRepayment.update({
        where: { id: item.id },
        data: { confirmedAt: new Date() },
      });
    });
  }

  @Delete(":id/repayments/:repaymentId")
  async cancelRepayment(
    @Req() req: Request,
    @Param("id") householdId: string,
    @Param("repaymentId") repaymentId: string,
  ) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    const result = await this.db.householdRepayment.deleteMany({
      where: { id: repaymentId, householdId, fromUserId: user.id, confirmedAt: null },
    });
    if (!result.count) throw new NotFoundException("Repayment unavailable.");
    return { removed: true };
  }

  @Post(":id/expenses")
  async addExpense(
    @Req() req: Request,
    @Param("id") householdId: string,
    @Body() input: Record<string, unknown>,
  ) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    const title = typeof input?.title === "string" ? input.title.trim() : "";
    const amount = input?.amount;
    const category =
      typeof input?.category === "string" && CATEGORIES.has(input.category)
        ? input.category
        : "OTHER";
    const paidById = typeof input?.paidById === "string" ? input.paidById : user.id;
    const incurredAt = this.optionalDate(input?.incurredAt, "Expense date");
    if (title.length < 2 || title.length > 100)
      throw new BadRequestException("Expense name must be between 2 and 100 characters.");
    if (!Number.isInteger(amount) || (amount as number) < 1 || (amount as number) > 10_000_000)
      throw new BadRequestException("Enter an expense amount from ₹1 to ₹1,00,00,000.");
    if (
      !(await this.db.householdMember.findFirst({
        where: { householdId, userId: paidById, status: "ACTIVE" },
        select: { id: true },
      }))
    ) {
      throw new BadRequestException("Choose an active household member who paid this expense.");
    }
    const expense = await this.db.householdExpense.create({
      data: {
        householdId,
        enteredById: user.id,
        paidById,
        title,
        category,
        amount,
        ...(incurredAt ? { incurredAt } : {}),
      },
      include: { paidBy: { select: { id: true, displayName: true } } },
    });
    return { expense };
  }

  @Delete(":id/expenses/:expenseId")
  async removeExpense(
    @Req() req: Request,
    @Param("id") householdId: string,
    @Param("expenseId") expenseId: string,
  ) {
    const user = await this.user(req);
    const membership = await this.member(user.id, householdId);
    const result = await this.db.householdExpense.deleteMany({
      where: {
        id: expenseId,
        householdId,
        OR: [{ enteredById: user.id }, { household: { creatorId: user.id } }],
      },
    });
    if (!result.count || !membership) throw new NotFoundException("This expense is unavailable.");
    return { removed: true };
  }

  @Get(":id/chores")
  async chores(@Req() req: Request, @Param("id") householdId: string) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    const chores = await this.db.householdChore.findMany({
      where: { householdId },
      orderBy: [{ completedAt: "asc" }, { dueAt: "asc" }, { createdAt: "desc" }],
      include: {
        assignedTo: { select: { id: true, displayName: true } },
        createdBy: { select: { id: true, displayName: true } },
      },
      take: 200,
    });
    return { chores };
  }

  @Post(":id/chores")
  async addChore(
    @Req() req: Request,
    @Param("id") householdId: string,
    @Body() input: Record<string, unknown>,
  ) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    const title = typeof input?.title === "string" ? input.title.trim() : "";
    const assignedToId =
      typeof input?.assignedToId === "string" && input.assignedToId ? input.assignedToId : null;
    const dueAt = this.optionalDate(input?.dueAt, "Due date");
    if (title.length < 2 || title.length > 100)
      throw new BadRequestException("Task name must be between 2 and 100 characters.");
    if (
      assignedToId &&
      !(await this.db.householdMember.findFirst({
        where: { householdId, userId: assignedToId, status: "ACTIVE" },
        select: { id: true },
      }))
    ) {
      throw new BadRequestException("Assign the task to an active household member.");
    }
    const chore = await this.db.householdChore.create({
      data: { householdId, createdById: user.id, assignedToId, title, ...(dueAt ? { dueAt } : {}) },
      include: {
        assignedTo: { select: { id: true, displayName: true } },
        createdBy: { select: { id: true, displayName: true } },
      },
    });
    return { chore };
  }

  @Patch(":id/chores/:choreId")
  async setChoreComplete(
    @Req() req: Request,
    @Param("id") householdId: string,
    @Param("choreId") choreId: string,
    @Body() input: Record<string, unknown>,
  ) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    if (typeof input?.completed !== "boolean")
      throw new BadRequestException("Choose whether this task is complete.");
    const result = await this.db.householdChore.updateMany({
      where: { id: choreId, householdId },
      data: { completedAt: input.completed ? new Date() : null },
    });
    if (!result.count) throw new NotFoundException("This task is unavailable.");
    return { completed: input.completed };
  }

  @Delete(":id/chores/:choreId")
  async removeChore(
    @Req() req: Request,
    @Param("id") householdId: string,
    @Param("choreId") choreId: string,
  ) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    const result = await this.db.householdChore.deleteMany({
      where: {
        id: choreId,
        householdId,
        OR: [{ createdById: user.id }, { household: { creatorId: user.id } }],
      },
    });
    if (!result.count) throw new NotFoundException("This task is unavailable.");
    return { removed: true };
  }

  @Get(":id/agreement")
  async agreement(@Req() req: Request, @Param("id") householdId: string) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    const agreement = await this.db.householdAgreement.findUnique({
      where: { householdId },
      include: {
        acknowledgements: {
          orderBy: { acknowledgedAt: "asc" },
          include: { user: { select: { id: true, displayName: true } } },
        },
      },
    });
    return { agreement };
  }

  @Put(":id/agreement")
  async saveAgreement(
    @Req() req: Request,
    @Param("id") householdId: string,
    @Body() input: Record<string, unknown>,
  ) {
    const user = await this.user(req);
    const membership = await this.member(user.id, householdId);
    if (membership.household.creatorId !== user.id)
      throw new NotFoundException("Only the household creator can edit the shared agreement.");
    const monthlyRent =
      input?.monthlyRent === null || input?.monthlyRent === "" ? null : input?.monthlyRent;
    if (
      monthlyRent !== null &&
      (!Number.isInteger(monthlyRent) ||
        (monthlyRent as number) < 0 ||
        (monthlyRent as number) > 100_000_000)
    ) {
      throw new BadRequestException("Enter a valid monthly household rent.");
    }
    const moveInDate = this.optionalDate(input?.moveInDate, "Move-in date");
    const moveOutDate = this.optionalDate(input?.moveOutDate, "Move-out date");
    if (moveInDate && moveOutDate && moveOutDate < moveInDate)
      throw new BadRequestException("Move-out date must be after move-in date.");
    const data = {
      monthlyRent,
      moveInDate,
      moveOutDate,
      cleaningPlan: this.optionalText(input?.cleaningPlan, 2000, "Cleaning plan"),
      guestPolicy: this.optionalText(input?.guestPolicy, 2000, "Guest policy"),
      quietHours: this.optionalText(input?.quietHours, 200, "Quiet hours"),
      sharedExpenseNotes: this.optionalText(
        input?.sharedExpenseNotes,
        2000,
        "Shared expense notes",
      ),
    };
    const agreement = await this.db.$transaction(async (tx: any) => {
      const saved = await tx.householdAgreement.upsert({
        where: { householdId },
        create: { householdId, ...data },
        update: data,
      });
      await tx.householdAgreementAcknowledgement.deleteMany({ where: { agreementId: saved.id } });
      return tx.householdAgreement.findUnique({
        where: { id: saved.id },
        include: {
          acknowledgements: { include: { user: { select: { id: true, displayName: true } } } },
        },
      });
    });
    return { agreement };
  }

  @Post(":id/agreement/acknowledge")
  async acknowledgeAgreement(
    @Req() req: Request,
    @Param("id") householdId: string,
    @Body() input: { id: string; updatedAt: string },
  ) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    return this.db.$transaction(async (tx: import("@prisma/client").Prisma.TransactionClient) => {
      const [agreement] = await tx.$queryRaw<
        { id: string; updatedAt: Date }[]
      >`SELECT "id","updatedAt" FROM "HouseholdAgreement" WHERE "householdId"=${householdId} FOR UPDATE`;
      if (
        !agreement ||
        agreement.id !== input?.id ||
        agreement.updatedAt.toISOString() !== input.updatedAt
      )
        throw new ConflictException(
          "Agreement changed. Reopen it and review the latest terms before acknowledging.",
        );
      const acknowledgement = await tx.householdAgreementAcknowledgement.upsert({
        where: { agreementId_userId: { agreementId: agreement.id, userId: user.id } },
        create: { agreementId: agreement.id, userId: user.id },
        update: {},
      });
      return { acknowledgement };
    });
  }
  private optionalDate(value: unknown, label: string): Date | null {
    if (value === undefined || value === null || value === "") return null;
    if (typeof value !== "string") throw new BadRequestException(`${label} must be a date.`);
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime()))
      throw new BadRequestException(`${label} must be a valid date.`);
    return parsed;
  }

  private optionalText(value: unknown, maxLength: number, label: string): string | null {
    if (value === undefined || value === null || value === "") return null;
    if (typeof value !== "string" || value.length > maxLength)
      throw new BadRequestException(`${label} must be no longer than ${maxLength} characters.`);
    const trimmed = value.trim();
    return trimmed || null;
  }
}
