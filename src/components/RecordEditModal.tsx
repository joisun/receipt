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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="编辑账单"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up max-h-[94dvh] overflow-y-auto overscroll-contain w-full max-w-[456px] rounded-t-3xl bg-white px-5 pb-6 pt-5 shadow-xl sm:rounded-3xl"
        style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="inline-flex rounded-full bg-zinc-100 p-0.5">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleTypeSwitch(t)}
                className={`rounded-full px-4 py-1 text-[13px] font-medium transition-all ${
                  type === t
                    ? 'bg-white text-zinc-900 shadow-2xs'
                    : 'text-zinc-500 hover:text-zinc-700'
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
            className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-700"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-baseline gap-2 border-b border-zinc-100 pb-3">
            <span className="text-[22px] font-semibold text-zinc-400">¥</span>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-label="金额"
              className="tabular-nums w-full bg-transparent text-[32px] font-bold tracking-tight text-zinc-900 focus:outline-none"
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
                      ? 'border-zinc-900 bg-zinc-50'
                      : 'border-transparent bg-zinc-50/70 hover:bg-zinc-100/80'
                  }`}
                >
                  <CategoryIcon category={cat.id} size="sm" inverted={selected} />
                  <span className={`text-[12px] ${selected ? 'font-semibold text-zinc-900' : 'text-zinc-600'}`}>
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="日期"
              className="tabular-nums min-w-0 rounded-xl border border-zinc-200 bg-zinc-50/60 px-3 py-2 text-[13px] text-zinc-800 focus:border-zinc-500 focus:bg-white focus:outline-none"
            />
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              aria-label="时间"
              className="tabular-nums min-w-0 rounded-xl border border-zinc-200 bg-zinc-50/60 px-3 py-2 text-[13px] text-zinc-800 focus:border-zinc-500 focus:bg-white focus:outline-none"
            />
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="备注说明"
            aria-label="备注"
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 px-3.5 py-2.5 text-[14px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:bg-white focus:outline-none"
          />

          {record.rawText && (
            <p className="truncate rounded-xl bg-zinc-50 px-3 py-2 text-[12px] text-zinc-400">
              原话：{record.rawText}
            </p>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 text-[14px] font-medium text-red-600 transition-colors hover:border-red-200 hover:bg-red-50/60"
            >
              <Trash2 size={15} />
              删除
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-11 flex-1 rounded-xl bg-zinc-900 text-[14px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-60"
            >
              保存修改
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
