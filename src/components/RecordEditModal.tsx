import { Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../constants';
import type { BillRecord, BillType, CategoryId } from '../types';
import { CategoryIcon } from './CategoryIcon';

interface RecordEditModalProps {
  record: BillRecord;
  onClose: () => void;
  onSave: (id: string, patch: Partial<Omit<BillRecord, 'id' | 'createdAt'>>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function RecordEditModal({
  record,
  onClose,
  onSave,
  onDelete,
}: RecordEditModalProps) {
  const [type, setType] = useState<BillType>(record.type);
  const [amount, setAmount] = useState(String(record.amount));
  const [category, setCategory] = useState<CategoryId>(record.category);
  const [note, setNote] = useState(record.note);
  const [date, setDate] = useState(record.date);
  const [time, setTime] = useState(record.time);
  const [saving, setSaving] = useState(false);

  const categories = type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;

  function handleTypeSwitch(nextType: BillType) {
    setType(nextType);
    const list = nextType === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
    if (!list.some((c) => c.id === category)) {
      setCategory(list[0].id);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    setSaving(true);
    try {
      await onSave(record.id, {
        type,
        amount: Math.round(numeric * 100) / 100,
        category,
        note: note.trim() || categories.find((c) => c.id === category)?.label || '记账',
        date,
        time,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setSaving(true);
    try {
      await onDelete(record.id);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="编辑账单"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up w-full max-w-[460px] rounded-t-[28px] bg-white px-5 pb-6 pt-5 shadow-2xl sm:rounded-[28px]"
        style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="inline-flex rounded-full bg-slate-100 p-1">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleTypeSwitch(t)}
                className={`rounded-full px-4 py-1 text-[13px] font-medium transition-all ${
                  type === t
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {t === 'expense' ? '支出' : '收入'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-baseline gap-2 border-b border-slate-100 pb-3">
            <span className="text-[22px] font-semibold text-slate-400">¥</span>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-label="金额"
              className="tabular-nums w-full bg-transparent text-[32px] font-bold tracking-tight text-slate-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {categories.map((cat) => {
              const selected = cat.id === category;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border py-2.5 transition-all ${
                    selected
                      ? 'border-[#1677FF] bg-[#EFF6FF]/70'
                      : 'border-transparent bg-slate-50 hover:bg-slate-100/80'
                  }`}
                >
                  <CategoryIcon category={cat.id} size="sm" />
                  <span className={`text-[12px] ${selected ? 'font-semibold text-[#1677FF]' : 'text-slate-600'}`}>
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="日期"
              className="tabular-nums rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-[13px] text-slate-800 focus:border-[#1677FF] focus:bg-white focus:outline-none"
            />
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              aria-label="时间"
              className="tabular-nums rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-[13px] text-slate-800 focus:border-[#1677FF] focus:bg-white focus:outline-none"
            />
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="备注说明"
            aria-label="备注"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-[14px] text-slate-900 placeholder:text-slate-400 focus:border-[#1677FF] focus:bg-white focus:outline-none"
          />

          {record.rawText && (
            <p className="truncate rounded-xl bg-slate-50 px-3 py-2 text-[12px] text-slate-400">
              原话：{record.rawText}
            </p>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className="flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50/70 px-4 text-[14px] font-medium text-rose-600 transition-colors hover:bg-rose-100/80"
            >
              <Trash2 size={15} />
              删除
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-11 flex-1 rounded-2xl bg-[#1677FF] text-[14px] font-semibold text-white shadow-[0_6px_18px_rgba(22,119,255,0.28)] transition-colors hover:bg-[#0958D9] disabled:opacity-60"
            >
              保存修改
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
