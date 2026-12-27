import { CATEGORY_MAP } from '../constants';
import type { BillRecord, BillType, CategoryId } from '../types';
import {
  formatShortMonthLabel,
  getCurrentMonthKey,
  getDaysInMonth,
  getMonthKey,
  pad2,
  shiftMonthKey,
} from './format';

export interface CategoryBreakdownItem {
  category: CategoryId;
  label: string;
  color: string;
  softBg: string;
  amount: number;
  count: number;
  ratio: number;
}

export interface DailyPoint {
  day: number;
  date: string;
  amount: number;
  count: number;
}

export interface MonthlyTrendPoint {
  monthKey: string;
  shortLabel: string;
  expense: number;
  income: number;
}

export interface MonthlyAnalytics {
  monthKey: string;
  expenseTotal: number;
  incomeTotal: number;
  balance: number;
  expenseCount: number;
  incomeCount: number;
  prevExpenseTotal: number;
  prevIncomeTotal: number;
  expenseDelta: number;
  incomeDelta: number;
  dailyAverage: number;
  breakdown: CategoryBreakdownItem[];
  dailySeries: DailyPoint[];
  sixMonthTrend: MonthlyTrendPoint[];
  topRecords: BillRecord[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function getAvailableMonths(records: BillRecord[]): string[] {
  const set = new Set<string>();
  const current = getCurrentMonthKey();
  set.add(current);
  for (const r of records) {
    set.add(getMonthKey(r.date));
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function buildMonthlyAnalytics(
  records: BillRecord[],
  monthKey: string,
  activeType: BillType,
): MonthlyAnalytics {
  const prevMonthKey = shiftMonthKey(monthKey, -1);

  let expenseTotal = 0;
  let incomeTotal = 0;
  let expenseCount = 0;
  let incomeCount = 0;
  let prevExpenseTotal = 0;
  let prevIncomeTotal = 0;

  const monthRecords: BillRecord[] = [];
  const monthTotalsMap = new Map<string, { expense: number; income: number }>();

  for (const r of records) {
    const mk = getMonthKey(r.date);
    const existing = monthTotalsMap.get(mk) ?? { expense: 0, income: 0 };
    if (r.type === 'expense') existing.expense += r.amount;
    else existing.income += r.amount;
    monthTotalsMap.set(mk, existing);

    if (mk === monthKey) {
      monthRecords.push(r);
      if (r.type === 'expense') {
        expenseTotal += r.amount;
        expenseCount += 1;
      } else {
        incomeTotal += r.amount;
        incomeCount += 1;
      }
    } else if (mk === prevMonthKey) {
      if (r.type === 'expense') prevExpenseTotal += r.amount;
      else prevIncomeTotal += r.amount;
    }
  }

  expenseTotal = round2(expenseTotal);
  incomeTotal = round2(incomeTotal);
  prevExpenseTotal = round2(prevExpenseTotal);
  prevIncomeTotal = round2(prevIncomeTotal);

  const filtered = monthRecords.filter((r) => r.type === activeType);
  const activeTotal = activeType === 'expense' ? expenseTotal : incomeTotal;

  // Category breakdown
  const catMap = new Map<CategoryId, { amount: number; count: number }>();
  for (const r of filtered) {
    const cur = catMap.get(r.category) ?? { amount: 0, count: 0 };
    cur.amount += r.amount;
    cur.count += 1;
    catMap.set(r.category, cur);
  }

  const breakdown: CategoryBreakdownItem[] = Array.from(catMap.entries())
    .map(([category, stats]) => {
      const meta = CATEGORY_MAP[category];
      const amount = round2(stats.amount);
      return {
        category,
        label: meta.label,
        color: meta.color,
        softBg: meta.softBg,
        amount,
        count: stats.count,
        ratio: activeTotal > 0 ? amount / activeTotal : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  // Daily series
  const daysCount = getDaysInMonth(monthKey);
  const dailyMap = new Map<number, { amount: number; count: number }>();
  for (const r of filtered) {
    const day = Number(r.date.slice(8, 10));
    if (day >= 1 && day <= daysCount) {
      const cur = dailyMap.get(day) ?? { amount: 0, count: 0 };
      cur.amount += r.amount;
      cur.count += 1;
      dailyMap.set(day, cur);
    }
  }

  const dailySeries: DailyPoint[] = Array.from({ length: daysCount }, (_, i) => {
    const day = i + 1;
    const stats = dailyMap.get(day);
    return {
      day,
      date: `${monthKey}-${pad2(day)}`,
      amount: round2(stats?.amount ?? 0),
      count: stats?.count ?? 0,
    };
  });

  // Effective elapsed days for daily average
  const now = new Date();
  const isCurrentMonth = monthKey === getCurrentMonthKey(now);
  const divisorDays = isCurrentMonth ? Math.max(now.getDate(), 1) : daysCount;
  const dailyAverage = round2(activeTotal / divisorDays);

  // 6-month trend ending at selected monthKey
  const sixMonthTrend: MonthlyTrendPoint[] = Array.from({ length: 6 }, (_, i) => {
    const mk = shiftMonthKey(monthKey, i - 5);
    const stats = monthTotalsMap.get(mk);
    return {
      monthKey: mk,
      shortLabel: formatShortMonthLabel(mk),
      expense: round2(stats?.expense ?? 0),
      income: round2(stats?.income ?? 0),
    };
  });

  // Top 5 records
  const topRecords = [...filtered]
    .sort((a, b) => b.amount - a.amount || b.createdAt - a.createdAt)
    .slice(0, 5);

  return {
    monthKey,
    expenseTotal,
    incomeTotal,
    balance: round2(incomeTotal - expenseTotal),
    expenseCount,
    incomeCount,
    prevExpenseTotal,
    prevIncomeTotal,
    expenseDelta: round2(expenseTotal - prevExpenseTotal),
    incomeDelta: round2(incomeTotal - prevIncomeTotal),
    dailyAverage,
    breakdown,
    dailySeries,
    sixMonthTrend,
    topRecords,
  };
}
