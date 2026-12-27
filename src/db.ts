import Dexie, { type Table } from 'dexie';
import { CATEGORY_MAP } from './constants';
import type { BackupPayload, BillRecord, CategoryId, ParsedBillDraft } from './types';
import { getCurrentTimeStr, getTodayDateStr, pad2, shiftMonthKey } from './utils/format';

class BillsDatabase extends Dexie {
  records!: Table<BillRecord, string>;

  constructor() {
    super('bills-voice-ledger');
    this.version(1).stores({
      records: 'id, date, type, category, createdAt',
    });
  }
}

export const db = new BillsDatabase();

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rec_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function addRecordsFromDrafts(
  drafts: ParsedBillDraft[],
  rawText: string,
  meta?: { modelUsed?: string; parseMs?: number },
): Promise<BillRecord[]> {
  const now = Date.now();
  const records: BillRecord[] = drafts.map((d, idx) => ({
    id: createId(),
    type: d.type,
    amount: Math.round(d.amount * 100) / 100,
    category: d.category,
    note: d.note.trim() || CATEGORY_MAP[d.category].label,
    rawText,
    date: d.date,
    time: d.time,
    createdAt: now + idx,
    updatedAt: now + idx,
    modelUsed: meta?.modelUsed,
    parseMs: meta?.parseMs,
  }));
  await db.records.bulkAdd(records);
  return records;
}

export async function updateBillRecord(
  id: string,
  patch: Partial<Omit<BillRecord, 'id' | 'createdAt'>>,
): Promise<void> {
  await db.records.update(id, {
    ...patch,
    updatedAt: Date.now(),
  });
}

export async function deleteBillRecord(id: string): Promise<void> {
  await db.records.delete(id);
}

export async function clearAllRecords(): Promise<void> {
  await db.records.clear();
}

export async function exportRecordsAsJson(): Promise<string> {
  const records = await db.records.orderBy('createdAt').reverse().toArray();
  const payload: BackupPayload = {
    version: 1,
    app: 'bills',
    exportedAt: new Date().toISOString(),
    records,
  };
  return JSON.stringify(payload, null, 2);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportRecordsAsCsv(): Promise<string> {
  const records = await db.records.toArray();
  records.sort((a, b) =>
    a.date !== b.date ? b.date.localeCompare(a.date) : b.time.localeCompare(a.time),
  );
  const header = ['日期', '时间', '类型', '分类', '金额', '备注', '原始语音'];
  const rows = records.map((r) => [
    r.date,
    r.time,
    r.type === 'income' ? '收入' : '支出',
    CATEGORY_MAP[r.category]?.label ?? r.category,
    r.amount.toFixed(2),
    r.note,
    r.rawText,
  ]);
  // UTF-8 BOM ensures Excel / Numbers opens Chinese characters cleanly
  return '\uFEFF' + [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

function normalizeImportedRecord(item: unknown): BillRecord | null {
  if (!item || typeof item !== 'object') return null;
  const obj = item as Record<string, unknown>;
  const amount = Number(obj.amount);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const type = obj.type === 'income' ? 'income' : 'expense';
  const rawCategory = String(obj.category ?? '') as CategoryId;
  const fallbackCategory: CategoryId = type === 'income' ? 'other_income' : 'other_expense';
  const category = CATEGORY_MAP[rawCategory] ? rawCategory : fallbackCategory;

  const date =
    typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)
      ? obj.date
      : getTodayDateStr();
  const time =
    typeof obj.time === 'string' && /^\d{2}:\d{2}$/.test(obj.time)
      ? obj.time
      : getCurrentTimeStr();
  const now = Date.now();

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : createId(),
    type,
    amount: Math.round(amount * 100) / 100,
    category,
    note: typeof obj.note === 'string' && obj.note.trim() ? obj.note.trim() : CATEGORY_MAP[category].label,
    rawText: typeof obj.rawText === 'string' ? obj.rawText : '',
    date,
    time,
    createdAt: typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : now,
    modelUsed: typeof obj.modelUsed === 'string' ? obj.modelUsed : undefined,
    parseMs: typeof obj.parseMs === 'number' ? obj.parseMs : undefined,
  };
}

export async function importRecordsFromJson(
  jsonText: string,
  mode: 'merge' | 'replace',
): Promise<{ importedCount: number; skippedCount: number }> {
  const parsed = JSON.parse(jsonText) as unknown;
  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as BackupPayload).records)
      ? (parsed as BackupPayload).records
      : null;

  if (!rawList) {
    throw new Error('备份文件格式无效，缺少 records 数组');
  }

  const validRecords: BillRecord[] = [];
  let skippedCount = 0;
  for (const item of rawList) {
    const normalized = normalizeImportedRecord(item);
    if (normalized) validRecords.push(normalized);
    else skippedCount += 1;
  }

  if (validRecords.length === 0) {
    throw new Error('备份文件中没有有效的账单记录');
  }

  await db.transaction('rw', db.records, async () => {
    if (mode === 'replace') {
      await db.records.clear();
    }
    await db.records.bulkPut(validRecords);
  });

  return { importedCount: validRecords.length, skippedCount };
}

