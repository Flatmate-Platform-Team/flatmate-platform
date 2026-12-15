import {
  BadRequestException,
  Body,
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

  @Get(":id/expenses")
  async expenses(@Req() req: Request, @Param("id") householdId: string) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    const [expenses, members] = await Promise.all([
      this.db.householdExpense.findMany({
        where: { householdId },
        orderBy: [{ incurredAt: "desc" }, { createdAt: "desc" }],
        take: 500,
        include: { paidBy: { select: { id: true, displayName: true } } },
      }),
      this.db.householdMember.findMany({
        where: { householdId, status: "ACTIVE" },
        orderBy: [{ joinedAt: "asc" }, { userId: "asc" }],
        include: { user: { select: { id: true, displayName: true } } },
      }),
    ]);

    const balances = new Map<string, { paid: number; share: number }>();
    for (const member of members) balances.set(member.userId, { paid: 0, share: 0 });
    let total = 0;
    for (const expense of expenses) {
      total += expense.amount;
      const payer = balances.get(expense.paidById);
      if (payer) payer.paid += expense.amount;
      const share = Math.floor(expense.amount / members.length);
      const remainder = expense.amount % members.length;
      members.forEach((member: any, index: number) => {
        const balance = balances.get(member.userId);
        if (balance) balance.share += share + (index < remainder ? 1 : 0);
      });
    }

    return {
      expenses,
      total,
      balances: members.map((member: any) => {
        const balance = balances.get(member.userId) ?? { paid: 0, share: 0 };
        return {
          userId: member.userId,
          displayName: member.user.displayName,
          paid: balance.paid,
          share: balance.share,
          net: balance.paid - balance.share,
        };
      }),
    };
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
  async acknowledgeAgreement(@Req() req: Request, @Param("id") householdId: string) {
    const user = await this.user(req);
    await this.member(user.id, householdId);
    const agreement = await this.db.householdAgreement.findUnique({
      where: { householdId },
      select: { id: true },
    });
    if (!agreement)
      throw new NotFoundException("The household agreement has not been created yet.");
    const acknowledgement = await this.db.householdAgreementAcknowledgement.upsert({
      where: { agreementId_userId: { agreementId: agreement.id, userId: user.id } },
      create: { agreementId: agreement.id, userId: user.id },
      update: { acknowledgedAt: new Date() },
    });
    return { acknowledgement };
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
