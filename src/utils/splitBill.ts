import type { Expense, Traveler } from '../types/tour';

export interface TravelerBalance {
  travelerId: string;
  name: string;
  paid: number;
  share: number;
  net: number; // > 0 means others owe this traveler; < 0 means this traveler owes others
}

export interface SettlementTransfer {
  key: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: number;
}

export interface ExpenseCategoryBreakdown {
  category: Expense['category'];
  label: string;
  amount: number;
  color: string;
}

export const EXPENSE_CATEGORY_META: Record<
  Expense['category'],
  { label: string; color: string; pillClass: string }
> = {
  food: {
    label: 'Ăn uống',
    color: '#F97316',
    pillClass:
      'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA] dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-400/30',
  },
  hotel: {
    label: 'Lưu trú',
    color: '#6366F1',
    pillClass:
      'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE] dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30',
  },
  transport: {
    label: 'Di chuyển',
    color: '#0EA5E9',
    pillClass:
      'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD] dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/30',
  },
  ticket: {
    label: 'Vé tham quan',
    color: '#0284C7',
    pillClass:
      'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD] dark:bg-[#0284C7]/20 dark:text-[#38BDF8] dark:border-[#38BDF8]/30',
  },
  other: {
    label: 'Khác',
    color: '#8B5CF6',
    pillClass:
      'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE] dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-400/30',
  },
};

export interface SplitBillReport {
  totalSpent: number;
  balances: TravelerBalance[];
  transfers: SettlementTransfer[];
  categoryBreakdown: ExpenseCategoryBreakdown[];
}

/**
 * Computes per-traveler balances and minimum transfers via Greedy Debt Settlement.
 */
export function calculateSplitBill(
  travelers: Traveler[],
  expenses: Expense[]
): SplitBillReport {
  const travelerMap = new Map(travelers.map((t) => [t.id, t]));
  const paidMap = new Map<string, number>();
  const shareMap = new Map<string, number>();
  const catTotals: Record<Expense['category'], number> = {
    food: 0,
    hotel: 0,
    transport: 0,
    ticket: 0,
    other: 0,
  };

  for (const t of travelers) {
    paidMap.set(t.id, 0);
    shareMap.set(t.id, 0);
  }

  let totalSpent = 0;

  for (const exp of expenses) {
    const amount = Number.isFinite(exp.amount) ? Math.max(0, exp.amount) : 0;
    if (amount <= 0) continue;

    catTotals[exp.category] = (catTotals[exp.category] ?? 0) + amount;
    totalSpent += amount;

    if (travelerMap.has(exp.paidById)) {
      paidMap.set(exp.paidById, (paidMap.get(exp.paidById) ?? 0) + amount);
    }

    const validParticipants = exp.splitAmongIds.filter((id) => travelerMap.has(id));
    if (validParticipants.length > 0) {
      const share = amount / validParticipants.length;
      for (const pid of validParticipants) {
        shareMap.set(pid, (shareMap.get(pid) ?? 0) + share);
      }
    }
  }

  const balances: TravelerBalance[] = travelers.map((t) => {
    const paid = paidMap.get(t.id) ?? 0;
    const share = shareMap.get(t.id) ?? 0;
    return {
      travelerId: t.id,
      name: t.name,
      paid,
      share,
      net: paid - share,
    };
  });

  // Greedy Debt Settlement: match largest debtor with largest creditor repeatedly
  const debtors = balances
    .filter((b) => b.net < -1)
    .map((b) => ({ id: b.travelerId, name: b.name, amount: -b.net }));
  const creditors = balances
    .filter((b) => b.net > 1)
    .map((b) => ({ id: b.travelerId, name: b.name, amount: b.net }));

  const transfers: SettlementTransfer[] = [];

  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort((a, b) => b.amount - a.amount);
    creditors.sort((a, b) => b.amount - a.amount);

    const debtor = debtors[0];
    const creditor = creditors[0];
    const transferAmt = Math.min(debtor.amount, creditor.amount);
    const roundedAmt = Math.round(transferAmt);

    if (roundedAmt > 0) {
      transfers.push({
        key: `${debtor.id}->${creditor.id}:${roundedAmt}`,
        fromId: debtor.id,
        fromName: debtor.name,
        toId: creditor.id,
        toName: creditor.name,
        amount: roundedAmt,
      });
    }

    debtor.amount -= transferAmt;
    creditor.amount -= transferAmt;

    if (debtor.amount <= 1) debtors.shift();
    if (creditor.amount <= 1) creditors.shift();
  }

  const categoryBreakdown: ExpenseCategoryBreakdown[] = (
    Object.keys(EXPENSE_CATEGORY_META) as Expense['category'][]
  )
    .map((cat) => ({
      category: cat,
      label: EXPENSE_CATEGORY_META[cat].label,
      amount: Math.round(catTotals[cat] ?? 0),
      color: EXPENSE_CATEGORY_META[cat].color,
    }))
    .filter((c) => c.amount > 0);

  return {
    totalSpent: Math.round(totalSpent),
    balances,
    transfers,
    categoryBreakdown,
  };
}
