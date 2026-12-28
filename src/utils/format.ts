import type { BillRecord } from '../types';

export const moneyTickerProps = {
  locale: 'zh-CN',
  format: { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  duration: 480,
};

export function formatMoney(amount: number, showDecimals = true): string {
  const abs = Math.abs(amount);
  return abs.toLocaleString('zh-CN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

export function formatSignedMoney(amount: number, type: 'expense' | 'income'): string {
  const prefix = type === 'income' ? '+' : '-';
  return `${prefix}${formatMoney(amount)}`;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayDateStr(now = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function getCurrentTimeStr(now = new Date()): string {
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

export function getCurrentMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  return `${y}年${m}月`;
}

export function formatShortMonthLabel(monthKey: string): string {
  const [, m] = monthKey.split('-').map(Number);
  return `${m}月`;
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function formatDateGroupTitle(dateStr: string, now = new Date()): string {
  const today = getTodayDateStr(now);
  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(now.getDate() - 1);
  const yesterday = getTodayDateStr(yesterdayDate);

  const [y, m, d] = dateStr.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const weekday = weekdays[dateObj.getDay()];

  if (dateStr === today) return `今天 · ${m}月${d}日`;
  if (dateStr === yesterday) return `昨天 · ${m}月${d}日`;
  if (y === now.getFullYear()) return `${m}月${d}日 ${weekday}`;
  return `${y}年${m}月${d}日`;
}

export interface DateGroup {
  date: string;
  label: string;
  expenseTotal: number;
  incomeTotal: number;
  records: BillRecord[];
}

export function groupRecordsByDate(records: BillRecord[]): DateGroup[] {
  const map = new Map<string, BillRecord[]>();
  const sorted = [...records].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    if (a.time !== b.time) return b.time.localeCompare(a.time);
    return b.createdAt - a.createdAt;
  });

  for (const r of sorted) {
    const bucket = map.get(r.date);
    if (bucket) {
      bucket.push(r);
    } else {
      map.set(r.date, [r]);
    }
  }

  return Array.from(map.entries()).map(([date, list]) => {
    let expenseTotal = 0;
    let incomeTotal = 0;
    for (const item of list) {
      if (item.type === 'expense') expenseTotal += item.amount;
      else incomeTotal += item.amount;
    }
    return {
      date,
      label: formatDateGroupTitle(date),
      expenseTotal: Math.round(expenseTotal * 100) / 100,
      incomeTotal: Math.round(incomeTotal * 100) / 100,
      records: list,
    };
  });
}
