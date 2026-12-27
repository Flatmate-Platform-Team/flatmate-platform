type Member = { userId: string; user: { displayName: string } };
type Expense = { paidById: string; amount: number };
type Repayment = { fromUserId: string; toUserId: string; amount: number; confirmedAt: Date | null };

export function householdBalances(members: Member[], expenses: Expense[], repayments: Repayment[]) {
  const balances = new Map(
    members.map((member) => [member.userId, { paid: 0, share: 0, repaid: 0 }]),
  );
  if (!members.length) return { total: 0, balances: [] };
  let total = 0;
  for (const expense of expenses) {
    total += expense.amount;
    const payer = balances.get(expense.paidById);
    if (payer) payer.paid += expense.amount;
    const share = Math.floor(expense.amount / members.length);
    const remainder = expense.amount % members.length;
    members.forEach((member, index) => {
      balances.get(member.userId)!.share += share + (index < remainder ? 1 : 0);
    });
  }
  for (const repayment of repayments) {
    if (!repayment.confirmedAt) continue;
    const sender = balances.get(repayment.fromUserId);
    const recipient = balances.get(repayment.toUserId);
    if (sender) sender.repaid += repayment.amount;
    if (recipient) recipient.repaid -= repayment.amount;
  }
  return {
    total,
    balances: members.map((member) => {
      const balance = balances.get(member.userId)!;
      return {
        userId: member.userId,
        displayName: member.user.displayName,
        paid: balance.paid,
        share: balance.share,
        net: balance.paid - balance.share + balance.repaid,
      };
    }),
  };
}