export async function seedDemoRecords(): Promise<number> {
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
  const prev1 = shiftMonthKey(currentMonth, -1);
  const prev2 = shiftMonthKey(currentMonth, -2);
  const prev3 = shiftMonthKey(currentMonth, -3);
  const todayDay = Math.min(now.getDate(), 28);

  const clampDay = (d: number) => pad2(Math.max(1, Math.min(d, todayDay)));

  const templates: Array<{
    month: string;
    day: string;
    time: string;
    type: 'expense' | 'income';
    amount: number;
    category: CategoryId;
    note: string;
  }> = [
    // Current month
    { month: currentMonth, day: clampDay(todayDay), time: '12:25', type: 'expense', amount: 28, category: 'food', note: '午饭黄焖鸡米饭' },
    { month: currentMonth, day: clampDay(todayDay), time: '09:10', type: 'expense', amount: 18, category: 'food', note: '瑞幸拿铁咖啡' },
    { month: currentMonth, day: clampDay(todayDay - 1), time: '19:40', type: 'expense', amount: 126, category: 'food', note: '和朋友吃潮汕牛肉火锅' },
    { month: currentMonth, day: clampDay(todayDay - 1), time: '18:15', type: 'expense', amount: 34.5, category: 'transport', note: '滴滴打车回家' },
    { month: currentMonth, day: clampDay(todayDay - 2), time: '15:20', type: 'expense', amount: 299, category: 'shopping', note: '优衣库保暖外套' },
    { month: currentMonth, day: clampDay(todayDay - 3), time: '10:00', type: 'income', amount: 16800, category: 'salary', note: '本月工资到账' },
    { month: currentMonth, day: clampDay(todayDay - 4), time: '20:30', type: 'expense', amount: 88, category: 'entertainment', note: 'IMAX 电影票两张' },
    { month: currentMonth, day: clampDay(todayDay - 5), time: '14:05', type: 'expense', amount: 3200, category: 'housing', note: '本月房租水电' },
    { month: currentMonth, day: clampDay(todayDay - 6), time: '11:30', type: 'expense', amount: 165, category: 'shopping', note: '盒马鲜生买水果零食' },
    { month: currentMonth, day: clampDay(todayDay - 7), time: '16:45', type: 'expense', amount: 59, category: 'education', note: '买技术电子书' },
    { month: currentMonth, day: clampDay(todayDay - 8), time: '08:50', type: 'expense', amount: 12, category: 'transport', note: '地铁通勤' },
    { month: currentMonth, day: clampDay(todayDay - 9), time: '17:20', type: 'expense', amount: 74, category: 'health', note: '药店买感冒药和维C' },
    { month: currentMonth, day: clampDay(todayDay - 10), time: '13:10', type: 'income', amount: 420, category: 'investment', note: '稳健理财收益' },
    // Prev month 1
    { month: prev1, day: '05', time: '10:00', type: 'income', amount: 16800, category: 'salary', note: '月度工资' },
    { month: prev1, day: '06', time: '14:00', type: 'expense', amount: 3200, category: 'housing', note: '房租与物业费' },
    { month: prev1, day: '11', time: '21:15', type: 'expense', amount: 860, category: 'shopping', note: '日用百货与蓝牙耳机' },
    { month: prev1, day: '14', time: '19:30', type: 'expense', amount: 412, category: 'food', note: '周末日料聚餐' },
    { month: prev1, day: '18', time: '09:20', type: 'expense', amount: 245, category: 'transport', note: '高铁往返车票' },
    { month: prev1, day: '22', time: '12:40', type: 'expense', amount: 520, category: 'food', note: '本月工作餐与咖啡汇总' },
    { month: prev1, day: '25', time: '20:00', type: 'expense', amount: 198, category: 'entertainment', note: '羽毛球馆场地费' },
    { month: prev1, day: '27', time: '16:10', type: 'income', amount: 1200, category: 'bonus', note: '项目绩效奖金' },
    // Prev month 2
    { month: prev2, day: '05', time: '10:00', type: 'income', amount: 16200, category: 'salary', note: '月度工资' },
    { month: prev2, day: '07', time: '11:00', type: 'expense', amount: 3150, category: 'housing', note: '房租水电' },
    { month: prev2, day: '12', time: '18:30', type: 'expense', amount: 680, category: 'food', note: '家庭聚餐与日常餐饮' },
    { month: prev2, day: '16', time: '15:10', type: 'expense', amount: 450, category: 'shopping', note: '运动跑鞋' },
    { month: prev2, day: '20', time: '14:25', type: 'expense', amount: 180, category: 'education', note: '线上课程订阅' },
    { month: prev2, day: '24', time: '09:00', type: 'expense', amount: 145, category: 'transport', note: '打车及地铁' },
    // Prev month 3
    { month: prev3, day: '05', time: '10:00', type: 'income', amount: 16200, category: 'salary', note: '月度工资' },
    { month: prev3, day: '08', time: '13:00', type: 'expense', amount: 3180, category: 'housing', note: '房租' },
    { month: prev3, day: '15', time: '19:00', type: 'expense', amount: 920, category: 'food', note: '餐饮消费' },
    { month: prev3, day: '19', time: '16:00', type: 'expense', amount: 580, category: 'entertainment', note: '周末短途旅行住宿' },
    { month: prev3, day: '23', time: '11:30', type: 'expense', amount: 210, category: 'health', note: '常规体检复查' },
  ];

  const baseTime = Date.now() - templates.length * 1000;
  const records: BillRecord[] = templates.map((t, i) => ({
    id: `demo_${t.month}_${t.day}_${i}`,
    type: t.type,
    amount: t.amount,
    category: t.category,
    note: t.note,
    rawText: `${t.note} ${t.amount}元`,
    date: `${t.month}-${t.day}`,
    time: t.time,
    createdAt: baseTime + i * 1000,
    updatedAt: baseTime + i * 1000,
    modelUsed: 'demo',
  }));

  await db.records.bulkPut(records);
  return records.length;
}
